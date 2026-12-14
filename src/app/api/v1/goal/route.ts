import { z } from 'zod';

import { createErrorResponse, createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';
import { GoalValidationError } from '@/modules/goal/goal.service';

export const runtime = 'nodejs';

const institutionSchema = z.object({
  state: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(200),
  sigla: z.string().trim().min(1).max(40),
  board: z.string().max(120).nullable(),
  process: z.string().max(120).nullable(),
});

const saveGoalSchema = z.object({
  specialty: z.string().trim().min(1).max(120),
  institutions: z.array(institutionSchema).min(1).max(5),
  exam_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

// GET /api/v1/goal — current study goal (specialty + top 5 institutions).
export const GET = withAuth(async (_request, user) => {
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  const goal = await services.goal.getGoal(user.userId);
  return createSuccessResponse({ goal });
});

// POST /api/v1/goal — save specialty + top 5 institutions (configures incidence).
export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(saveGoalSchema, body);

  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  try {
    const goal = await services.goal.saveGoal(user.userId, {
      specialty: input.specialty,
      institutions: input.institutions,
      examDate: input.exam_date,
    });
    return createSuccessResponse({ goal });
  } catch (error) {
    if (error instanceof GoalValidationError) {
      return createErrorResponse(422, error.message);
    }
    throw error;
  }
});
