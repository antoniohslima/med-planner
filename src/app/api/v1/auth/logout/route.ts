import { NextResponse, type NextRequest } from 'next/server';

import { clearSessionCookie, readSessionToken } from '@/lib/session-cookie';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export async function POST(request: NextRequest): Promise<Response> {
  const token = readSessionToken(request);
  if (token) {
    await getServices().auth.logout(token);
  }

  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(response);
  return response;
}
