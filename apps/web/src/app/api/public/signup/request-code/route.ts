import { NextResponse } from 'next/server';
import { ApiError, toErrorResponse } from '@/lib/api/errors';
import { requestSignupVerificationCode } from '@/lib/business/signup';
import { signupSchema } from '@/lib/validation/signup';
import { clientIp } from '@/lib/auth/loginThrottle';

/**
 * Demande d'un code de vérification à 6 chiffres avant création de l'établissement.
 */
export async function POST(request: Request) {
  try {
    const parsed = signupSchema.safeParse(await request.json());
    if (!parsed.success) {
      const first = parsed.error.issues[0]?.message ?? 'Formulaire incomplet.';
      throw new ApiError(400, first, 'VALIDATION_ERROR', parsed.error.flatten().fieldErrors);
    }
    // Champ piège rempli : robot. Réponse neutre, aucun e-mail envoyé.
    if (parsed.data.website) {
      throw new ApiError(400, 'Inscription impossible.', 'SIGNUP_REJECTED');
    }

    const result = await requestSignupVerificationCode(parsed.data, clientIp(request));
    return NextResponse.json({ sent: true, ...result }, { status: 200 });
  } catch (err) {
    return toErrorResponse(err);
  }
}
