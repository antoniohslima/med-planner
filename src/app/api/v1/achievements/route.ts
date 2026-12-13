import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async (_request, user) => {
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  const gallery = await services.achievements.getGallery(user.userId);
  return createSuccessResponse(gallery);
});
