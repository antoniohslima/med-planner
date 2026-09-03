# Replace Supabase Auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Supabase Auth with self-contained email/password auth backed by an opaque-token session table in the app's own Postgres, and remove the email-confirmation step.

**Architecture:** A new `src/modules/auth/` module (password hashing via Node's built-in `scrypt`; a repository over the `user` + new `session` tables; a service that mints/validates opaque session tokens). HTTP glue in `src/lib/session-cookie.ts` sets an httpOnly cookie holding a random token whose `sha256` is stored server-side. `src/lib/auth.ts` (`withAuth`) and `src/lib/middleware.ts` are rewritten to read that cookie instead of a Supabase client; the ~15 existing `/api/v1/*` handlers are untouched because `withAuth`'s signature is unchanged. Four new routes under `src/app/api/v1/auth/`. The login page and app layout swap Supabase SDK calls for `fetch`.

**Tech Stack:** Next.js 16 (App Router, `runtime = 'nodejs'` routes), React 19, Drizzle ORM + `postgres` (postgres-js), Zod, Vitest + `@fast-check/vitest`, Node 22 `node:crypto` (`scrypt`, `randomBytes`, `createHash`, `timingSafeEqual`).

**Spec:** `docs/superpowers/specs/2026-09-02-replace-supabase-auth-design.md`

## Global Constraints

- **No new runtime dependencies.** Password hashing uses `node:crypto` `scrypt` only.
- **Node 22+** (project requirement; `scrypt`/`base64url` assumed available).
- **TypeScript strict.** No `any` in committed code except narrowly-scoped `as` casts in test fakes (`satisfies` preferred).
- **Module boundary rule:** a module depends only on interfaces declared in its own files; wiring lives in `src/modules/container.ts`. Repositories accept an `Executor` (`src/db/client.ts`).
- **Route conventions:** `export const runtime = 'nodejs'`; validate bodies with `validateRequestBody` (Zod) from `src/lib/api-helpers.ts`; success envelope is `{ data: ... }` via `createSuccessResponse`, error envelope is `{ error: <code> }`.
- **Cookie:** name `pulso_session`, `httpOnly`, `sameSite: 'lax'`, `path: '/'`, `secure` only when `NODE_ENV === 'production'`, `maxAge` = 30 days (`2592000` s).
- **Session token:** 32 random bytes, base64url; only `sha256(token)` (hex) is persisted.
- **No user enumeration:** login returns a single generic `invalid_credentials` for both unknown email and wrong password.
- **Commit** after every task's tests pass. Run `npm test` and `npm run typecheck` before each commit.

---

### Task 1: Migration `0004` + schema — `password_hash`, unique email, `session` table

**Files:**
- Modify: `src/db/schema.ts` (add `passwordHash` + `.unique()` on `user.email`; add `session` table; import `index`)
- Create: `src/db/migrations/0004_<generated-name>.sql` (via `drizzle-kit generate`, then hand-edit)
- Modify: `src/db/migrations/meta/_journal.json` + new `meta/0004_snapshot.json` (produced by `drizzle-kit generate` — do not hand-write)

**Interfaces:**
- Consumes: nothing (first task).
- Produces: Drizzle table objects `user` (now with `passwordHash: string` column) and `session` with columns `id: string`, `tokenHash: string`, `userId: string`, `expiresAt: Date`, `createdAt: Date`, `lastUsedAt: Date | null`.

- [ ] **Step 1: Edit `src/db/schema.ts` — `user` table**

Add `index` to the `drizzle-orm/pg-core` import list. Change the `user` table to:

```ts
export const user = pgTable('user', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  timezone: text('timezone').notNull().default('America/Sao_Paulo'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
```

- [ ] **Step 2: Edit `src/db/schema.ts` — add `session` table**

Add directly after the `user` table:

```ts
export const session = pgTable(
  'session',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tokenHash: text('token_hash').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    lastUsedAt: timestamp('last_used_at'),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
);
```

- [ ] **Step 3: Generate the migration**

Run: `npm run db:generate`
Expected: a new `src/db/migrations/0004_*.sql` plus `meta/0004_snapshot.json` and an updated `_journal.json`. The SQL should contain `ALTER TABLE "user" ADD COLUMN "password_hash" text NOT NULL;`, an `ADD CONSTRAINT ... UNIQUE ("email")` (or `CREATE UNIQUE INDEX`), `CREATE TABLE "session" (...)`, the FK, and `CREATE INDEX "session_user_id_idx"`.

- [ ] **Step 4: Hand-edit the generated `0004_*.sql` — prepend the truncate**

The `password_hash NOT NULL` add fails if `user` has rows, and stale rows carry Supabase-issued ids. Insert this as the **first** statement of the file (before the `ALTER TABLE`), keeping Drizzle's `--> statement-breakpoint` markers between statements:

```sql
TRUNCATE TABLE
  "custom_subject", "streak_state", "day_ledger", "plan_item", "day_plan",
  "subject_progress", "review_log", "active_set", "preferences", "session", "user"
  RESTART IDENTITY CASCADE;
--> statement-breakpoint
```

(`"session"` is listed even though `CREATE TABLE "session"` runs later in the same file — Postgres parses the whole script first only for some statements; to be safe, instead place the `TRUNCATE` line **without** `"session"` since that table does not yet exist at this point. Final list: `"custom_subject", "streak_state", "day_ledger", "plan_item", "day_plan", "subject_progress", "review_log", "active_set", "preferences", "user"`.)

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: PASS (schema compiles; `session` referenced nowhere yet is fine).

- [ ] **Step 6: Verify migration SQL by eye**

Open `src/db/migrations/0004_*.sql`. Confirm order: `TRUNCATE ... CASCADE` → `ALTER TABLE "user" ADD COLUMN "password_hash"` → email uniqueness → `CREATE TABLE "session"` → FK → `CREATE INDEX`. No `DROP TABLE`, no data-destroying statement beyond the intended `TRUNCATE`.

- [ ] **Step 7: Commit**

```bash
git add src/db/schema.ts src/db/migrations
git commit -m "feat(auth): schema + migration 0004 for password_hash and session table"
```

---

### Task 2: `password.ts` — scrypt hash/verify with property tests

**Files:**
- Create: `src/modules/auth/password.ts`
- Test: `src/modules/auth/__tests__/password.prop.ts` (matches vitest glob `*.prop.ts`)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `hashPassword(plain: string): Promise<string>` → format `scrypt$<saltBase64>$<hashBase64>` (hash is 64 bytes).
  - `verifyPassword(plain: string, stored: string): Promise<boolean>` → constant-time; `false` for any malformed `stored`.

- [ ] **Step 1: Write the failing test**

`src/modules/auth/__tests__/password.prop.ts`:

```ts
import { expect } from 'vitest';
import { test, fc } from '@fast-check/vitest';

import { hashPassword, verifyPassword } from '../password';

const password = fc.string({ minLength: 1, maxLength: 64 });

test.prop([password], { numRuns: 25 })('verifies a matching password', async (pw) => {
  const stored = await hashPassword(pw);
  expect(stored.startsWith('scrypt$')).toBe(true);
  expect(await verifyPassword(pw, stored)).toBe(true);
});

test.prop([password, password], { numRuns: 25 })(
  'rejects a non-matching password',
  async (a, b) => {
    fc.pre(a !== b);
    expect(await verifyPassword(b, await hashPassword(a))).toBe(false);
  },
);

test.prop([password], { numRuns: 10 })('produces a fresh salt each call', async (pw) => {
  expect(await hashPassword(pw)).not.toBe(await hashPassword(pw));
});

test('returns false for malformed stored values', async () => {
  for (const bad of ['', 'nope', 'scrypt$only-two', 'bcrypt$aaa$bbb', 'scrypt$@@@$@@@']) {
    expect(await verifyPassword('whatever', bad)).toBe(false);
  }
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/modules/auth/__tests__/password.prop.ts`
Expected: FAIL — cannot resolve `../password`.

- [ ] **Step 3: Write minimal implementation**

`src/modules/auth/password.ts`:

```ts
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const KEY_LENGTH = 64;

/** Hash a plaintext password. Format: `scrypt$<saltBase64>$<hashBase64>`. */
export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptAsync(plain, salt, KEY_LENGTH);
  return `scrypt$${salt.toString('base64')}$${derived.toString('base64')}`;
}

/** Constant-time verify. Returns false for any malformed `stored` value. */
export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;

  let salt: Buffer;
  let expected: Buffer;
  try {
    salt = Buffer.from(parts[1], 'base64');
    expected = Buffer.from(parts[2], 'base64');
  } catch {
    return false;
  }
  if (salt.length === 0 || expected.length !== KEY_LENGTH) return false;

  const derived = await scryptAsync(plain, salt, KEY_LENGTH);
  return timingSafeEqual(derived, expected);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run src/modules/auth/__tests__/password.prop.ts`
Expected: PASS (all four blocks).

- [ ] **Step 5: Typecheck + full test run**

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/modules/auth/password.ts src/modules/auth/__tests__/password.prop.ts
git commit -m "feat(auth): scrypt password hashing"
```

---

### Task 3: `auth` module — repository, service, container wiring, service tests

**Files:**
- Create: `src/modules/auth/auth.repository.ts`
- Create: `src/modules/auth/auth.service.ts`
- Create: `src/modules/auth/__tests__/auth.service.test.ts`
- Modify: `src/modules/container.ts` (add `auth` to `Services` + `buildServices`)

**Interfaces:**
- Consumes: `hashPassword`, `verifyPassword` from `./password` (Task 2); `Executor` from `@/db/client`; `user`, `session` tables from `@/db/schema` (Task 1).
- Produces:
  - `AuthRepository` with: `findUserByEmail(email: string): Promise<{ id: string; email: string; passwordHash: string } | null>`; `createUser(email: string, passwordHash: string): Promise<{ id: string; email: string }>` (may throw a postgres unique-violation error, `code === '23505'`); `createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>`; `findSession(tokenHash: string): Promise<{ userId: string; email: string; expiresAt: Date } | null>`; `deleteSession(tokenHash: string): Promise<void>`.
  - `createAuthRepository(exec: Executor): AuthRepository`.
  - `class EmailTakenError extends Error` (`message = 'email_taken'`).
  - `AuthResult = { user: { id: string; email: string }; token: string }`.
  - `AuthService` with: `register(input: { email: string; password: string }): Promise<AuthResult>` (throws `EmailTakenError`); `login(input: { email: string; password: string }): Promise<AuthResult | null>`; `authenticate(token: string): Promise<{ userId: string; email: string } | null>`; `logout(token: string): Promise<void>`.
  - `createAuthService(repository: AuthRepository, now?: () => Date): AuthService`.
  - `Services.auth: AuthService` in the container.

- [ ] **Step 1: Write the failing test**

`src/modules/auth/__tests__/auth.service.test.ts`:

```ts
import { randomUUID } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import type { AuthRepository } from '../auth.repository';
import { EmailTakenError, createAuthService } from '../auth.service';

function makeFakeRepo() {
  const users = new Map<string, { id: string; email: string; passwordHash: string }>();
  const sessions = new Map<string, { userId: string; expiresAt: Date }>();

  const repo: AuthRepository = {
    async findUserByEmail(email) {
      return users.get(email) ?? null;
    },
    async createUser(email, passwordHash) {
      if (users.has(email)) {
        const err = new Error('duplicate') as Error & { code?: string };
        err.code = '23505';
        throw err;
      }
      const row = { id: randomUUID(), email, passwordHash };
      users.set(email, row);
      return { id: row.id, email: row.email };
    },
    async createSession(userId, tokenHash, expiresAt) {
      sessions.set(tokenHash, { userId, expiresAt });
    },
    async findSession(tokenHash) {
      const s = sessions.get(tokenHash);
      if (!s) return null;
      const u = [...users.values()].find((x) => x.id === s.userId);
      return u ? { userId: s.userId, email: u.email, expiresAt: s.expiresAt } : null;
    },
    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },
  };
  return { repo, users, sessions };
}

