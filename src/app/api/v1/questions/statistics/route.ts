import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async (_request, user) => {
  const statistics = await getServices().questionBank.getStatistics(user.userId);
  return createSuccessResponse(statistics);
});
