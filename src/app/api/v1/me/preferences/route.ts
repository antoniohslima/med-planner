import { z } from 'zod';

import { MAX_DAILY_GOAL, MIN_DAILY_GOAL } from '@/modules/account/account.service';
import { createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const updatePreferencesSchema = z
  .object({
    daily_goal: z.number().int().min(MIN_DAILY_GOAL).max(MAX_DAILY_GOAL).optional(),
    focus_areas: z.array(z.string().min(1)).optional(),
    journey_stage: z.string().min(1).optional(),
    timezone: z.string().min(1).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'at least one preference field is required',
  });

// PATCH /api/v1/me/preferences — update daily goal, focus areas, timezone…
export const PATCH = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(updatePreferencesSchema, body);

  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  const preferences = await services.account.updatePreferences(user.userId, {
    dailyGoal: input.daily_goal,
    focusAreas: input.focus_areas,
    journeyStage: input.journey_stage,
    timezone: input.timezone,
  });

  return createSuccessResponse({ preferences });
});
