import { Resend } from 'resend';
import { ApiError } from '@/lib/api/errors';

interface SendVerificationEmailInput {
  to: string;
  firstName: string;
  code: string;
  expiresMinutes: number;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function sendSignupVerificationCode({
  to,
  firstName,
  code,
  expiresMinutes,
}: SendVerificationEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new ApiError(
      503,
      "Le service d'envoi d'e-mails n'est pas configuré. Contactez-nous.",
      'EMAIL_SERVICE_UNAVAILABLE'
    );
  }

  const from = process.env.EMAIL_FROM || 'Warriors Management <onboarding@resend.dev>';
  const formattedCode = `${code.slice(0, 3)} ${code.slice(3)}`;
  const safeName = escapeHtml(firstName);

  const html = `
<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background-color:#FBFAFA;font-family:Arial,Helvetica,sans-serif;color:#0D0A0C;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#FFFFFF;border:1px solid #E6E0E3;border-radius:16px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#5D0E41;">
                  Warriors Management
                </p>
                <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0D0A0C;">
                  Vérifiez votre adresse e-mail
                </h1>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#5C5659;">
                  Bonjour ${safeName}, saisissez le code ci-dessous pour finaliser la création de votre espace.
                </p>
                <div style="background:#F4E9EF;border-radius:12px;padding:20px;text-align:center;margin:0 0 24px;">
                  <span style="font-size:32px;font-weight:700;letter-spacing:0.2em;color:#5D0E41;font-variant-numeric:tabular-nums;">
                    ${formattedCode}
                  </span>
                </div>
                <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#5C5659;">
                  Ce code est valable pendant ${expiresMinutes} minutes.
                </p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:#8A8286;">
                  Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  const text = [
    `Bonjour ${firstName},`,
    '',
    `Votre code de vérification Warriors Management : ${formattedCode}`,
    '',
    `Ce code est valable pendant ${expiresMinutes} minutes.`,
    "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail.",
  ].join('\n');

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to,
    subject: 'Votre code de vérification Warriors Management',
    html,
    text,
  });

  if (error) {
    console.error('Resend send error:', error);
    throw new ApiError(
      502,
      "Impossible d'envoyer l'e-mail de vérification. Vérifiez votre adresse et réessayez.",
      'EMAIL_SEND_FAILED'
    );
  }
}

export async function sendAdminVerificationCode({
  to,
  firstName,
  code,
  expiresMinutes,
}: SendVerificationEmailInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new ApiError(
      503,
      "Le service d'envoi d'e-mails n'est pas configuré. Contactez-nous.",
      'EMAIL_SERVICE_UNAVAILABLE'
    );
  }

  const from = process.env.EMAIL_FROM || 'Warriors Management <onboarding@resend.dev>';
  const formattedCode = `${code.slice(0, 3)} ${code.slice(3)}`;
  const safeName = escapeHtml(firstName);

  const html = `
<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background-color:#FBFAFA;font-family:Arial,Helvetica,sans-serif;color:#0D0A0C;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#FFFFFF;border:1px solid #E6E0E3;border-radius:16px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#5D0E41;">
                  Warriors Management
                </p>
                <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0D0A0C;">
                  Confirmez votre adresse e-mail administrateur
                </h1>
                <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#5C5659;">
                  Bonjour ${safeName}, saisissez le code ci-dessous pour vérifier votre adresse e-mail et activer votre accès administrateur.
                </p>
                <div style="background:#F4E9EF;border-radius:12px;padding:20px;text-align:center;margin:0 0 24px;">
                  <span style="font-size:32px;font-weight:700;letter-spacing:0.2em;color:#5D0E41;font-variant-numeric:tabular-nums;">
                    ${formattedCode}
                  </span>
                </div>
                <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#5C5659;">
                  Ce code est valable pendant ${expiresMinutes} minutes.
                </p>
                <p style="margin:0;font-size:12px;line-height:1.5;color:#8A8286;">
                  Si vous n'êtes pas à l'origine de cette connexion, vous pouvez ignorer cet e-mail et prévenir l'administrateur de votre organisation.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  const text = [
    `Bonjour ${firstName},`,
    '',
    `Votre code de vérification administrateur Warriors Management : ${formattedCode}`,
    '',
    `Ce code est valable pendant ${expiresMinutes} minutes.`,
    "Si vous n'êtes pas à l'origine de cette connexion, vous pouvez ignorer cet e-mail.",
  ].join('\n');

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to,
    subject: 'Confirmez votre adresse e-mail administrateur — Warriors Management',
    html,
    text,
  });

  if (error) {
    console.error('Resend send error:', error);
    throw new ApiError(
      502,
      "Impossible d'envoyer l'e-mail de vérification. Vérifiez votre adresse et réessayez.",
      'EMAIL_SEND_FAILED'
    );
  }
}
