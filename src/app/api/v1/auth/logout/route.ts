import { NextResponse, type NextRequest } from 'next/server';

import { clearSessionCookie, readSessionToken } from '@/lib/session-cookie';
import { getLogger } from '@/lib/logger';
import { withRequestLogging } from '@/lib/request-logging';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const POST = withRequestLogging(async (request: NextRequest): Promise<Response> => {
  const token = readSessionToken(request);
  if (token) {
    await getServices().auth.logout(token);
    getLogger().info('auth.logout.succeeded');
  }

  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(response);
  return response;
});
