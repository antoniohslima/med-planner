import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

import { withRequestLogging } from '../request-logging';
import { isCrossOriginMutation } from '../request-origin';

function apiRequest(method: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://app.example/api/v1/me/reset-progress', {
    method,
    headers: { host: 'app.example', ...headers },
  });
}

describe('isCrossOriginMutation', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('lets safe method %s through from any origin', (method) => {
    expect(isCrossOriginMutation(apiRequest(method, { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }))).toBe(false);
  });

  it('accepts a same-origin POST', () => {
    expect(isCrossOriginMutation(apiRequest('POST', { origin: 'https://app.example', 'sec-fetch-site': 'same-origin' }))).toBe(false);
  });

  it('accepts a POST without Origin or Sec-Fetch-Site (non-browser client)', () => {
    expect(isCrossOriginMutation(apiRequest('POST'))).toBe(false);
  });

  it.each(['cross-site', 'same-site'])('rejects a POST whose Sec-Fetch-Site is %s', (site) => {
    expect(isCrossOriginMutation(apiRequest('POST', { 'sec-fetch-site': site }))).toBe(true);
  });

  it('rejects a POST from a sibling subdomain Origin', () => {
    expect(isCrossOriginMutation(apiRequest('DELETE', { origin: 'https://user.app.example' }))).toBe(true);
  });

  it('rejects Origin: null', () => {
    expect(isCrossOriginMutation(apiRequest('POST', { origin: 'null' }))).toBe(true);
  });

  it('trusts Sec-Fetch-Site: same-origin even when a proxy rewrote the Host header', () => {
    expect(
      isCrossOriginMutation(
        apiRequest('POST', { host: 'internal:3000', origin: 'https://app.example', 'sec-fetch-site': 'same-origin' }),
      ),
    ).toBe(false);
  });

  it('compares Origin with X-Forwarded-Host when the browser sends no Sec-Fetch-Site', () => {
    expect(
      isCrossOriginMutation(
        apiRequest('POST', { host: 'internal:3000', 'x-forwarded-host': 'app.example', origin: 'https://app.example' }),
      ),
    ).toBe(false);
  });

  it('rejects a cross-origin POST from a browser without Sec-Fetch-Site', () => {
    expect(isCrossOriginMutation(apiRequest('POST', { origin: 'https://evil.example' }))).toBe(true);
  });
});

describe('withRequestLogging', () => {
  it('refuses a cross-site mutation before the handler runs', async () => {
    const handler = vi.fn(async () => Response.json({ data: { ok: true } }));
    const route = withRequestLogging(handler);
    const response = await route(apiRequest('POST', { 'sec-fetch-site': 'cross-site' }), undefined);
    expect(response.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });
});
