import { z } from 'zod';

import { isValidTimezone } from '@/shared/logical-clock';

export const timezoneSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isValidTimezone, { message: 'invalid timezone' });
