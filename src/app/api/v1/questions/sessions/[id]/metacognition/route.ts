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

const metacognitionSchema = z.object({
  question_id: z.string().min(1).max(MAX_QUESTION_ID_LENGTH),
  metacognition: z.enum([
    'wrong',
    'correct',
    'guessed',
    'confident_correct',
    'lucky_correct',
    'concept_error',
    'distraction_error',
  ]),
});

export const POST = withAuth(
  async (
    request,
    user,
    context: RouteContext<'/api/v1/questions/sessions/[id]/metacognition'>,
  ) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = validateRequestBody(metacognitionSchema, body);
    const result = await getServices().questionBank.registerMetacognition(
      user.userId,
      id,
      input.question_id,
      input.metacognition,
    );
    if (!result) return createErrorResponse(422, 'invalid_metacognition');
    return createSuccessResponse(result);
  },
);
