import { z } from 'zod';

import { createErrorResponse, createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { MAX_SUBJECT_ID_LENGTH } from '@/lib/validation';
import { CustomSubjectValidationError } from '@/modules/custom-subject/custom-subject.service';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const createSchema = z.object({
  name: z.string().min(1).max(200),
  parentId: z.string().min(1).max(MAX_SUBJECT_ID_LENGTH),
  weight: z.number().int().min(1).max(5),
  incidence: z.number().min(0).max(5),
});

export const GET = withAuth(async (_req, user) => {
  const subjects = await getServices().customSubject.list(user.userId);
  return createSuccessResponse({ subjects });
});

export const POST = withAuth(async (req, user) => {
  const body = validateRequestBody(createSchema, await req.json().catch(() => null));
  try {
    const subject = await getServices().customSubject.create(user.userId, body);
    return createSuccessResponse({ subject }, 201);
  } catch (error) {
    if (error instanceof CustomSubjectValidationError) {
      return createErrorResponse(422, error.message);
    }
    throw error;
  }
});