describe('AuthService', () => {
  const creds = { email: 'Aluno@Example.com', password: 'sup3rsecret' };

  it('registers a user and issues a session that authenticates', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);

    const { user, token } = await service.register(creds);
    expect(user.email).toBe('aluno@example.com'); // normalized
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);

    expect(await service.authenticate(token)).toEqual({ userId: user.id, email: 'aluno@example.com' });
  });

  it('rejects a duplicate email', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    await service.register(creds);
    await expect(service.register(creds)).rejects.toBeInstanceOf(EmailTakenError);
  });

  it('logs in with correct credentials and rejects wrong ones', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    await service.register(creds);

    expect(await service.login({ email: 'aluno@example.com', password: 'wrong' })).toBeNull();
    expect(await service.login({ email: 'nobody@example.com', password: 'sup3rsecret' })).toBeNull();

    const ok = await service.login({ email: 'ALUNO@example.com', password: 'sup3rsecret' });
    expect(ok).not.toBeNull();
    expect(await service.authenticate(ok!.token)).not.toBeNull();
  });

  it('stops authenticating after logout', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    const { token } = await service.register(creds);
    await service.logout(token);
    expect(await service.authenticate(token)).toBeNull();
  });

  it('stops authenticating once the session has expired', async () => {
    const { repo } = makeFakeRepo();
    let now = new Date('2026-01-01T00:00:00Z');
    const service = createAuthService(repo, () => now);
    const { token } = await service.register(creds);

    expect(await service.authenticate(token)).not.toBeNull();
    now = new Date('2026-03-01T00:00:00Z'); // > 30 days later
    expect(await service.authenticate(token)).toBeNull();
  });

  it('returns null for a garbage token', async () => {
    const { repo } = makeFakeRepo();
    const service = createAuthService(repo);
    expect(await service.authenticate('not-a-real-token')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/modules/auth/__tests__/auth.service.test.ts`
Expected: FAIL — cannot resolve `../auth.repository` / `../auth.service`.

- [ ] **Step 3: Write `src/modules/auth/auth.repository.ts`**

```ts
import { eq } from 'drizzle-orm';

import type { Executor } from '@/db/client';
import { session, user } from '@/db/schema';

export interface AuthUserRow {
  id: string;
  email: string;
  passwordHash: string;
}

export interface AuthSessionRow {
  userId: string;
  email: string;
  expiresAt: Date;
}

export interface AuthRepository {
  findUserByEmail(email: string): Promise<AuthUserRow | null>;
  createUser(email: string, passwordHash: string): Promise<{ id: string; email: string }>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSession(tokenHash: string): Promise<AuthSessionRow | null>;
  deleteSession(tokenHash: string): Promise<void>;
}

export function createAuthRepository(exec: Executor): AuthRepository {
  return {
    async findUserByEmail(email) {
      const rows = await exec
        .select({ id: user.id, email: user.email, passwordHash: user.passwordHash })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);
      return rows[0] ?? null;
    },

    async createUser(email, passwordHash) {
      const rows = await exec
        .insert(user)
        .values({ email, passwordHash })
        .returning({ id: user.id, email: user.email });
      return rows[0];
    },

    async createSession(userId, tokenHash, expiresAt) {
      await exec.insert(session).values({ userId, tokenHash, expiresAt });
    },

    async findSession(tokenHash) {
      const rows = await exec
        .select({
          userId: session.userId,
          email: user.email,
          expiresAt: session.expiresAt,
        })
        .from(session)
        .innerJoin(user, eq(session.userId, user.id))
        .where(eq(session.tokenHash, tokenHash))
        .limit(1);
      return rows[0] ?? null;
    },

    async deleteSession(tokenHash) {
      await exec.delete(session).where(eq(session.tokenHash, tokenHash));
    },
  };
}
```

- [ ] **Step 4: Write `src/modules/auth/auth.service.ts`**

```ts
import { createHash, randomBytes } from 'node:crypto';

import type { AuthRepository } from './auth.repository';
import { hashPassword, verifyPassword } from './password';

/** Thrown by `register` when the email already has an account. */
export class EmailTakenError extends Error {
  constructor() {
    super('email_taken');
    this.name = 'EmailTakenError';
  }
}

export interface AuthResult {
  user: { id: string; email: string };
  token: string;
}

export interface AuthService {
  register(input: { email: string; password: string }): Promise<AuthResult>;
  login(input: { email: string; password: string }): Promise<AuthResult | null>;
  authenticate(token: string): Promise<{ userId: string; email: string } | null>;
  logout(token: string): Promise<void>;
}

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === '23505';
}

export function createAuthService(
  repository: AuthRepository,
  now: () => Date = () => new Date(),
): AuthService {
  async function mintSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now().getTime() + SESSION_TTL_MS);
    await repository.createSession(userId, hashToken(token), expiresAt);
    return token;
  }

  return {
    async register({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      if (await repository.findUserByEmail(normalizedEmail)) {
        throw new EmailTakenError();
      }
      const passwordHash = await hashPassword(password);
      let created: { id: string; email: string };
      try {
        created = await repository.createUser(normalizedEmail, passwordHash);
      } catch (error) {
        if (isUniqueViolation(error)) throw new EmailTakenError();
        throw error;
      }
      const token = await mintSession(created.id);
      return { user: created, token };
    },

    async login({ email, password }) {
      const normalizedEmail = email.trim().toLowerCase();
      const found = await repository.findUserByEmail(normalizedEmail);
      if (!found) return null;
      if (!(await verifyPassword(password, found.passwordHash))) return null;
      const token = await mintSession(found.id);
      return { user: { id: found.id, email: found.email }, token };
    },

    async authenticate(token) {
      const tokenHash = hashToken(token);
      const found = await repository.findSession(tokenHash);
      if (!found) return null;
      if (found.expiresAt.getTime() <= now().getTime()) {
        await repository.deleteSession(tokenHash);
        return null;
      }
      return { userId: found.userId, email: found.email };
    },

    async logout(token) {
      await repository.deleteSession(hashToken(token));
    },
  };
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run src/modules/auth/__tests__/auth.service.test.ts`
Expected: PASS (all six `it` blocks).

- [ ] **Step 6: Wire into `src/modules/container.ts`**

Add the import near the other module imports (keep alphabetical grouping loose, matching the file):

```ts
import { createAuthRepository } from './auth/auth.repository';
import { createAuthService, type AuthService } from './auth/auth.service';
```

Add to the `Services` interface:

```ts
  auth: AuthService;
```

In `buildServices`, after `const account = ...`:

```ts
  const auth = createAuthService(createAuthRepository(exec));
```

Add `auth` to the returned object literal of `buildServices`.

- [ ] **Step 7: Typecheck + full test run**

Run: `npm run typecheck && npm test`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/modules/auth src/modules/container.ts
git commit -m "feat(auth): auth repository + service with opaque session tokens"
```

---

### Task 4: HTTP glue — `session-cookie.ts`, rewrite `auth.ts` + `middleware.ts`

**Files:**
- Create: `src/lib/session-cookie.ts`
- Modify: `src/lib/auth.ts` (rewrite `getAuthenticatedUser`; `withAuth` unchanged)
- Modify: `src/lib/middleware.ts` (drop Supabase; cookie-presence gate; new public paths)
- Test: `src/lib/__tests__/middleware.test.ts` (extend existing cases)

**Interfaces:**
- Consumes: `getServices().auth.authenticate` (Task 3); `ApiError`, `createErrorResponse` from `@/lib/api-helpers`.
- Produces:
  - `SESSION_COOKIE = 'pulso_session'` (const string), `readSessionToken(request: NextRequest): string | null`, `setSessionCookie(response: NextResponse, token: string): void`, `clearSessionCookie(response: NextResponse): void` — all from `src/lib/session-cookie.ts`.
  - `getAuthenticatedUser(request: NextRequest): Promise<{ userId: string; email: string }>` — unchanged signature; now cookie-based.
  - `requiresAuthentication(pathname: string): boolean` — unchanged signature; `/api/v1/auth/register` and `/api/v1/auth/login` now public.
  - `handleApiAuthentication(request: NextRequest): NextResponse` — now synchronous.

- [ ] **Step 1: Write `src/lib/session-cookie.ts`**

```ts
import type { NextRequest, NextResponse } from 'next/server';

export const SESSION_COOKIE = 'pulso_session';

const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function baseCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
  };
}

export function readSessionToken(request: NextRequest): string | null {
  return request.cookies.get(SESSION_COOKIE)?.value ?? null;
}

export function setSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE, token, {
    ...baseCookieOptions(),
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, '', { ...baseCookieOptions(), maxAge: 0 });
}
```

- [ ] **Step 2: Rewrite `src/lib/auth.ts`**

Replace the whole file with:

```ts
import type { NextRequest } from 'next/server';

import { ApiError, createErrorResponse } from '@/lib/api-helpers';
import { readSessionToken } from '@/lib/session-cookie';
import { getServices } from '@/modules/container';

export interface AuthenticatedUser {
  userId: string;
  email: string;
}

export async function getAuthenticatedUser(
  request: NextRequest,
): Promise<AuthenticatedUser> {
  const token = readSessionToken(request);
  if (!token) {
    throw new ApiError(401, 'unauthorized');
  }

  const user = await getServices().auth.authenticate(token);
  if (!user) {
    throw new ApiError(401, 'unauthorized');
  }

  return { userId: user.userId, email: user.email };
}

type AuthenticatedRouteHandler<Context> = (
  request: NextRequest,
  user: AuthenticatedUser,
  context: Context,
) => Promise<Response>;

export function withAuth<Context>(handler: AuthenticatedRouteHandler<Context>) {
  return async (request: NextRequest, context: Context): Promise<Response> => {
    try {
      const user = await getAuthenticatedUser(request);
      return await handler(request, user, context);
    } catch (error) {
      if (error instanceof ApiError) {
        return createErrorResponse(error.status, error.message);
      }

      return createErrorResponse(500, 'internal_error');
    }
  };
}
```

- [ ] **Step 3: Rewrite `src/lib/middleware.ts`**

Replace the whole file with:

```ts
import { NextResponse, type NextRequest } from 'next/server';

import { SESSION_COOKIE } from '@/lib/session-cookie';

const PUBLIC_API_PATHS = [
  '/api/v1/catalog',
  '/api/v1/auth/register',
  '/api/v1/auth/login',
];

export function requiresAuthentication(pathname: string): boolean {
  if (!pathname.startsWith('/api/v1/')) {
    return false;
  }

  return !PUBLIC_API_PATHS.some(
    (publicPath) =>
      pathname === publicPath || pathname.startsWith(`${publicPath}/`),
  );
}

export function handleApiAuthentication(request: NextRequest): NextResponse {
  const gated = requiresAuthentication(request.nextUrl.pathname);
  const hasToken = Boolean(request.cookies.get(SESSION_COOKIE)?.value);

  if (gated && !hasToken) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  return NextResponse.next({ request });
}
```

- [ ] **Step 4: Update `src/lib/__tests__/middleware.test.ts`**

Add `'/api/v1/auth/logout'` and `'/api/v1/auth/me'` to the `protectedPaths` array, and add `'/api/v1/auth/register'`, `'/api/v1/auth/login'` to the `publicPaths` array. Leave everything else as-is.

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/lib/__tests__/middleware.test.ts`
Expected: PASS (all `requiresAuthentication` cases, including the four new ones).

- [ ] **Step 6: Typecheck + full test run**

Run: `npm run typecheck && npm test`
Expected: PASS. (No route imports Supabase yet through `auth.ts`; the callback route still does — that is deleted in Task 8, and it still compiles until then.)

- [ ] **Step 7: Commit**

```bash
git add src/lib/session-cookie.ts src/lib/auth.ts src/lib/middleware.ts src/lib/__tests__/middleware.test.ts
git commit -m "feat(auth): cookie-based withAuth and middleware gate"
```

---

### Task 5: Auth routes — `register`, `login`, `logout`, `me`

**Files:**
- Create: `src/app/api/v1/auth/register/route.ts`
- Create: `src/app/api/v1/auth/login/route.ts`
- Create: `src/app/api/v1/auth/logout/route.ts`
- Create: `src/app/api/v1/auth/me/route.ts`

**Interfaces:**
- Consumes: `getServices().auth` (Task 3); `setSessionCookie`, `clearSessionCookie`, `readSessionToken` (Task 4); `withAuth` (Task 4); `validateRequestBody`, `ApiError`, `createSuccessResponse` from `@/lib/api-helpers`; `EmailTakenError` from `@/modules/auth/auth.service`.
- Produces: HTTP endpoints. Success bodies: `register` → `201 { data: { user: { id, email } } }` + `Set-Cookie`; `login` → `200 { data: { user: { id, email } } }` + `Set-Cookie`; `logout` → `204` + cleared cookie; `me` → `200 { data: { userId, email } }` or `401 { error: 'unauthorized' }`. Error bodies: `{ error: 'email_taken' }` (409), `{ error: 'invalid_credentials' }` (401), `{ error: 'validation' }` (422).

- [ ] **Step 1: Write `src/app/api/v1/auth/register/route.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { setSessionCookie } from '@/lib/session-cookie';
import { EmailTakenError } from '@/modules/auth/auth.service';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
});

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const { user, token } = await getServices().auth.register(body);

    const response = NextResponse.json({ data: { user } }, { status: 201 });
    setSessionCookie(response, token);
    return response;
  } catch (error) {
    if (error instanceof EmailTakenError) {
      return NextResponse.json({ error: 'email_taken' }, { status: 409 });
    }
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
```

- [ ] **Step 2: Write `src/app/api/v1/auth/login/route.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

import { ApiError, validateRequestBody } from '@/lib/api-helpers';
import { setSessionCookie } from '@/lib/session-cookie';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

const schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: NextRequest): Promise<Response> {
  try {
    const body = validateRequestBody(schema, await request.json().catch(() => null));
    const result = await getServices().auth.login(body);

    if (!result) {
      return NextResponse.json({ error: 'invalid_credentials' }, { status: 401 });
    }

    const response = NextResponse.json({ data: { user: result.user } }, { status: 200 });
    setSessionCookie(response, result.token);
    return response;
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json({ error: 'validation' }, { status: 422 });
    }
    return NextResponse.json({ error: 'internal_error' }, { status: 500 });
  }
}
```

- [ ] **Step 3: Write `src/app/api/v1/auth/logout/route.ts`**

```ts
import { NextResponse, type NextRequest } from 'next/server';

