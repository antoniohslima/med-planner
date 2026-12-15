import type { NextRequest } from 'next/server';

export const FORBIDDEN_ERROR = 'forbidden';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const TRUSTED_FETCH_SITES = new Set(['same-origin', 'none']);

type OriginCheckedRequest = Pick<NextRequest, 'method' | 'headers' | 'nextUrl'>;

function requestHost(request: OriginCheckedRequest): string {
  const forwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  return (forwarded || request.headers.get('host') || request.nextUrl.host).toLowerCase();
}

export function isCrossOriginMutation(request: OriginCheckedRequest): boolean {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return false;

  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite) return !TRUSTED_FETCH_SITES.has(fetchSite);

  const origin = request.headers.get('origin');
  if (origin === null) return false;

  try {
    return new URL(origin).host.toLowerCase() !== requestHost(request);
  } catch {
    return true;
  }
}
