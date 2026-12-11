import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async (_request, user) => {
  const result = await getServices().questionBank.getGuidedDay(user.userId);
  return createSuccessResponse(result);
});

export const POST = withAuth(async (_request, user) => {
  const result = await getServices().questionBank.startGuidedDay(user.userId);
  return createSuccessResponse(result);
});
