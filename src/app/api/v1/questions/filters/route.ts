import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async () => {
  const filters = await getServices().questionBank.getFilters();
  return createSuccessResponse(filters);
});