import { clearSessionCookie, readSessionToken } from '@/lib/session-cookie';
import { getServices } from '@/modules/container';

export const runtime = 'nodejs';

export async function POST(request: NextRequest): Promise<Response> {
  const token = readSessionToken(request);
  if (token) {
    await getServices().auth.logout(token);
  }

  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(response);
  return response;
}
```

- [ ] **Step 4: Write `src/app/api/v1/auth/me/route.ts`**

```ts
import { createSuccessResponse } from '@/lib/api-helpers';
import { withAuth } from '@/lib/auth';

export const runtime = 'nodejs';

// GET /api/v1/auth/me — the signed-in user, or 401.
export const GET = withAuth(async (_request, user) => {
  return createSuccessResponse({ userId: user.userId, email: user.email });
});
```

- [ ] **Step 5: Typecheck**

Run: `npm run typecheck`
Expected: PASS.

- [ ] **Step 6: Manual smoke against a running DB (optional but recommended)**

If a dev DB is available (`npm run local:up` or a `DATABASE_URL` pointed at a scratch Postgres with migrations applied), run `npm run dev` and:

```bash
curl -i -c /tmp/j -X POST localhost:3000/api/v1/auth/register -H 'content-type: application/json' -d '{"email":"a@b.com","password":"secret12"}'
# expect 201 + Set-Cookie: pulso_session=...
curl -i -b /tmp/j localhost:3000/api/v1/auth/me            # expect 200 {"data":{"userId":"...","email":"a@b.com"}}
curl -i -b /tmp/j -X POST localhost:3000/api/v1/auth/logout # expect 204 + cleared cookie
curl -i -b /tmp/j localhost:3000/api/v1/auth/me            # expect 401
```

- [ ] **Step 7: Commit**

```bash
git add src/app/api/v1/auth
git commit -m "feat(auth): register/login/logout/me routes"
```

---

### Task 6: Login page — fetch swap + confirm-password field

**Files:**
- Modify: `src/app/(auth)/login/page.tsx`

**Interfaces:**
- Consumes: `POST /api/v1/auth/login`, `POST /api/v1/auth/register` (Task 5).
- Produces: no exports change (default-exported `LoginPage`).

- [ ] **Step 1: Remove Supabase + site-url imports and dead branches**

Delete these imports:

```ts
import { getSiteUrl } from '@/lib/site-url';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
```

In the `AUTH_ERROR_MESSAGES` map: delete the `email_not_confirmed` and `over_email_send_rate_limit` entries; rename/keep `user_already_exists` as key `email_taken` with message `'Já existe uma conta com esse e-mail.'`; keep `invalid_credentials` and `weak_password` (message: `'A senha é muito fraca. Use pelo menos 8 caracteres.'`). Final map:

```ts
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_taken: 'Já existe uma conta com esse e-mail.',
  weak_password: 'A senha é muito fraca. Use pelo menos 8 caracteres.',
  validation: 'Verifique os dados e tente novamente.',
};
```

Replace `translateAuthError` (which read `error.code`) with a plain code-to-message lookup:

```ts
function messageForCode(code: string | undefined): string {
  if (code && AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  return 'Não foi possível concluir. Verifique seus dados e tente novamente.';
}
```

- [ ] **Step 2: Drop the `auth_callback` initial-message branch**

Change the `message` state initializer to:

```ts
  const [message, setMessage] = useState<string | null>(null);
```

Remove the now-unused `searchParams` usage if nothing else needs it. Check the file: `useSearchParams` is only used for that error. Remove the `import { useRouter, useSearchParams }` → `import { useRouter }`, and delete `const searchParams = useSearchParams();`. The `<Suspense>` wrapper can stay (harmless) or be removed; leave it to minimize churn.

- [ ] **Step 3: Add confirm-password state and field**

Add state next to `password`:

```ts
  const [confirmPassword, setConfirmPassword] = useState('');
```

In the mode-toggle button's `onClick`, also clear it:

```ts
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setMessage(null);
              setConfirmPassword('');
            }}
