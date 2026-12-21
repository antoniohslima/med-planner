import { z } from 'zod';

import { createSuccessResponse, validateRequestBody } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { MAX_EXAM_LABEL_LENGTH } from '@/lib/validation';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const filtersQuerySchema = z.object({
  process: z.string().min(1).max(MAX_EXAM_LABEL_LENGTH).nullable().optional(),
  institution: z.string().min(1).max(MAX_EXAM_LABEL_LENGTH).nullable().optional(),
  year: z.coerce.number().int().nullable().optional(),
  include_annulled: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  include_outdated: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  include_problematic: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  exclude_preliminary: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
});

export const GET = withAuth(async (request, user) => {
  const query = Object.fromEntries(new URL(request.url).searchParams.entries());
  const input = validateRequestBody(filtersQuerySchema, query);
  const filters = await getServices().questionBank.getFilters(user.userId, {
    process: input.process ?? input.institution ?? null,
    year: input.year ?? null,
    includeAnnulled: input.include_annulled ?? false,
    includeOutdated: input.include_outdated ?? false,
    includeProblematic: input.include_problematic ?? false,
    excludePreliminary: input.exclude_preliminary ?? false,
  });
  return createSuccessResponse(filters);
});
