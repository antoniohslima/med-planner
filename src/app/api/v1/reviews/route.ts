import { z } from 'zod';

import { createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { MAX_IDEMPOTENCY_KEY_LENGTH, MAX_SUBJECT_ID_LENGTH } from '@/lib/validation';
import { registerBlock } from '@/modules/container';

export const runtime = 'nodejs';

const registerReviewSchema = z.object({
  subject_id: z.string().min(1).max(MAX_SUBJECT_ID_LENGTH),
  // Total correct across the item's questions (blocks × 5). The service clamps
  // to the item's real size and splits it into per-block scores; 200 is the
  // hard ceiling (max daily goal).
  correct_count: z.number().int().min(0).max(200),
  idempotency_key: z.string().min(1).max(MAX_IDEMPOTENCY_KEY_LENGTH),
});

// POST /api/v1/reviews — register one block review (idempotent on idempotency_key).
export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(registerReviewSchema, body);

  const result = await registerBlock(user.userId, {
    subjectId: input.subject_id,
    correctCount: input.correct_count,
    idempotencyKey: input.idempotency_key,
  });

  return createSuccessResponse(result);
});
