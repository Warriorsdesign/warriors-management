import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { and, count, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { db } from '@/lib/db';
import { emailVerifications } from '@/lib/db/schema';
import { ApiError } from '@/lib/api/errors';
import { sendAdminVerificationCode } from '@/lib/email/resend';

const VERIFICATION_TTL_MINUTES = 15;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_CODES_PER_EMAIL_PER_HOUR = 5;
const MAX_CODE_ATTEMPTS = 5;

function hashCode(email: string, code: string): string {
  const secret = process.env.JWT_SECRET ?? process.env.RESEND_API_KEY;
  if (!secret) {
    throw new ApiError(503, 'Configuration de sécurité manquante pour la vérification.', 'VERIFICATION_CONFIG_ERROR');
  }
  return createHmac('sha256', secret).update(`${email.toLowerCase()}:${code}`).digest('hex');
}

function isMatchingHash(expectedHex: string, actualHex: string): boolean {
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = Buffer.from(actualHex, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Masque partiellement une adresse e-mail pour l'affichage côté connexion. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

/**
 * Envoie un code de vérification à 6 chiffres pour confirmer l'adresse e-mail d'un nouvel
 * administrateur lors de sa première connexion. Réutilise silencieusement le code actif si
 * `forceResend` est faux et que le délai de renvoi n'est pas écoulé.
 */
export async function sendOrReuseAdminVerificationCode({
  email,
  firstName,
  forceResend = false,
}: {
  email: string;
  firstName: string;
  forceResend?: boolean;
}): Promise<{ codeSent: boolean; expiresInMinutes: number; resendAfterSeconds: number }> {
  const normalizedEmail = email.trim().toLowerCase();
  const now = new Date();
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  const [latest] = await db
    .select({
      createdAt: emailVerifications.createdAt,
      expiresAt: emailVerifications.expiresAt,
      verifiedAt: emailVerifications.verifiedAt,
      attempts: emailVerifications.attempts,
    })
    .from(emailVerifications)
    .where(eq(emailVerifications.email, normalizedEmail))
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1);

  if (latest) {
    const elapsedSeconds = Math.floor((now.getTime() - latest.createdAt.getTime()) / 1000);
    const hasActiveCode =
      latest.verifiedAt === null &&
      latest.expiresAt.getTime() > now.getTime() &&
      latest.attempts < MAX_CODE_ATTEMPTS;

    if (elapsedSeconds < RESEND_COOLDOWN_SECONDS) {
      const waitSeconds = RESEND_COOLDOWN_SECONDS - elapsedSeconds;
      if (!forceResend && hasActiveCode) {
        return {
          codeSent: false,
          expiresInMinutes: VERIFICATION_TTL_MINUTES,
          resendAfterSeconds: waitSeconds,
        };
      }
      if (forceResend) {
        throw new ApiError(
          429,
          `Veuillez patienter ${waitSeconds} secondes avant de demander un nouveau code.`,
          'VERIFICATION_RATE_LIMIT'
        );
      }
    }
  }

  const [recentCodes] = await db
    .select({ count: count() })
    .from(emailVerifications)
    .where(and(eq(emailVerifications.email, normalizedEmail), gte(emailVerifications.createdAt, oneHourAgo)));

  if ((recentCodes?.count ?? 0) >= MAX_CODES_PER_EMAIL_PER_HOUR) {
    throw new ApiError(
      429,
      'Trop de codes demandés pour cette adresse. Réessayez dans une heure.',
      'VERIFICATION_RATE_LIMIT'
    );
  }

  const purgeBefore = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  await db.delete(emailVerifications).where(lt(emailVerifications.createdAt, purgeBefore));

  const code = randomInt(100000, 1000000).toString();
  const codeHash = hashCode(normalizedEmail, code);
  const expiresAt = new Date(now.getTime() + VERIFICATION_TTL_MINUTES * 60 * 1000);

  const [inserted] = await db
    .insert(emailVerifications)
    .values({
      email: normalizedEmail,
      codeHash,
      expiresAt,
      attempts: 0,
    })
    .returning({ id: emailVerifications.id });

  if (!inserted) {
    throw new Error('Failed to create email verification record');
  }

  try {
    await sendAdminVerificationCode({
      to: normalizedEmail,
      firstName,
      code,
      expiresMinutes: VERIFICATION_TTL_MINUTES,
    });
  } catch (err) {
    await db.delete(emailVerifications).where(eq(emailVerifications.id, inserted.id));
    throw err;
  }

  return {
    codeSent: true,
    expiresInMinutes: VERIFICATION_TTL_MINUTES,
    resendAfterSeconds: RESEND_COOLDOWN_SECONDS,
  };
}

/**
 * Valide et consomme atomiquement le dernier code OTP envoyé à `email`.
 */
export async function verifyAndConsumeEmailCode(email: string, code: string): Promise<void> {
  const normalizedEmail = email.trim().toLowerCase();
  const [verification] = await db
    .select()
    .from(emailVerifications)
    .where(eq(emailVerifications.email, normalizedEmail))
    .orderBy(desc(emailVerifications.createdAt))
    .limit(1);

  if (!verification || verification.verifiedAt !== null || verification.expiresAt.getTime() < Date.now()) {
    throw new ApiError(400, 'Ce code a expiré ou a déjà été utilisé. Demandez un nouveau code.', 'VERIFICATION_CODE_EXPIRED');
  }

  if (verification.attempts >= MAX_CODE_ATTEMPTS) {
    throw new ApiError(429, 'Trop de tentatives invalides. Demandez un nouveau code.', 'VERIFICATION_TOO_MANY_ATTEMPTS');
  }

  const expectedHash = hashCode(normalizedEmail, code);
  if (!isMatchingHash(verification.codeHash, expectedHash)) {
    const newAttempts = verification.attempts + 1;
    await db
      .update(emailVerifications)
      .set({ attempts: sql`${emailVerifications.attempts} + 1` })
      .where(eq(emailVerifications.id, verification.id));

    const remaining = Math.max(0, MAX_CODE_ATTEMPTS - newAttempts);
    const message =
      remaining > 0
        ? `Code invalide. Il vous reste ${remaining} tentative${remaining > 1 ? 's' : ''}.`
        : 'Code invalide. Trop de tentatives, demandez un nouveau code.';
    throw new ApiError(400, message, 'VERIFICATION_CODE_INVALID');
  }

  const [consumed] = await db
    .update(emailVerifications)
    .set({ verifiedAt: new Date() })
    .where(and(eq(emailVerifications.id, verification.id), isNull(emailVerifications.verifiedAt)))
    .returning({ id: emailVerifications.id });

  if (!consumed) {
    throw new ApiError(400, 'Ce code a expiré ou a déjà été utilisé. Demandez un nouveau code.', 'VERIFICATION_CODE_EXPIRED');
  }
}
