import { createErrorResponse, createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const POST = withAuth(
  async (_request, user, context: RouteContext<'/api/v1/questions/sessions/[id]/resume'>) => {
    const { id } = await context.params;
    const session = await getServices().questionBank.resumeSession(user.userId, id);
    if (!session) return createErrorResponse(404, 'not_found');
    return createSuccessResponse({ session });
  },
);
