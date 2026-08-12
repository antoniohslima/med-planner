import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices, openDay } from '@/modules/container';

// Touches Postgres and runs a transaction — Node.js runtime required.
export const runtime = 'nodejs';

// POST /api/v1/day/open — THE SINGLE GATE. Reconciles missed days and returns
// today's plan + streak.
export const POST = withAuth(async (_request, user) => {
  await getServices().account.ensureUser(user.userId, user.email);
  const result = await openDay(user.userId);
  return createSuccessResponse(result);
});
