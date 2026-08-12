import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { undoLastReview } from '@/modules/container';

export const runtime = 'nodejs';

// DELETE /api/v1/reviews/last — undo the most recent review of the current day.
export const DELETE = withAuth(async (_request, user) => {
  const result = await undoLastReview(user.userId);
  return createSuccessResponse(result);
});
