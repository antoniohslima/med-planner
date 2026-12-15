import { NextResponse, after, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { AppUrlNotConfiguredError, resolveAppOrigin } from '@/lib/app-url';
import { sendPasswordResetEmail } from '@/lib/mailer';
import { emailSchema } from '@/lib/validation';
import { emailDomain, getLogger } from '@/lib/logger';
import { withRequestLogging } from '@/lib/request-logging';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: emailSchema,
});

export const POST = withRequestLogging(async (request: NextRequest): Promise<Response> => {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));

    const logger = getLogger({ emailDomain: emailDomain(body.email) });
    logger.info('auth.password_reset.requested');

    let origin: string;
    try {
      origin = resolveAppOrigin(request.nextUrl.origin);
    } catch (error) {
      if (!(error instanceof AppUrlNotConfiguredError)) throw error;
      logger.error({ err: error }, 'auth.password_reset.app_url_missing');
      return NextResponse.json({ data: { ok: true } }, { status: 200 });
    }

    after(async () => {
      try {
        const result = await getServices().auth.requestPasswordReset(body.email);
        if (!result) {
          logger.info('auth.password_reset.unknown_email');
          return;
        }
        const resetUrl = `${origin}/redefinir-senha?token=${encodeURIComponent(result.token)}`;
        const sent = await sendPasswordResetEmail({ to: result.email, resetUrl });
        if (sent) {
          logger.info('auth.password_reset.email_sent');
        } else {
          logger.warn('auth.password_reset.email_not_sent');
        }
      } catch (error) {
        logger.error({ err: error }, 'auth.password_reset.request_failed');
      }
    });

    return NextResponse.json({ data: { ok: true } }, { status: 200 });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    getLogger().error({ err: error }, 'auth.password_reset.error');
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
});
