import { z } from 'zod';

import {
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';
import { getServices } from '@/modules/container';
import { SettingsValidationError } from '@/modules/settings/settings.service';

export const runtime = 'nodejs';

const resetSchema = z.object({
  scope: z.enum(['all', 'area']),
  area_id: z.string().min(1).nullable().optional(),
  include_notes: z.boolean().default(false),
  confirm_text: z.string().min(1),
});

export const POST = withAuth(async (request, user) => {
  const body = await request.json().catch(() => null);
  const input = validateRequestBody(resetSchema, body);
  try {
    const counts = await getServices().settings.resetProgress(user.userId, {
      scope: input.scope,
      areaId: input.area_id ?? null,
      includeNotes: input.include_notes,
      confirmText: input.confirm_text,
    });
    return createSuccessResponse({ counts });
  } catch (error) {
    if (error instanceof SettingsValidationError) {
      return createErrorResponse(422, error.message);
    }
    throw error;
  }
});