```

Render a second field, only in signup mode, immediately after the password field's closing `</div>`:

```tsx
            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirmPassword" className="text-[0.8125rem] font-semibold">
                  Confirmar senha
                </label>
                <Input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            )}
```

- [ ] **Step 4: Rewrite `submit` to call the new routes**

```ts
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);

    if (mode === 'signup' && password !== confirmPassword) {
      setMessage('As senhas não coincidem.');
      return;
    }

    setBusy(true);
    try {
      const path = mode === 'signup' ? '/api/v1/auth/register' : '/api/v1/auth/login';
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setMessage(messageForCode(body?.error));
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setMessage('Não foi possível concluir. Verifique sua conexão e tente novamente.');
    } finally {
      setBusy(false);
    }
  }
```

Note: on successful signup the cookie is already set by the response, so we go straight to `/` — no "confirme seu e-mail" message, no `setMode('signin')`.

- [ ] **Step 5: Typecheck + lint**

Run: `npm run typecheck && npm run lint`
Expected: PASS. No unused-import or unused-var errors (verify `useSearchParams`, `getSiteUrl`, `createSupabaseBrowserClient`, `translateAuthError` are fully gone).

- [ ] **Step 6: Commit**

```bash
git add "src/app/(auth)/login/page.tsx"
git commit -m "feat(auth): login page uses auth routes + confirm-password on sign-up"
```

---

### Task 7: App layout — `me` + `logout` via fetch

**Files:**
- Modify: `src/app/(app)/layout.tsx`

**Interfaces:**
- Consumes: `GET /api/v1/auth/me`, `POST /api/v1/auth/logout` (Task 5).
- Produces: no export change.

- [ ] **Step 1: Remove the Supabase import**

Delete:

```ts
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';
```

- [ ] **Step 2: Replace the `useEffect` that loads the user**

```ts
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/v1/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { data?: { email?: string } } | null) => {
        if (cancelled) return;
        if (!body?.data) {
          router.push('/login');
          return;
        }
        setEmail(body.data.email ?? null);
      })
      .catch(() => {
        if (!cancelled) router.push('/login');
      });
    return () => {
      cancelled = true;
    };
  }, [router]);
