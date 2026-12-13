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

const actionSchema = z.object({
  action: z.enum(['request', 'accept', 'decline', 'cancel', 'remove']),
  userId: z.string().trim().min(1),
});

export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(actionSchema, body);
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  try {
    const social = services.social;
    const view =
      input.action === 'request'
        ? await social.requestFriend(user.userId, input.userId)
        : input.action === 'accept'
          ? await social.respondToRequest(user.userId, input.userId, true)
          : input.action === 'decline'
            ? await social.respondToRequest(user.userId, input.userId, false)
            : input.action === 'cancel'
              ? await social.cancelRequest(user.userId, input.userId)
              : await social.removeFriend(user.userId, input.userId);
    return createSuccessResponse(view);
  } catch (error) {
    if (error instanceof SocialValidationError) {
      return createErrorResponse(400, error.message);
    }
    throw error;
  }
});
