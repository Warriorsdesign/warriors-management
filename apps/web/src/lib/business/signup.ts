import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { and, count, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { auditLogs, emailVerifications, organizations, subscriptions, users } from '@/lib/db/schema';
import { ApiError } from '@/lib/api/errors';
import { logAuditEvent } from '@/lib/audit/audit-logger';
import { ensureOrgSystemRoles } from '@/lib/auth/permissions';
import { generateUserMatricule } from '@/lib/business/matricule';
import { TRIAL_DAYS } from '@/lib/config/contact';
import { sendSignupVerificationCode } from '@/lib/email/resend';
import type { SignupInput, SignupWithCodeInput } from '@/lib/validation/signup';

/** Inscriptions acceptées par adresse IP et par heure (protection contre les créations en masse). */
const MAX_SIGNUPS_PER_IP_PER_HOUR = 3;
const VERIFICATION_TTL_MINUTES = 15;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_CODES_PER_EMAIL_PER_HOUR = 5;
const MAX_CODE_ATTEMPTS = 5;

function hashVerificationCode(email: string, code: string): string {
  const secret = process.env.JWT_SECRET ?? process.env.RESEND_API_KEY;
  if (!secret) {
    throw new ApiError(503, 'Configuration de sécurité manquante pour la vérification.', 'VERIFICATION_CONFIG_ERROR');
  }
  return createHmac('sha256', secret).update(`${email.toLowerCase()}:${code}`).digest('hex');
}

function isMatchingCodeHash(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(actualHex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function assertSignupRateLimit(ip: string): Promise<void> {
  if (!ip) return;
  const since = new Date(Date.now() - 60 * 60 * 1000);
  const [recent] = await db.select({ count: count() }).from(auditLogs).where(and(
    eq(auditLogs.action, 'ORGANIZATION_SIGNUP'),
    gte(auditLogs.createdAt, since),
    sql`${auditLogs.details}->>'ip' = ${ip}`,
  ));
  if ((recent?.count ?? 0) >= MAX_SIGNUPS_PER_IP_PER_HOUR) {
    throw new ApiError(429, 'Trop de créations de compte depuis cette connexion. Réessayez dans une heure.', 'SIGNUP_RATE_LIMIT');
  }
}

/**
 * Envoie un code de vérification à 6 chiffres via Resend avant toute création de compte.
 */
export async function requestSignupVerificationCode(input: SignupInput, ip: string) {
  await assertSignupRateLimit(ip);

  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing) {
    throw new ApiError(409, 'Un compte existe déjà avec cette adresse email. Connectez-vous ou utilisez une autre adresse.', 'EMAIL_TAKEN');
  }

  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const [latest] = await db
    .select({ createdAt: emailVerifications.createdAt })
    .from(emailVerifications)
    .where(eq(emailVerifications.email, input.email))
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1);

  if (latest) {
    const elapsedSeconds = Math.floor((now.getTime() - latest.createdAt.getTime()) / 1000);
    if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
      const waitSeconds = RESEND_COOLDOWN_SECONDS - elapsedSeconds;
      throw new ApiError(429, `Veuillez patienter ${waitSeconds} secondes avant de demander un nouveau code.`, 'VERIFICATION_RATE_LIMIT');
    }
  }

  const [recentCodes] = await db
    .select({ count: count() })
    .from(emailVerifications)
    .where(and(
      eq(emailVerifications.email, input.email),
      gte(emailVerifications.createdAt, oneHourAgo),
    ));

  if ((recentCodes?.count ?? 0) >= MAX_CODES_PER_EMAIL_PER_HOUR) {
    throw new ApiError(429, 'Trop de codes demandés pour cette adresse. Réessayez dans une heure.', 'VERIFICATION_RATE_LIMIT');
  }

  const purgeBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  await db.delete(emailVerifications).where(lt(emailVerifications.createdAt, purgeBefore));

  const code = randomInt(100000, 1000000).toString();
  const codeHash = hashVerificationCode(input.email, code);
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MINUTES * 60 * 1000);

  const [inserted] = await db
    .insert(emailVerifications)
    .values({
      email: input.email,
      codeHash,
      expiresAt,
      attempts: 0,
    })
    .returning({ id: emailVerifications.id });

  if (!inserted) {
    throw new Error('Failed to create email verification record');
  }

  try {
    await sendSignupVerificationCode({
      to: input.email,
      firstName: input.firstName,
      code,
      expiresMinutes: VERIFICATION_TTL_MINUTES,
    });
  } catch (err) {
    await db.delete(emailVerifications).where(eq(emailVerifications.id, inserted.id));
    throw err;
  }

  return { expiresInMinutes: VERIFICATION_TTL_MINUTES, resendAfterSeconds: RESEND_COOLDOWN_SECONDS };
}

