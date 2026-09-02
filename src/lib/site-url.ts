/**
 * Resolves the app's public base URL for building auth redirect targets
 * (e.g. the `emailRedirectTo` passed to `supabase.auth.signUp`).
 *
 * Priority:
 *   1. NEXT_PUBLIC_SITE_URL  — set this per environment (canonical prod URL).
 *   2. NEXT_PUBLIC_VERCEL_URL — auto-set by Vercel for preview deploys.
 *   3. http://localhost:3000 — local dev fallback.
 *
 * Always returns an absolute origin without a trailing slash.
 */
export function getSiteUrl(): string {
  let url =
    process.env.NEXT_PUBLIC_SITE_URL ??
    process.env.NEXT_PUBLIC_VERCEL_URL ??
    'http://localhost:3000';

  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }

  return url.replace(/\/+$/, '');
}
