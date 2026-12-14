import { NextResponse, type NextRequest } from 'next/server';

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

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF guard for the cookie-authenticated API.
 *
 * SameSite=Lax still sends the session cookie on requests from sibling
 * subdomains (same site, other origin), and every route parses its body with
 * `request.json()` whatever the Content-Type, so a cross-origin form post could
 * change state or sign the victim in to another account (login CSRF). A
 * state-changing request is refused when the browser says it came from another
 * origin: `Sec-Fetch-Site` other than same-origin/none, or an `Origin` whose
 * host differs from the request host. Clients that send neither header (curl,
 * server-to-server) are not browsers and carry no ambient cookie, so they pass.
 */
export function isCrossOriginMutation(request: NextRequest): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;

  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return true;
  }

  const origin = request.headers.get('origin');
  if (origin === null) return false;

  const host = request.headers.get('host') ?? request.nextUrl.host;
  try {
    return new URL(origin).host !== host;
  } catch {
    // `Origin: null` (sandboxed frames, opaque origins) or a malformed value.
    return true;
  }
}

export function handleApiAuthentication(request: NextRequest): NextResponse {
  if (request.nextUrl.pathname.startsWith('/api/v1/') && isCrossOriginMutation(request)) {
    return NextResponse.json({ error: 'forbidden' }, { status: 403 });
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