/**
 * Crée en une transaction l'organisation, son essai gratuit (TRIAL_DAYS jours, quotas illimités,
 * sans forfait commercial rattaché), ses rôles système et son premier administrateur, après
 * validation du code OTP envoyé par e-mail. À la fin de l'essai, l'accès est coupé tant qu'aucun
 * forfait n'est choisi (voir subscriptionAccess.ts).
 */
export async function createTrialOrganization(input: SignupWithCodeInput, ip: string) {
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email)).limit(1);
  if (existing) {
    throw new ApiError(409, 'Un compte existe déjà avec cette adresse email. Connectez-vous ou utilisez une autre adresse.', 'EMAIL_TAKEN');
  }

  const [verification] = await db
    .select()
    .from(emailVerifications)
    .where(eq(emailVerifications.email, input.email))
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1);

  if (!verification || verification.verifiedAt !== null || verification.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, 'Ce code a expiré ou a déjà été utilisé. Demandez un nouveau code.', 'VERIFICATION_CODE_EXPIRED');
  }

  if (verification.attempts >= MAX_CODE_ATTEMPTS) {
    throw new ApiError(429, 'Trop de tentatives invalides. Demandez un nouveau code.', 'VERIFICATION_TOO_MANY_ATTEMPTS');
  }

  const expectedHash = hashVerificationCode(input.email, input.verificationCode);
  if (!isMatchingCodeHash(verification.codeHash, expectedHash)) {
    const newAttempts = verification.attempts + 1;
    await db
      .update(emailVerifications)
      .set({ attempts: sql`${emailVerifications.attempts} + 1` })
      .where(eq(emailVerifications.id, verification.id));

    const remaining = Math.max(0, MAX_CODE_ATTEMPTS - newAttempts);
    const message = remaining > 0
      ? `Code invalide. Il vous reste ${remaining} tentative${remaining > 1 ? 's' : ''}.`
      : 'Code invalide. Trop de tentatives, demandez un nouveau code.';
    throw new ApiError(400, message, 'VERIFICATION_CODE_INVALID');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const matricule = await generateUserMatricule(input.organizationName);
  const endDate = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000);

  const { org, user } = await db.transaction(async (tx) => {
    const [consumed] = await tx
      .update(emailVerifications)
      .set({ verifiedAt: new Date() })
      .where(and(eq(emailVerifications.id, verification.id), isNull(emailVerifications.verifiedAt)))
      .returning({ id: emailVerifications.id });
    if (!consumed) {
      throw new ApiError(400, 'Ce code a expiré ou a déjà été utilisé. Demandez un nouveau code.', 'VERIFICATION_CODE_EXPIRED');
    }

    const [org] = await tx.insert(organizations).values({
      name: input.organizationName, email: input.email, phone: input.phone, status: 'actif',
    }).returning();
    if (!org) throw new Error('Organization creation failed');
    await ensureOrgSystemRoles(tx, org.id);
    await tx.insert(subscriptions).values({
      organizationId: org.id,
      planId: null,
      status: 'trial',
      startDate: new Date(),
      endDate,
      maxCenters: -1,
      maxStudents: -1,
    });
    const [user] = await tx.insert(users).values({
      organizationId: org.id,
      matricule,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      passwordHash,
      mustChangePassword: false, // mot de passe choisi par l'utilisateur lui-même
      roles: ['ADMIN'],
      status: 'actif',
      lastLoginAt: new Date(),
    }).returning();
    if (!user) throw new Error('User creation failed');
    return { org, user };
  });

  await logAuditEvent({
    actorId: user.id,
    actorEmail: user.email,
    actorName: `${user.firstName} ${user.lastName}`,
    action: 'ORGANIZATION_SIGNUP',
    resource: 'Organization',
    resourceId: org.id,
    details: { ip, name: org.name, phone: input.phone, plan: 'Essai', trialEndsAt: endDate.toISOString() },
  });

  return { org, user, trialEndsAt: endDate };
}
