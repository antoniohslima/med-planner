import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

// GET /api/v1/progress — per-subject and per-area progress overview.
export const GET = withAuth(async (_request, user) => {
  const overview = await getServices().progress.getProgressOverview(user.userId);
  return createSuccessResponse(overview);
});
