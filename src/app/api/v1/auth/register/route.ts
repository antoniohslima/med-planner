import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { setSessionCookie } from '@/lib/session-cookie';
import { emailSchema } from '@/lib/validation';
import { EmailTakenError } from '@/modules/auth/auth.service';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: emailSchema,
  password: z.string().min(8).max(200),
});

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const { user, token } = await getServices().auth.register(body);

    const response = NextResponse.json({ data: { user } }, { status: 201 });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    if (error instanceof EmailTakenError) {
      return NextResponse.json({ error: 'email_taken' }, { status: 409 });
    }
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
