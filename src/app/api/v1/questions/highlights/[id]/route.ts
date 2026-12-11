import { createErrorResponse, createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const DELETE = withAuth(
  async (_request, user, context: RouteContext<'/api/v1/questions/highlights/[id]'>) => {
    const { id } = await context.params;
    const deleted = await getServices().questionBank.deleteHighlight(user.userId, id);
    if (!deleted) return createErrorResponse(404, 'not_found');
    return createSuccessResponse({ deleted: true });
  },
);
