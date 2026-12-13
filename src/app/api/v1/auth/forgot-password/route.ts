import { NextResponse, after, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { sendPasswordResetEmail } from '@/lib/mailer';
import { emailSchema } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: emailSchema,
});

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const origin = process.env.APP_URL ?? request.nextUrl.origin;

    after(async () => {
      try {
        const result = await getServices().auth.requestPasswordReset(body.email);
        if (!result) return;
        const resetUrl = `${origin}/redefinir-senha?token=${encodeURIComponent(result.token)}`;
        const sent = await sendPasswordResetEmail({ to: result.email, resetUrl });
        if (!sent) console.error('password_reset_email_not_sent');
      } catch (error) {
        console.error('password_reset_request_failed', error);
      }
    });

    return NextResponse.json({ data: { ok: true } }, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
