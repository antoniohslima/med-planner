export class AppUrlNotConfiguredError extends Error {
  constructor(reason: string) {
    super(reason);
    this.name = 'AppUrlNotConfiguredError';
  }
}

function toOrigin(value: string, variable: string): string {
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    throw new AppUrlNotConfiguredError(`${variable} is not a valid URL`);
  }
}

export function resolveAppOrigin(requestOrigin: string, env: NodeJS.ProcessEnv = process.env): string {
  const configured = env.APP_URL?.trim();
  if (configured) return toOrigin(configured, 'APP_URL');

  const vercelProduction = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelProduction) return toOrigin(vercelProduction, 'VERCEL_PROJECT_PRODUCTION_URL');

  if (env.NODE_ENV !== 'production') return requestOrigin;

  throw new AppUrlNotConfiguredError('APP_URL is not configured');
}
