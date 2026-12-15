const LOCAL_HOSTS = new Set(['', 'localhost', '127.0.0.1', '::1', '[::1]']);
const TLS_PARAM = /[?&](sslmode|ssl|sslrootcert)=/i;

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

export function withDefaultSslMode(url: string, env: NodeJS.ProcessEnv = process.env): string {
  if (!url || TLS_PARAM.test(url) || env.PGSSL) return url;
  const hostname = hostnameOf(url);
  if (hostname !== null && LOCAL_HOSTS.has(hostname)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}sslmode=require`;
}
