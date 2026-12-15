import { z } from 'zod';

import { isValidTimezone } from '@/shared/logical-clock';

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimezone, { message: 'invalid timezone' });

export { isUuid } from '@/shared/uuid';

export const emailSchema = z.string().trim().email().max(320);

export const MAX_SUBJECT_ID_LENGTH = 200;
export const MAX_FOCUS_AREAS = 50;
export const MAX_FOCUS_AREA_LENGTH = 120;
export const MAX_JOURNEY_STAGE_LENGTH = 64;
export const MAX_QUESTION_ID_LENGTH = 300;
export const MAX_EXAM_LABEL_LENGTH = 300;
export const MAX_IDEMPOTENCY_KEY_LENGTH = 128;
export const MAX_LOGIN_PASSWORD_LENGTH = 1024;
export const MAX_CONFIRM_TEXT_LENGTH = 64;

export const institutionSchema = z.object({
  state: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(200),
  sigla: z.string().trim().min(1).max(40),
  board: z.string().trim().max(200).nullable(),
  process: z.string().trim().max(MAX_EXAM_LABEL_LENGTH).nullable(),
});
