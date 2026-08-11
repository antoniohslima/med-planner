import { NextResponse, type NextRequest } from 'next/server';

import { createSupabaseServerClient } from '@/lib/supabase';

const PUBLIC_API_PATHS = ['/api/v1/catalog'];

export function requiresAuthentication(pathname: string): boolean {
  if (!pathname.startsWith('/api/v1/')) {
    return false;
  }

  return !PUBLIC_API_PATHS.some(
    (publicPath) =>
      pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  );
}

export async function handleApiAuthentication(
  request: NextRequest,
): Promise<NextResponse> {
  const response = NextResponse.next({ request });

  const supabase = createSupabaseServerClient({
    getAll: () => request.cookies.getAll(),
    setAll: (cookiesToSet, headers) => {
      cookiesToSet.forEach(({ name, value, options }) => {
        response.cookies.set(name, value, options);
      });
      Object.entries(headers).forEach(([key, value]) => {
        response.headers.set(key, value);
      });
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (requiresAuthentication(request.nextUrl.pathname) && !user) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  return response;
}
