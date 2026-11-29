import { getEnv } from "../../config/env.js";
import { logger } from "../../common/logger.js";

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

const RESET_EXPIRY_MINUTES = "60";

async function sendViaResend(input: SendEmailInput): Promise<boolean> {
  const env = getEnv();
  if (!env.EMAIL_PROVIDER_KEY) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.EMAIL_PROVIDER_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        ...(input.text ? { text: input.text } : {}),
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      logger.error({ status: res.status, to: input.to }, "email_send_failed");
      return false;
    }
    return true;
  } catch (err) {
    logger.error({ err, to: input.to }, "email_send_error");
    return false;
  }
}

/**
 * Sends an email. In development without EMAIL_PROVIDER_KEY, the message is
 * logged instead (so reset links are usable locally). Returns true if sent.
 */
export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  const env = getEnv();
  const sent = await sendViaResend(input);
  if (!sent && env.NODE_ENV !== "production") {
    logger.info({ to: input.to, subject: input.subject, html: input.html }, "email_dev_fallback");
    return true;
  }
  return sent;
}

export function passwordResetEmail(
  resetUrl: string,
  locale: string,
): { subject: string; html: string; text: string } {
  const isFr = locale !== "en";
  const subject = isFr
    ? "Réinitialisation de votre mot de passe LevelDev"
    : "Reset your LevelDev password";
  const text = isFr
    ? `Bonjour,\n\nCliquez sur ce lien pour réinitialiser votre mot de passe (valable ${RESET_EXPIRY_MINUTES} min) :\n${resetUrl}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet email.`
    : `Hello,\n\nClick this link to reset your password (valid for ${RESET_EXPIRY_MINUTES} min):\n${resetUrl}\n\nIf you did not request this, ignore this email.`;
  const html = `<!doctype html><html><body style="font-family:sans-serif;max-width:480px;margin:auto;padding:24px">
<h2>LevelDev</h2>
<p>${isFr ? "Réinitialisez votre mot de passe" : "Reset your password"}</p>
<p><a href="${resetUrl}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none">${isFr ? "Réinitialiser" : "Reset"}</a></p>
<p style="color:#666;font-size:13px">${isFr ? `Lien valable ${RESET_EXPIRY_MINUTES} minutes.` : `Link valid for ${RESET_EXPIRY_MINUTES} minutes.`}<br/>${resetUrl}</p>
</body></html>`;
  return { subject, html, text };
}
