import { z } from 'zod';

import { createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export const GET = withAuth(async (_req, user) => {
  const subjects = await getServices().customSubject.list(user.userId);
  return createSuccessResponse({ subjects });
});

export const POST = withAuth(async (req, user) => {
  const body = validateRequestBody(
    z.object({ name: z.string().min(1).max(200) }),
    await req.json(),
  );
  const subject = await getServices().customSubject.create(user.userId, body.name);
  return createSuccessResponse({ subject }, 201);
});
