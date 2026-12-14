import { NextRequest } from 'next/server';
import { describe, it, expect } from 'vitest';

import { handleApiAuthentication, isCrossOriginMutation, requiresAuthentication } from '../middleware';

function apiRequest(method: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest('https://app.example/api/v1/me/reset-progress', {
    method,
    headers: { host: 'app.example', ...headers },
  });
}

describe('requiresAuthentication', () => {
  const protectedPaths = [
    '/api/v1/me',
    '/api/v1/me/preferences',
    '/api/v1/onboarding',
    '/api/v1/active-set',
    '/api/v1/active-set/mark',
    '/api/v1/day/open',
    '/api/v1/reviews',
    '/api/v1/progress',
    '/api/v1/auth/logout',
    '/api/v1/auth/me',
  ];

  it.each(protectedPaths)('protects %s', (pathname) => {
    expect(requiresAuthentication(pathname)).toBe(true);
  });

  const publicPaths = ['/api/v1/catalog', '/api/v1/catalog/im-cardio-af', '/api/v1/auth/register', '/api/v1/auth/login'];

  it.each(publicPaths)('leaves %s public', (pathname) => {
    expect(requiresAuthentication(pathname)).toBe(false);
  });

  const nonApiPaths = ['/', '/login', '/api/v2/me', '/api/health'];

  it.each(nonApiPaths)('ignores non-v1-api path %s', (pathname) => {
    expect(requiresAuthentication(pathname)).toBe(false);
  });
});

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
});

describe('handleApiAuthentication', () => {
  it('returns 403 for a cross-site login post even though login is public', () => {
    const request = new NextRequest('https://app.example/api/v1/auth/login', {
      method: 'POST',
      headers: { host: 'app.example', origin: 'https://evil.example' },
    });
    expect(handleApiAuthentication(request).status).toBe(403);
  });
});
