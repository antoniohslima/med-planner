import { z } from 'zod';

import {
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const pauseSchema = z.object({
  current_position: z.number().int().min(0).max(100).nullable().optional(),
});

export const POST = withAuth(
  async (request, user, context: RouteContext<'/api/v1/questions/sessions/[id]/pause'>) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = validateRequestBody(pauseSchema, body ?? {});
    const session = await getServices().questionBank.pauseSession(
      user.userId,
      id,
      input.current_position ?? null,
    );
    if (!session) return createErrorResponse(404, 'not_found');
    return createSuccessResponse({ session });
  },
);
