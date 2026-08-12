import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

// GET /api/v1/active-set — the subjects currently in the user's rotation.
export const GET = withAuth(async (_request, user) => {
  const active = await getServices().activeSet.listActive(user.userId);
  return createSuccessResponse({ subjects: active });
});
