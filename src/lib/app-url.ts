/**
 * The public origin of the app, used to build links that leave the request
 * (password-reset emails). It must never come from the request's Host header in
 * production: an attacker who controls that header would get the reset token
 * mailed inside a link to their own domain.
 *
 * Order: APP_URL, then the production domain Vercel sets on every deployment
 * (VERCEL_PROJECT_PRODUCTION_URL). Outside production the request origin is
 * accepted so local development works without configuration.
 */
export class AppUrlNotConfiguredError extends Error {
  constructor() {
    super('APP_URL is not configured');
    this.name = 'AppUrlNotConfiguredError';
  }
}

function toOrigin(value: string): string {
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return new URL(withScheme).origin;
}

export function resolveAppOrigin(requestOrigin: string, env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.APP_URL?.trim();
  if (configured) return toOrigin(configured);

  const vercelProduction = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProduction) return toOrigin(vercelProduction);

  if (env.NODE_ENV !== 'production') return requestOrigin;

  throw new AppUrlNotConfiguredError();
}
