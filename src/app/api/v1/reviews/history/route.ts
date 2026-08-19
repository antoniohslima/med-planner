import { and, count, eq, gte } from 'drizzle-orm';

import { getDatabase } from '@/db/client';
import { reviewLog } from '@/db/schema';
import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';

export const runtime = 'nodejs';

export const GET = withAuth(async (_req, user) => {
  const today = new Date();
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() - i);
    days.push(d.toISOString().split('T')[0]);
  }
  const oldest = days[0];

  const rows = await getDatabase()
    .select({ logicalDay: reviewLog.logicalDay, cnt: count() })
    .from(reviewLog)
    .where(and(eq(reviewLog.userId, user.userId), gte(reviewLog.logicalDay, oldest)))
    .groupBy(reviewLog.logicalDay);

  const byDay = new Map(rows.map((r) => [r.logicalDay, Number(r.cnt)]));

  const result = days.map((date) => ({
    date,
    blocksReviewed: byDay.get(date) ?? 0,
  }));

  return createSuccessResponse({ days: result });
});
