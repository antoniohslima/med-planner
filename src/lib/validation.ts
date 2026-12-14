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

// Upper bounds for free-form request fields. Catalog subject ids reach ~120
// characters and custom ones are `custom:<uuid>`; the rest are short labels.
// Without them one request could store megabytes that every plan load reads back.
export const MAX_SUBJECT_ID_LENGTH = 200;
export const MAX_FOCUS_AREAS = 50;
export const MAX_FOCUS_AREA_LENGTH = 120;
export const MAX_JOURNEY_STAGE_LENGTH = 64;
