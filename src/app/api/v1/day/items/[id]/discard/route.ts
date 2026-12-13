import { createErrorResponse, createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

// POST /api/v1/day/items/[id]/discard — mark a plan item discarded.
export const POST = withAuth(
  async (_request, user, context: RouteContext<'/api/v1/day/items/[id]/discard'>) => {
    const { id } = await context.params;
    if (!isUuid(id)) return createErrorResponse(404, 'not_found');
    const ok = await getServices().dayPlan.updateItemStatus(user.userId, id, 'discarded');
    if (!ok) return createErrorResponse(404, 'not_found');
    return createSuccessResponse({ id, status: 'discarded' });
  },
);
