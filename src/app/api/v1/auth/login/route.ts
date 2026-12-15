import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { setSessionCookie } from '@/lib/session-cookie';
import { emailSchema, MAX_LOGIN_PASSWORD_LENGTH } from '@/lib/validation';
import { emailDomain, getLogger } from '@/lib/logger';
import { withRequestLogging } from '@/lib/request-logging';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(MAX_LOGIN_PASSWORD_LENGTH),
});

export const POST = withRequestLogging(async (request: NextRequest): Promise<Response> => {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const result = await getServices().auth.login(body);

    if (!result) {
      getLogger().info({ emailDomain: emailDomain(body.email) }, 'auth.login.failed');
      return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 });
    }

    getLogger({ userId: result.user.id }).info('auth.login.succeeded');
    const response = NextResponse.json({ data: { user: result.user } }, { status: 200 });
    setSessionCookie(response, result.token);
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    getLogger().error({ err: error }, 'auth.login.error');
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
});