```

- [ ] **Step 3: Replace `signOut`**

```ts
  async function signOut() {
    await fetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.push('/login');
    router.refresh();
  }
```

- [ ] **Step 4: Typecheck + lint**

Run: `npm run typecheck && npm run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/layout.tsx"
git commit -m "feat(auth): app layout reads session via /api/v1/auth/me"
```

---

### Task 8: Remove Supabase Auth coupling — files, deps, env, docs, seed

**Files:**
- Delete: `src/app/(auth)/auth/callback/route.ts`, `src/lib/supabase.ts`, `src/lib/supabase-browser.ts`, `src/lib/site-url.ts`
- Modify: `package.json` (drop two deps), `.env.example`, `DEPLOY.md`, `README.md`, `src/db/seed.ts`

**Interfaces:**
- Consumes: `getServices().auth.register` (Task 3) — used by `seed.ts`.
- Produces: nothing new.

- [ ] **Step 1: Delete the four files**

```bash
git rm "src/app/(auth)/auth/callback/route.ts" src/lib/supabase.ts src/lib/supabase-browser.ts src/lib/site-url.ts
```

Also remove the now-empty directory `src/app/(auth)/auth/` if git leaves it.

- [ ] **Step 2: Grep for stragglers**

Run: `grep -rn "supabase\|site-url\|getSiteUrl\|createSupabase\|auth/callback" src`
Expected: no matches under `src/`. (Matches under `supabase/`, `DEPLOY.md`, `README.md` are handled below / intentionally kept.)

- [ ] **Step 3: Drop the dependencies**

Edit `package.json` — remove these two lines from `dependencies`:

```json
    "@supabase/ssr": "^0.12.4",
    "@supabase/supabase-js": "^2.112.3",
