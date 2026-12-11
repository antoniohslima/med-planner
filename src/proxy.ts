import type { NextRequest } from 'next/server';

import { handleApiAuthentication, handlePublicLanding } from '@/lib/middleware';

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === '/') {
    return handlePublicLanding(request);
  }
  return handleApiAuthentication(request);
}

export const config = {
  matcher: ['/', '/api/v1/:path*'],
};
