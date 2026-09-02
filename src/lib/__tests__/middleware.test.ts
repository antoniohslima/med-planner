import { describe, it, expect } from 'vitest';

import { requiresAuthentication } from '../middleware';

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
