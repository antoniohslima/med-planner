import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const DELETE = withAuth(
  async (_req, user, context: { params: Promise<{ id: string }> }) => {
    const { id } = await context.params;
    await getServices().customSubject.delete(id, user.userId);
    return createSuccessResponse({ ok: true });
  },
);
