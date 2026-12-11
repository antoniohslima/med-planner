import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { sendPasswordResetEmail } from '@/lib/mailer';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
});

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const result = await getServices().auth.requestPasswordReset(body.email);

    if (result) {
      const origin = process.env.APP_URL ?? request.nextUrl.origin;
      const resetUrl = `${origin}/redefinir-senha?token=${encodeURIComponent(result.token)}`;
      await sendPasswordResetEmail({ to: result.email, resetUrl }).catch(() => false);
    }

    return NextResponse.json({ data: { ok: true } }, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
