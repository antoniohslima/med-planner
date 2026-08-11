import type { NextRequest } from 'next/server';

import { handleApiAuthentication } from '@/lib/middleware';

export async function proxy(request: NextRequest) {
  return handleApiAuthentication(request);
}

export const config = {
  matcher: ['/api/v1/:path*'],
};
