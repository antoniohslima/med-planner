import { z } from 'zod';

import {
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const updateNoteSchema = z.object({
  body: z.string().min(1).max(5000),
});

export const PATCH = withAuth(
  async (request, user, context: RouteContext<'/api/v1/questions/notes/[id]'>) => {
    const { id } = await context.params;
    if (!isUuid(id)) return createErrorResponse(404, 'not_found');
    const body = await request.json().catch(() => null);
    const input = validateRequestBody(updateNoteSchema, body);
    const note = await getServices().questionBank.updateNote(user.userId, id, input.body);
    if (!note) return createErrorResponse(404, 'not_found');
    return createSuccessResponse({ note });
  },
);

export const DELETE = withAuth(
  async (_request, user, context: RouteContext<'/api/v1/questions/notes/[id]'>) => {
    const { id } = await context.params;
    if (!isUuid(id)) return createErrorResponse(404, 'not_found');
    const deleted = await getServices().questionBank.deleteNote(user.userId, id);
    if (!deleted) return createErrorResponse(404, 'not_found');
    return createSuccessResponse({ deleted: true });
  },
);
