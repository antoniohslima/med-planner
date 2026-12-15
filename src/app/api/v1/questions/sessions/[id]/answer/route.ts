import { z } from 'zod';

import {
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { MAX_QUESTION_ID_LENGTH } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const answerSchema = z.object({
  question_id: z.string().min(1).max(MAX_QUESTION_ID_LENGTH),
  chosen_alternative: z.number().int().min(0).max(4),
  duration_seconds: z.number().int().min(0).max(7200).nullable().optional(),
});

export const POST = withAuth(
  async (request, user, context: RouteContext<'/api/v1/questions/sessions/[id]/answer'>) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = validateRequestBody(answerSchema, body);
    const result = await getServices().questionBank.answerQuestion(
      user.userId,
      id,
      input.question_id,
      input.chosen_alternative,
      input.duration_seconds ?? null,
    );
    if (!result) return createErrorResponse(404, 'not_found');
    return createSuccessResponse(result);
  },
);
