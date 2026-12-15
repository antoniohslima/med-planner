import { z } from 'zod';

import { createErrorResponse, createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { MAX_SUBJECT_ID_LENGTH } from '@/lib/validation';
import { addSubjectToDay } from '@/modules/container';

export const runtime = 'nodejs';

const addItemSchema = z.object({
  subject_id: z.string().min(1).max(MAX_SUBJECT_ID_LENGTH),
});

// POST /api/v1/day/items — manually append a subject to today's plan.
export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(addItemSchema, body);

  const result = await addSubjectToDay(user.userId, input.subject_id);
  if (!result.ok) {
    const status = result.reason === 'plan_not_open' ? 409 : result.reason === 'subject_not_active' ? 400 : 409;
    return createErrorResponse(status, result.reason);
  }

  return createSuccessResponse({ plan: result.view }, 201);
});
