import type { NextRequest } from 'next/server';

import { ApiError, createErrorResponse } from '@/lib/api-helpers';
import { readSessionToken } from '@/lib/session-cookie';
import { getServices } from '@/modules/container';

export interface AuthenticatedUser {
  userId: string;
  email: string;
}

export async function getAuthenticatedUser(
  request: NextRequest,
): Promise<AuthenticatedUser> {
  const token = readSessionToken(request);
  if (!token) {
    throw new ApiError(401, 'unauthorized');
  }

  const user = await getServices().auth.authenticate(token);
  if (!user) {
    throw new ApiError(401, 'unauthorized');
  }

  return { userId: user.userId, email: user.email };
}

type AuthenticatedRouteHandler<Context> = (
  request: NextRequest,
  user: AuthenticatedUser,
  context: Context,
) => Promise<Response>;

export function withAuth<Context>(handler: AuthenticatedRouteHandler<Context>) {
  return async (request: NextRequest, context: Context): Promise<Response> => {
    try {
      const user = await getAuthenticatedUser(request);
      return await handler(request, user, context);
    } catch (error) {
      if (error instanceof ApiError) {
        return createErrorResponse(error.status, error.message);
      }

      console.error('Unhandled API error', error);
      return createErrorResponse(500, 'internal_error');
    }
  };
}
