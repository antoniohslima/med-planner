import type { Logger as DrizzleLogger } from 'drizzle-orm/logger';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

import { getLogger } from '@/lib/logger';

import { withDefaultSslMode } from './connection-url';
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

export function getDatabase(): Database {
  if (!database) {
    // `prepare: false` keeps the client compatible with transaction-mode
    // poolers (Supabase pooler / PgBouncer), which reject prepared statements.
    const client = postgres(withDefaultSslMode(readDatabaseUrl()), { prepare: false });
    database = drizzle(client, { schema, logger: queryLogger });
  }
  return database;
}
