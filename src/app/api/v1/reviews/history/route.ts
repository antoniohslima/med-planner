import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getReviewHistory } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async (_request, user) => {
  const days = await getReviewHistory(user.userId);
  return createSuccessResponse({ days });
});
