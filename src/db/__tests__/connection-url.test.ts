import { describe, expect, it } from 'vitest';

import { withDefaultSslMode } from '../connection-url';

const NO_ENV = { NODE_ENV: 'production' } as NodeJS.ProcessEnv;

describe('withDefaultSslMode', () => {
  it('adds sslmode=require to a remote URL without TLS parameters', () => {
    expect(withDefaultSslMode('postgres://u:p@db.example.com:5432/postgres', NO_ENV)).toBe(
      'postgres://u:p@db.example.com:5432/postgres?sslmode=require',
    );
  });

  it('appends to an existing query string', () => {
    expect(withDefaultSslMode('postgres://u:p@db.example.com/app?application_name=pulso', NO_ENV)).toBe(
      'postgres://u:p@db.example.com/app?application_name=pulso&sslmode=require',
    );
  });

  it.each([
    'postgres://u:p@db.example.com/app?sslmode=verify-full',
    'postgres://u:p@db.example.com/app?ssl=verify-full',
    'postgres://u:p@db.example.com/app?sslrootcert=system',
    'postgres://u:p@db.example.com/app?sslmode=disable',
  ])('keeps the TLS choice already in %s', (url) => {
    expect(withDefaultSslMode(url, NO_ENV)).toBe(url);
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])('leaves the local host %s in plaintext', (host) => {
    const url = `postgres://postgres:postgres@${host}:54322/postgres`;
    expect(withDefaultSslMode(url, NO_ENV)).toBe(url);
  });

  it('defers to PGSSL, which postgres-js reads itself', () => {
    const url = 'postgres://u:p@db.example.com/app';
    expect(withDefaultSslMode(url, { NODE_ENV: 'production', PGSSL: 'verify-full' } as NodeJS.ProcessEnv)).toBe(url);
  });

  it('requires TLS for a multi-host URL that URL() cannot parse', () => {
    expect(withDefaultSslMode('postgres://u:p@h1.example.com:5432,h2.example.com:5432/app', NO_ENV)).toBe(
      'postgres://u:p@h1.example.com:5432,h2.example.com:5432/app?sslmode=require',
    );
  });

  it('leaves an empty URL alone', () => {
    expect(withDefaultSslMode('', NO_ENV)).toBe('');
  });
});
