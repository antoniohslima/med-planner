import { describe, it, expect } from 'vitest';
import { z } from 'zod';

import {
  ApiError,
  createErrorResponse,
  createSuccessResponse,
  validateRequestBody,
} from '../api-helpers';

const schema = z.object({
  subjectId: z.string(),
  correctCount: z.number().int().min(0).max(5),
});

describe('validateRequestBody', () => {
  it('reports at most 10 issues for a body with many invalid elements', () => {
    const list = z.object({ items: z.array(z.string()) });
    try {
      validateRequestBody(list, { items: Array.from({ length: 1000 }, () => 1) });
      expect.unreachable();
    } catch (error) {
      expect((error as ApiError).message.split('; ')).toHaveLength(10);
    }
  });

  it('returns the parsed data for a valid body', () => {
    const body = { subjectId: 'im-cardio-af', correctCount: 3 };
    expect(validateRequestBody(schema, body)).toEqual(body);
  });

  it('throws ApiError with status 400 for an invalid body', () => {
    const body = { subjectId: 'im-cardio-af', correctCount: 9 };
    expect(() => validateRequestBody(schema, body)).toThrow(ApiError);

    try {
      validateRequestBody(schema, body);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(400);
    }
  });

  it('throws ApiError with status 400 for a missing field', () => {
    try {
      validateRequestBody(schema, { correctCount: 3 });
      expect.unreachable();
    } catch (error) {
      expect((error as ApiError).status).toBe(400);
    }
  });
});

describe('createErrorResponse', () => {
  it('serializes the message and status', async () => {
    const response = createErrorResponse(401, 'unauthorized');
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'unauthorized' });
  });
});

describe('createSuccessResponse', () => {
  it('wraps the payload in a data envelope with default status 200', async () => {
    const response = createSuccessResponse({ streak: 4 });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { streak: 4 } });
  });

  it('honors a custom status code', async () => {
    const response = createSuccessResponse({ id: 'abc' }, 201);
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: { id: 'abc' } });
  });
});
