import { defineConfig } from 'drizzle-kit';

import { withDefaultSslMode } from './src/db/connection-url';

// Postgres is the target dialect (see Spec/init-prompt.md, PROMPT 5).
// No database driver is installed yet — this config is not executed until Phase 1.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dbCredentials: {
    url: withDefaultSslMode(process.env.DATABASE_URL ?? ''),
  },
  strict: true,
  verbose: true,
});
