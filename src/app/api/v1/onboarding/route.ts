import { z } from 'zod';

import { MAX_DAILY_GOAL, MIN_DAILY_GOAL } from '@/modules/account/account.service';
import { createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import {
  MAX_FOCUS_AREAS,
  MAX_FOCUS_AREA_LENGTH,
  MAX_JOURNEY_STAGE_LENGTH,
  timezoneSchema,
} from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const onboardingSchema = z.object({
  journey_stage: z.string().min(1).max(MAX_JOURNEY_STAGE_LENGTH),
  daily_goal: z.number().int().min(MIN_DAILY_GOAL).max(MAX_DAILY_GOAL).optional(),
  focus_areas: z.array(z.string().min(1).max(MAX_FOCUS_AREA_LENGTH)).max(MAX_FOCUS_AREAS).optional(),
  timezone: timezoneSchema.optional(),
});

// POST /api/v1/onboarding — set preferences and populate the active set.
export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(onboardingSchema, body);

  const result = await getServices().onboarding.onboard(user.userId, user.email, {
    journeyStage: input.journey_stage,
    dailyGoal: input.daily_goal,
    focusAreas: input.focus_areas,
    timezone: input.timezone,
  });

  return createSuccessResponse(result, 201);
});
