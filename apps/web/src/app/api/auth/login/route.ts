import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { users, organizations, subscriptions, plans } from '@/lib/db/schema';
import { eq, sql } from 'drizzle-orm';
import type { TenantClient } from '@/lib/db';
import bcrypt from 'bcryptjs';
import { subscriptionService } from '@/lib/services/subscription.service';
import { isOnboardingRequired, PASSWORD_CHANGE_PAGE, setAuthCookie } from '@/lib/auth/session';
import { getAccessBlock } from '@/lib/business/subscriptionAccess';
import { clientIp, loginThrottleResponse, recordLoginFailure } from '@/lib/auth/loginThrottle';
import { ApiError } from '@/lib/api/errors';
import {
  maskEmail,
  sendOrReuseAdminVerificationCode,
  verifyAndConsumeEmailCode,
} from '@/lib/auth/emailVerification';

export async function POST(request: Request) {
  try {
    // Vérification et suspension paresseuse des abonnements expirés (sans bloquer la requête)
    subscriptionService.checkAndSuspendExpiredOrgs().catch(console.error);

    const body = await request.json();
    const rawIdentifier =
      typeof body.identifier === 'string'
        ? body.identifier.trim()
        : typeof body.matricule === 'string'
          ? body.matricule.trim()
          : typeof body.email === 'string'
            ? body.email.trim()
            : '';
    const password = body.password;
    const ip = clientIp(request);

    if (!rawIdentifier || !password) {
      return NextResponse.json(
        { error: 'Adresse e-mail ou matricule et mot de passe requis.' },
        { status: 400 }
      );
    }

    const isEmail = rawIdentifier.includes('@');
    const normalizedIdentifier = isEmail ? rawIdentifier.toLowerCase() : rawIdentifier.toUpperCase();

    // Login has no organization context yet, so the server-only admin client performs this global lookup.
    const [user] = await db
      .select()
      .from(users)
      .where(isEmail ? sql`lower(${users.email}) = ${normalizedIdentifier}` : eq(users.matricule, normalizedIdentifier))
      .limit(1);

    // Trop d'échecs récents sur cet identifiant ou depuis cette connexion : refus avant tout contrôle.
    const throttled = await loginThrottleResponse(normalizedIdentifier, ip, user?.lastLoginAt);
    if (throttled) return throttled;

    if (!user) {
      await recordLoginFailure(normalizedIdentifier, ip);
      return NextResponse.json(
        { error: 'Identifiant ou mot de passe incorrect.' },
        { status: 401 }
      );
    }

    // Validate password
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);

    if (!isPasswordValid) {
      await recordLoginFailure(normalizedIdentifier, ip, user.id);
      return NextResponse.json(
        { error: 'Identifiant ou mot de passe incorrect.' },
        { status: 401 }
      );
    }

    // Check if the user is active and not archived
    if (user.archivedAt) {
      return NextResponse.json(
        { error: 'Ce compte a été archivé.' },
        { status: 403 }
      );
    }
    if (user.status !== 'actif') {
      return NextResponse.json(
        { error: 'Ce compte est désactivé.' },
        { status: 403 }
      );
    }

    // Un Super Admin sans organisation cliente doit utiliser le portail /admin/login
    if (user.isSuperAdmin && !user.organizationId) {
      return NextResponse.json(
        { error: "Ce compte Super Administrateur doit se connecter via l'espace dédié : /admin/login" },
        { status: 403 }
      );
    }

    // Vérifier si l'organisation cliente est suspendue
    let onboardingRequired = false;
    if (user.organizationId) {
      const [org] = await db.select().from(organizations).where(eq(organizations.id, user.organizationId)).limit(1);
      const [subscription] = await db.select().from(subscriptions).where(eq(subscriptions.organizationId, user.organizationId)).limit(1);
      const plan = subscription?.planId ? (await db.select().from(plans).where(eq(plans.id, subscription.planId)).limit(1))[0] : undefined;
      // Suspension, fin d'essai ou d'abonnement : vérifiée ici sans attendre la suspension différée.
      const block = org ? getAccessBlock(org, subscription ? { ...subscription, plan: plan ? { price: plan.price } : null } : null) : null;
      if (block) {
        return NextResponse.json({ error: block.message, code: block.code }, { status: 403 });
      }
      onboardingRequired = await isOnboardingRequired(db as unknown as TenantClient, user.organizationId, user.roles);
    }

    // Contrainte ADMIN : l'adresse e-mail d'un nouvel administrateur doit être vérifiée lors de sa première connexion.
    let justVerifiedEmail = false;
    if (user.roles.includes('ADMIN') && !user.emailVerifiedAt) {
      const code = typeof body.verificationCode === 'string' ? body.verificationCode.replace(/\s+/g, '') : '';
      const forceResend = Boolean(body.resendVerification);

      if (code && !forceResend) {
        if (!/^\d{6}$/.test(code)) {
          return NextResponse.json(
            { error: 'Veuillez saisir le code à 6 chiffres reçu par e-mail.', code: 'VERIFICATION_CODE_INVALID' },
            { status: 400 }
          );
        }
        await verifyAndConsumeEmailCode(user.email, code);
        justVerifiedEmail = true;
      } else {
        const result = await sendOrReuseAdminVerificationCode({
          email: user.email,
          firstName: user.firstName,
          forceResend,
        });
        return NextResponse.json({
          success: false,
          verificationRequired: true,
          maskedEmail: maskEmail(user.email),
          ...result,
        });
      }
    }

    const now = new Date();
    await db
      .update(users)
      .set({
        lastLoginAt: now,
        ...(justVerifiedEmail ? { emailVerifiedAt: now } : {}),
      })
      .where(eq(users.id, user.id));

    // Mot de passe provisoire (création ou réinitialisation par un tiers) : le middleware
    // cantonne la session à la page de changement de mot de passe tant que ce drapeau est présent.
    const passwordChangeRequired = user.mustChangePassword;
    const redirectTo = passwordChangeRequired ? PASSWORD_CHANGE_PAGE : onboardingRequired ? '/onboarding' : null;

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        roles: user.roles,
        organizationId: user.organizationId,
      },
      onboardingRequired,
      passwordChangeRequired,
      redirectTo,
    });

    await setAuthCookie(response, {
      userId: user.id,
      orgId: user.organizationId ?? '',
      roles: user.roles,
      ...(passwordChangeRequired ? { mustChangePassword: true } : {}),
    });

    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.status });
    }
    console.error('Login error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
