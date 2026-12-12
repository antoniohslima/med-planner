import { createErrorResponse, createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { readSessionToken } from '@/lib/session-cookie';
import { hashSessionToken } from '@/modules/auth/auth.service';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async (request, user) => {
  const token = readSessionToken(request);
  const sessions = await getServices().settings.listActiveSessions(
    user.userId,
    token ? hashSessionToken(token) : null,
  );
  return createSuccessResponse({ sessions });
});

export const DELETE = withAuth(async (request, user) => {
  const token = readSessionToken(request);
  if (!token) return createErrorResponse(401, 'unauthorized');
  const revoked = await getServices().settings.revokeOtherSessions(
    user.userId,
    hashSessionToken(token),
  );
  return createSuccessResponse({ revoked });
});
