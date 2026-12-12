import { z } from 'zod';

import {
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { AchievementsValidationError } from '@/modules/achievements/achievements.service';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const highlightsSchema = z.object({
  achievementIds: z.array(z.string().trim().min(1)).max(8),
});

export const PUT = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(highlightsSchema, body);
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  try {
    const gallery = await services.achievements.setHighlights(
      user.userId,
      input.achievementIds,
    );
    return createSuccessResponse(gallery);
  } catch (error) {
    if (error instanceof AchievementsValidationError) {
      return createErrorResponse(400, error.message);
    }
    throw error;
  }
});
