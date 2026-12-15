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
  const search = request.nextUrl.searchParams.get('search');
  const questions = await getServices().questionBank.listAnnotatedQuestions(
    user.userId,
    search,
  );
  return createSuccessResponse({ questions });
});

const createNoteSchema = z.object({
  question_id: z.string().min(1).max(MAX_QUESTION_ID_LENGTH),
  body: z.string().min(1).max(5000),
});

export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(createNoteSchema, body);
  const note = await getServices().questionBank.createNote(
    user.userId,
    input.question_id,
    input.body,
  );
  if (!note) return createErrorResponse(404, 'not_found');
  return createSuccessResponse({ note }, 201);
});
