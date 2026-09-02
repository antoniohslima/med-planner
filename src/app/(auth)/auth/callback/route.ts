import { cookies } from 'next/headers';
import { NextResponse, type NextRequest } from 'next/server';
import type { EmailOtpType } from '@supabase/supabase-js';

import { getSiteUrl } from '@/lib/site-url';
import { createSupabaseServerClient } from '@/lib/supabase';

/**
 * Auth redirect target for email confirmation, magic links and OAuth.
 *
 * Supabase sends the user here (via `emailRedirectTo` / the project's
 * "Redirect URLs" allowlist) with either:
 *   - `?code=...`                     — PKCE flow, exchanged for a session, or
 *   - `?token_hash=...&type=signup`   — OTP verification link.
 *
 * On success we set the session cookies and bounce to `next` (default `/`).
 * On failure we send the user back to /login with an error flag.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;

  // Only allow same-origin relative paths as the post-auth destination.
  const nextParam = searchParams.get('next') ?? '/';
  const next = nextParam.startsWith('/') && !nextParam.startsWith('//')
    ? nextParam
    : '/';

  const base = getSiteUrl();
  const cookieStore = await cookies();

  const supabase = createSupabaseServerClient({
    getAll: () => cookieStore.getAll(),
    setAll: (cookiesToSet) => {
      cookiesToSet.forEach(({ name, value, options }) => {
        cookieStore.set(name, value, options);
      });
    },
  });

  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
      return NextResponse.redirect(`${base}${next}`);
    }

    if (tokenHash && type) {
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (error) throw error;
      return NextResponse.redirect(`${base}${next}`);
    }
  } catch {
    return NextResponse.redirect(`${base}/login?error=auth_callback`);
  }

  return NextResponse.redirect(`${base}/login?error=auth_callback`);
}
