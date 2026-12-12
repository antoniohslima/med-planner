export async function sendPasswordResetEmail(input: {
  to: string;
  resetUrl: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!apiKey || !from) {
    return false;
  }

  const response = await fetch('https://api.resend.com/emails', {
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

  return response.ok;
}
