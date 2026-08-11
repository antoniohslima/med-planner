import type { NextRequest } from 'next/server';

import { ApiError, createErrorResponse } from '@/lib/api-helpers';
import { createSupabaseServerClient } from '@/lib/supabase';

export interface AuthenticatedUser {
  userId: string;
  email: string;
}

export async function getAuthenticatedUser(
  request: NextRequest,
): Promise<AuthenticatedUser> {
  const supabase = createSupabaseServerClient({
    getAll: () => request.cookies.getAll(),
  });

  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user || !data.user.email) {
    throw new ApiError(401, 'unauthorized');
  }

  return { userId: data.user.id, email: data.user.email };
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

      return createErrorResponse(500, 'internal_error');
    }
  };
}
