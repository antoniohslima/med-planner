import type { ZodType } from 'zod';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// A crafted body can produce one issue per array element; formatting them all
// into one message costs memory proportional to the body. Report the first few.
const MAX_REPORTED_ISSUES = 10;

export function validateRequestBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);

  if (!result.success) {
    const message = result.error.issues
      .slice(0, MAX_REPORTED_ISSUES)
      .map((issue) => {
        const path = issue.path.join('.');
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join('; ');

    throw new ApiError(400, message);
  }

  return result.data;
}

export function createErrorResponse(status: number, message: string): Response {
  return Response.json({ error: message }, { status });
}

export function createSuccessResponse<T>(data: T, status = 200): Response {
  return Response.json({ data }, { status });
}
