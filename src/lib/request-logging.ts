import { randomUUID } from 'node:crypto';

import type { NextRequest } from 'next/server';

import { createErrorResponse } from '@/lib/api-helpers';
import { getLogger, runWithRequestContext } from '@/lib/logger';
import { FORBIDDEN_ERROR, isCrossOriginMutation } from '@/lib/request-origin';

export const REQUEST_ID_HEADER = 'x-request-id';

const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]{8,128}$/;

type RouteHandler<Context> = (request: NextRequest, context: Context) => Promise<Response>;

export function resolveRequestId(request: Pick<NextRequest, 'headers'>): string {
  const candidates = [request.headers.get(REQUEST_ID_HEADER), request.headers.get('x-vercel-id')];
  for (const candidate of candidates) {
    if (candidate && SAFE_REQUEST_ID.test(candidate)) return candidate;
  }
  return randomUUID();
}

function levelForStatus(status: number): 'info' | 'warn' | 'error' {
  if (status >= 500) return 'error';
  if (status >= 400 && status !== 401 && status !== 404) return 'warn';
  return 'info';
}

function withRequestIdHeader(response: Response, requestId: string): Response {
  try {
    response.headers.set(REQUEST_ID_HEADER, requestId);
    return response;
  } catch {
    const headers = new Headers(response.headers);
    headers.set(REQUEST_ID_HEADER, requestId);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

export function withRequestLogging<Context>(handler: RouteHandler<Context>): RouteHandler<Context> {
  return async (request, context) => {
    const requestId = resolveRequestId(request);
    const route = request.nextUrl.pathname;
    const method = request.method;

    return runWithRequestContext({ requestId, method, route }, async () => {
      const startedAt = performance.now();
      getLogger().debug('api.request.received');

      let response: Response;
      try {
        response = isCrossOriginMutation(request)
          ? createErrorResponse(403, FORBIDDEN_ERROR)
          : await handler(request, context);
      } catch (error) {
        getLogger().error({ err: error }, 'api.request.unhandled_error');
        response = createErrorResponse(500, 'internal_error');
      }

      const durationMs = Math.round(performance.now() - startedAt);
      getLogger()[levelForStatus(response.status)](
        { status: response.status, durationMs },
        'api.request.completed',
      );
      return withRequestIdHeader(response, requestId);
    });
  };
}