```

Run: `npm install`
Expected: lockfile updates, `node_modules/@supabase` gone.

- [ ] **Step 4: Update `.env.example`**

Delete the entire `# --- Supabase Auth (PROMPT 7) ---` block (the three `NEXT_PUBLIC_SUPABASE*` / `NEXT_PUBLIC_SITE_URL` vars and their comments, plus the commented `SUPABASE_SERVICE_ROLE_KEY`). Replace the `# --- Seeding (optional, dev only) ---` block with:

```
# --- Seeding (optional, dev only) ---
# Create + onboard a local account so the day plan has data (see src/db/seed.ts).
# SEED_EMAIL=you@example.com
# SEED_PASSWORD=at-least-8-chars
```

- [ ] **Step 5: Update `DEPLOY.md`**

- In the intro line, change "**Supabase** (Postgres + Auth)" to "**Supabase** (Postgres)".
- In section **1. Provision**: delete step 3 ("In **Authentication → URL Configuration** …") entirely; delete step 2 ("From **Project Settings → API**, copy the project URL and the `anon` key.").
- In section **2. Environment variables**: delete the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` table rows. Leave only the `DATABASE_URL` row.

- [ ] **Step 6: Update `README.md`**

Around line 18–27, change the stack description so it no longer claims Auth is part of the app, and drop the "(no e-mail confirmation locally)" aside — the local stack still provides Postgres + Studio + Mailpit, but the app no longer uses Auth/Mailpit. Keep `npm run local:up` instructions intact.

- [ ] **Step 7: Rework `src/db/seed.ts`**

Replace the `SEED_USER_ID` mechanism with account creation via the auth service. Change the header comment's "real Supabase auth user id" wording. Replace the `seedUser` entry logic:

```ts
async function seedUser(email: string, password: string): Promise<void> {
  const services = getServices();
  const { user } = await services.auth.register({ email, password });
  await services.onboarding.onboard(user.id, email, {
    journeyStage: 'dedicated',
    dailyGoal: 30,
    focusAreas: ['ped-cardiologia'],
    timezone: 'America/Sao_Paulo',
  });
  // ...keep the rest of the existing body, using `user.id` where it used the old id...
}
```

And the caller at the bottom of the file:

```ts
const seedEmail = process.env.SEED_EMAIL;
const seedPassword = process.env.SEED_PASSWORD;
if (seedEmail && seedPassword) {
  await seedUser(seedEmail, seedPassword);
} else {
  console.log('· Set SEED_EMAIL and SEED_PASSWORD to seed a user.');
}
```

Read the current `src/db/seed.ts` in full first and preserve every step after onboarding (the `openDay` / `registerBlock` calls), swapping the old id variable for `user.id`.

- [ ] **Step 8: Full verification**

Run: `npm run typecheck && npm test && npm run lint && npm run build`
Expected: all PASS. `next build` compiles with no reference to `@supabase/*`.

- [ ] **Step 9: Grep the whole repo**

Run: `grep -rn "@supabase" . --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git`
Expected: no matches (or only historical mentions in `docs/superpowers/specs/`).

- [ ] **Step 10: Commit**

```bash
git add -A
git commit -m "chore(auth): remove Supabase Auth SDK, env, docs, and seed coupling"
```

---

## Manual end-to-end smoke (after Task 8)

With migrations applied to a fresh DB and `npm run dev` running:

1. Visit `/login`, switch to "Crie uma conta". Enter email + password + a **mismatched** confirm → inline "As senhas não coincidem.", no request sent (check Network tab).
2. Fix the confirm to match → redirected to `/` (day plan / onboarding).
3. Reload `/` → still signed in (cookie survives).
4. Click "Sair" → back to `/login`; visiting `/` bounces to `/login`.
5. Sign in with the same credentials → back to `/`.
6. Sign in with a wrong password → "E-mail ou senha incorretos."
7. Register again with the same email → "Já existe uma conta com esse e-mail."

---

## Self-Review

**Spec coverage:**
- Data model / migration `0004` → Task 1. ✅ (`password_hash`, unique `email`, `session` table, `TRUNCATE`.)
- `password.ts` (scrypt, no dep) → Task 2. ✅
- `auth.repository.ts` + `auth.service.ts` + container → Task 3. ✅ (register/login/authenticate/logout, `EmailTakenError`, injectable `now`, 30-day TTL, `sha256` token hash, base64url token.)
- `session-cookie.ts` + `auth.ts` rewrite + `middleware.ts` rewrite → Task 4. ✅ (cookie name/flags/maxAge per Global Constraints; presence-only gate; public paths.)
- Routes `register`/`login`/`logout`/`me` → Task 5. ✅ (status codes and error codes match the spec table; `logout` 204; generic `invalid_credentials`.)
- Login page fetch swap + confirm-password → Task 6. ✅ (mismatch aborts before request; no email-confirmation copy; error-code mapping.)
- Layout `me` + `logout` → Task 7. ✅
- Removals (files, deps, env, docs) + "intentionally kept" + seed rework → Task 8. ✅
- Testing: `password.prop.ts`, `auth.service.test.ts`, `middleware.test.ts` update; no route/DB tests → Tasks 2, 3, 4. ✅
- Out of scope (password reset, email verification, OAuth, non-API page protection) → not planned. ✅

**Placeholder scan:** No "TBD"/"TODO"/"handle edge cases". Task 1 Step 4 resolves the `"session"` ordering ambiguity explicitly (final list excludes `"session"`). Task 7 Step 2 lists the exact response shape (`body.data.email`). Task 8 Step 7 says to read the file first and preserve the tail.

**Type consistency:**
- `authenticate(token)` returns `{ userId, email }` — consumed identically in Task 4 `getAuthenticatedUser`.
- `AuthResult.user` is `{ id, email }` — Task 5 `register`/`login` return `{ data: { user } }`; Task 6 does not read fields off `user`, only redirects. Consistent.
- `me` returns `{ data: { userId, email } }` (via `createSuccessResponse`) — Task 7 reads `body.data.email`. Consistent.
- `SESSION_COOKIE` defined once in `session-cookie.ts`, imported by `middleware.ts` and `auth.ts` (via `readSessionToken`). No second literal.
- `EmailTakenError` defined in `auth.service.ts`, imported by Task 5 `register/route.ts` and thrown/caught in Task 3. Consistent.
- `createAuthService(repository, now?)` — Task 3 container call passes one arg; tests pass two. Signature allows both.

---

## Execution Handoff

Plan complete and saved to `docs/superpowers/plans/2026-09-02-replace-supabase-auth.md`. Two execution options:

**1. Subagent-Driven (recommended)** — I dispatch a fresh subagent per task, review between tasks, fast iteration.

**2. Inline Execution** — Execute tasks in this session using executing-plans, batch execution with checkpoints.

Which approach?
