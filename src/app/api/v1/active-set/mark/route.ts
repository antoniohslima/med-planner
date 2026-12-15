import { z } from 'zod';

import { createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { MAX_SUBJECT_ID_LENGTH } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const markSchema = z.object({
  subject_id: z.string().min(1).max(MAX_SUBJECT_ID_LENGTH),
  active: z.boolean(),
});

// POST /api/v1/active-set/mark — add or remove a subject from the rotation.
export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(markSchema, body);

  await getServices().activeSet.markSubject(user.userId, input.subject_id, input.active);
  return createSuccessResponse({ subjectId: input.subject_id, active: input.active });
});
