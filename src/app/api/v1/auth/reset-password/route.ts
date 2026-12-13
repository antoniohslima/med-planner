import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { getLogger } from '@/lib/logger';
import { withRequestLogging } from '@/lib/request-logging';
import { resetPassword } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  token: z.string().min(1).max(200),
  password: z.string().min(8).max(200),
});

export const POST = withRequestLogging(async (request: NextRequest): Promise<Response> => {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const ok = await resetPassword(body.token, body.password);

    if (!ok) {
      getLogger().info('auth.password_reset.invalid_token');
      return NextResponse.json({ error: 'invalid_token' }, { status: 400 });
    }

    getLogger().info('auth.password_reset.completed');
    return NextResponse.json({ data: { ok: true } }, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    getLogger().error({ err: error }, 'auth.password_reset.error');
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
});
