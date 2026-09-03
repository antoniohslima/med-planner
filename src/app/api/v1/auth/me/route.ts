import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';

export const runtime = 'nodejs';

// GET /api/v1/auth/me — the signed-in user, or 401.
export const GET = withAuth(async (_request, user) => {
  return createSuccessResponse({ userId: user.userId, email: user.email });
});
