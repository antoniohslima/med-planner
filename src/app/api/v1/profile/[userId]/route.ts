import { createErrorResponse, createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { isUuid } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(
  async (_request, user, context: { params: Promise<{ userId: string }> }) => {
    const { userId } = await context.params;
    if (!isUuid(userId)) return createErrorResponse(404, 'profile_not_found');
    const services = getServices();
    await services.account.ensureUser(user.userId, user.email);
    const profile = await services.achievements.getProfile(user.userId, userId);
    if (!profile) return createErrorResponse(404, 'profile_not_found');
    return createSuccessResponse(profile);
  },
);
