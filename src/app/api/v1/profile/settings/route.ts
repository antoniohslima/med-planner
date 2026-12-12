import { z } from 'zod';

import {
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';
import { SocialValidationError } from '@/modules/social/social.service';

export const runtime = 'nodejs';

const settingsSchema = z.object({
  displayName: z.string().trim().max(60).nullable().optional(),
  school: z.string().trim().max(80).nullable().optional(),
  privacy: z.enum(['public', 'friends', 'private']).optional(),
});

export const GET = withAuth(async (_request, user) => {
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  return createSuccessResponse(await services.social.getSettings(user.userId));
});

export const PUT = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(settingsSchema, body);
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  try {
    return createSuccessResponse(await services.social.updateSettings(user.userId, input));
  } catch (error) {
    if (error instanceof SocialValidationError) {
      return createErrorResponse(400, error.message);
    }
    throw error;
  }
});
