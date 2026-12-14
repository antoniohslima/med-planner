import type { Logger as DrizzleLogger } from 'drizzle-orm/logger';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { getLogger } from '@/lib/logger';

import * as schema from './schema';

/**
 * The Drizzle database handle, typed with the full schema.
 *
 * `Executor` is the type every repository accepts: either the pooled database
 * or a transaction handle. Passing an `Executor` lets several modules enlist in
 * a single transaction (e.g. `registerBlock`) while each module keeps touching
 * only its own tables.
 */
export type Database = PostgresJsDatabase<typeof schema>;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Executor = Database | Transaction;

function readDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('Missing required environment variable: DATABASE_URL');
  }
  return url;
}

// Lazily created so that importing this module (during `next build`, type
// generation, or a route that never runs a query) never forces a connection or
// an env lookup. postgres-js only opens a socket on the first query.
let database: Database | undefined;

const MAX_LOGGED_QUERY_LENGTH = 500;

const queryLogger: DrizzleLogger = {
  logQuery(query, params) {
    const logger = getLogger();
    if (!logger.isLevelEnabled('debug')) return;
    logger.debug(
      { query: query.slice(0, MAX_LOGGED_QUERY_LENGTH), paramCount: params.length },
      'db.query',
    );
  },
};

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * TLS for the database connection when DATABASE_URL does not choose one.
 *
 * postgres-js defaults to a plaintext connection, so a URL without `sslmode`
 * (the documented Supabase form) sent every query, password hash and session
 * hash in clear text. An explicit `sslmode` in the URL, or PGSSLMODE, still
 * wins. Local databases stay plaintext so the local stack works unchanged.
 */
export function defaultSslFor(url: string): 'require' | false | undefined {
  if (/[?&]sslmode=/i.test(url) || process.env.PGSSLMODE || process.env.PGSSL) {
    return undefined;
  }
  try {
    const { hostname } = new URL(url);
    return LOCAL_HOSTS.has(hostname) ? false : 'require';
  } catch {
    return 'require';
  }
}

export function getDatabase(): Database {
  if (!database) {
    const url = readDatabaseUrl();
    const ssl = defaultSslFor(url);
    // `prepare: false` keeps the client compatible with transaction-mode
    // poolers (Supabase pooler / PgBouncer), which reject prepared statements.
    const client = postgres(url, { prepare: false, ...(ssl === undefined ? {} : { ssl }) });
    database = drizzle(client, { schema, logger: queryLogger });
  }
  return database;
}
