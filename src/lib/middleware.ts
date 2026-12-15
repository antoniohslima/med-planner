import { NextResponse, type NextRequest } from 'next/server';

import { FORBIDDEN_ERROR, isCrossOriginMutation } from '@/lib/request-origin';
import { SESSION_COOKIE } from '@/lib/session-cookie';

const PUBLIC_API_PATHS = [
  '/api/v1/catalog',
  '/api/v1/auth/register',
  '/api/v1/auth/login',
  '/api/v1/auth/forgot-password',
  '/api/v1/auth/reset-password',
];

export function requiresAuthentication(pathname: string): boolean {
  if (!pathname.startsWith('/api/v1/')) {
    return false;
  }

  return !PUBLIC_API_PATHS.some(
    (publicPath) =>
      pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  );
}

export function handleApiAuthentication(request: NextRequest): NextResponse {
  if (request.nextUrl.pathname.startsWith('/api/v1/') && isCrossOriginMutation(request)) {
    return NextResponse.json({ error: FORBIDDEN_ERROR }, { status: 403 });
  }

  const gated = requiresAuthentication(request.nextUrl.pathname);
  const hasToken = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (gated && !hasToken) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  return NextResponse.next({ request });
}

export function handlePublicLanding(request: NextRequest): NextResponse {
  const hasToken = Boolean(request.cookies.get(SESSION_COOKIE)?.value);
  if (request.nextUrl.pathname === '/' && !hasToken) {
    const url = request.nextUrl.clone();
    url.pathname = '/bem-vindo';
    return NextResponse.rewrite(url);
  }

  return NextResponse.next({ request });
}
