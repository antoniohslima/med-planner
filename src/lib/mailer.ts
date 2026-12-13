import { emailDomain, getLogger } from '@/lib/logger';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';

export async function sendPasswordResetEmail(input: {
  to: string;
  resetUrl: string;
}): Promise<boolean> {
  const logger = getLogger({ provider: 'resend', emailDomain: emailDomain(input.to) });
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!apiKey || !from) {
    logger.warn('mailer.not_configured');
    return false;
  }

  const startedAt = performance.now();
  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      signal: AbortSignal.timeout(10_000),
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: 'Pulso — crie uma senha nova',
        text: [
          'Você pediu para redefinir sua senha do Pulso.',
          '',
          `Crie uma senha nova neste link (vale por 1 hora): ${input.resetUrl}`,
          '',
          'Se não foi você, ignore este e-mail — sua senha continua a mesma.',
        ].join('\n'),
      }),
    });

    const durationMs = Math.round(performance.now() - startedAt);
    if (response.ok) {
      logger.info({ status: response.status, durationMs }, 'mailer.send.succeeded');
    } else {
      logger.warn({ status: response.status, durationMs }, 'mailer.send.rejected');
    }
    return response.ok;
  } catch (error) {
    const durationMs = Math.round(performance.now() - startedAt);
    logger.error({ err: error, durationMs }, 'mailer.send.failed');
    return false;
  }
}
