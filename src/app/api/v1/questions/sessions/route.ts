import { z } from 'zod';

import { createErrorResponse, createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { MAX_EXAM_LABEL_LENGTH, MAX_SUBJECT_ID_LENGTH } from '@/lib/validation';
import { getServices } from '@/modules/container';
import { NoQuestionsMatchError } from '@/modules/question-bank/question-bank.service';

export const runtime = 'nodejs';

export const GET = withAuth(async (_request, user) => {
  const sessions = await getServices().questionBank.listOngoingSessions(user.userId);
  return createSuccessResponse({ sessions });
});

const createSessionSchema = z.object({
  subject_ids: z.array(z.string().min(1).max(MAX_SUBJECT_ID_LENGTH)).max(200).default([]),
  name: z.string().max(80).nullable().optional(),
  order: z.enum(['random', 'sequential']).default('random'),
  process: z.string().min(1).max(MAX_EXAM_LABEL_LENGTH).nullable().optional(),
  institution: z.string().min(1).max(MAX_EXAM_LABEL_LENGTH).nullable().optional(),
  year: z.number().int().nullable().optional(),
  include_annulled: z.boolean().default(false),
  include_outdated: z.boolean().default(false),
  include_problematic: z.boolean().default(false),
  exclude_preliminary: z.boolean().default(false),
  quantity: z.number().int().min(1).max(100).default(10),
  mode: z.enum(['new_only', 'new_and_review', 'review_only']).default('new_and_review'),
});

export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(createSessionSchema, body);
  try {
    const session = await getServices().questionBank.createSession(user.userId, {
      subjectIds: input.subject_ids,
      name: input.name ?? null,
      order: input.order,
      process: input.process ?? input.institution ?? null,
      year: input.year ?? null,
      includeAnnulled: input.include_annulled,
      includeOutdated: input.include_outdated,
      includeProblematic: input.include_problematic,
      excludePreliminary: input.exclude_preliminary,
      quantity: input.quantity,
      mode: input.mode,
    });
    return createSuccessResponse({ session });
  } catch (error) {
    if (error instanceof NoQuestionsMatchError) {
      return createErrorResponse(422, 'no_questions_match');
    }
    throw error;
  }
});
