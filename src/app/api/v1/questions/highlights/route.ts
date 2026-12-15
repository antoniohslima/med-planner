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

export const GET = withAuth(async (request, user) => {
  const questionId = request.nextUrl.searchParams.get('question_id');
  const highlights = await getServices().questionBank.listHighlights(
    user.userId,
    questionId,
  );
  return createSuccessResponse({ highlights });
});

const createHighlightSchema = z.object({
  question_id: z.string().min(1).max(MAX_QUESTION_ID_LENGTH),
  field: z.enum(['statement', 'alternative']),
  alternative_index: z.number().int().min(0).max(4).nullable().optional(),
  start_offset: z.number().int().min(0),
  end_offset: z.number().int().min(1),
  color: z.enum(['yellow', 'green', 'pink', 'blue']),
});

export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(createHighlightSchema, body);
  const highlight = await getServices().questionBank.createHighlight(user.userId, {
    questionId: input.question_id,
    field: input.field,
    alternativeIndex: input.alternative_index ?? null,
    startOffset: input.start_offset,
    endOffset: input.end_offset,
    color: input.color,
  });
  if (!highlight) return createErrorResponse(400, 'invalid_highlight');
  return createSuccessResponse({ highlight }, 201);
});
