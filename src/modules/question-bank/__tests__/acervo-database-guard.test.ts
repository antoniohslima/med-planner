import { describe, expect, it } from 'vitest';

import {
  isKnownProductionDatabase,
  postgresUrlsFromEnvText,
  supabaseProjectRef,
} from '../acervo-database-guard';

const DIRECT = 'postgresql://postgres:secret@db.abcdefghij.supabase.co:5432/postgres';
const POOLER = 'postgresql://postgres.abcdefghij:secret@aws-0-sa-east-1.pooler.supabase.com:6543/postgres';
const OTHER_POOLER = 'postgresql://postgres.klmnopqrst:secret@aws-0-sa-east-1.pooler.supabase.com:6543/postgres';
const LOCAL_SUPABASE = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

describe('acervo production database guard', () => {
  it('reads the Supabase project from direct and pooler URLs', () => {
    expect(supabaseProjectRef(DIRECT)).toBe('abcdefghij');
    expect(supabaseProjectRef(POOLER)).toBe('abcdefghij');
    expect(supabaseProjectRef('postgresql://postgres%2Eabcdefghij:x@aws-0.pooler.supabase.com/postgres')).toBe(
      'abcdefghij',
    );
    expect(supabaseProjectRef(LOCAL_SUPABASE)).toBeNull();
  });

  it('refuses the same Supabase project through another connection string', () => {
    expect(isKnownProductionDatabase(POOLER, [DIRECT])).toBe(true);
    expect(isKnownProductionDatabase(DIRECT, [POOLER])).toBe(true);
  });

  it('allows another Supabase project on the same pooler host', () => {
    expect(isKnownProductionDatabase(OTHER_POOLER, [POOLER])).toBe(false);
  });

  it('refuses an invalid URL', () => {
    expect(isKnownProductionDatabase('not a url', [DIRECT])).toBe(true);
  });

  it('refuses another database on a known remote host', () => {
    expect(
      isKnownProductionDatabase('postgres://user:x@db.example.com:5433/other', ['postgres://user:x@db.example.com/main']),
    ).toBe(true);
  });

  it('compares port and database for local hosts', () => {
    expect(isKnownProductionDatabase('postgres://postgres@localhost:55439/acervo', [LOCAL_SUPABASE])).toBe(false);
    expect(isKnownProductionDatabase('postgres://postgres@localhost:54322/postgres', [LOCAL_SUPABASE])).toBe(true);
  });

  it('reads Postgres URLs from env file text', () => {
    const text = [
      '# comment',
      'DATABASE_URL="postgresql://a:b@db.abcdefghij.supabase.co:5432/postgres"',
      'export DIRECT_URL=postgres://c:d@host.example.com/db',
      'NEXT_PUBLIC_SITE_URL=https://example.com',
    ].join('\n');
    expect(postgresUrlsFromEnvText(text)).toEqual([
      'postgresql://a:b@db.abcdefghij.supabase.co:5432/postgres',
      'postgres://c:d@host.example.com/db',
    ]);
  });
});
