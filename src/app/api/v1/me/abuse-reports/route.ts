import { z } from 'zod';

import {
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';
import {
  SettingsRateLimitError,
  SettingsValidationError,
} from '@/modules/settings/settings.service';

export const runtime = 'nodejs';

const reportSchema = z.object({
  category: z.enum(['conta_compartilhada', 'rateio', 'conteudo_fora', 'outro']),
  description: z.string().trim().min(10).max(4000),
  evidence_url: z.string().trim().max(2000).nullable().optional(),
});

export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(reportSchema, body);
  try {
    const report = await getServices().settings.reportAbuse(user.userId, {
      category: input.category,
      description: input.description,
      evidenceUrl: input.evidence_url ?? null,
    });
    return createSuccessResponse({ report }, 201);
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return createErrorResponse(422, error.message);
    }
    if (error instanceof SettingsRateLimitError) {
      return createErrorResponse(429, error.message);
    }
    throw error;
  }
});
