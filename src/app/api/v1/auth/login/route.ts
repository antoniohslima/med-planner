import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { setSessionCookie } from '@/lib/session-cookie';
import { emailSchema } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const result = await getServices().auth.login(body);

    if (!result) {
      return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 });
    }

    const response = NextResponse.json({ data: { user: result.user } }, { status: 200 });
    setSessionCookie(response, result.token);
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
