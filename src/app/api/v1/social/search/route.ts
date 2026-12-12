import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async (request, user) => {
  const query = new URL(request.url).searchParams.get('q') ?? '';
  const services = getServices();
  await services.account.ensureUser(user.userId, user.email);
  return createSuccessResponse(await services.social.searchStudents(user.userId, query));
});
