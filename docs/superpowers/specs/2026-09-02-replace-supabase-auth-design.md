# Replace Supabase Auth with self-contained session auth

**Date:** 2026-09-02
**Status:** Approved design — ready for implementation plan

## Problem

Email confirmation on the hosted Supabase project blocks both sign-up and
sign-in. The app already owns its data layer (Postgres via Drizzle, its own
`user` table); only *authentication* depends on Supabase. We want auth fully
in-app: no email step, no external auth service.

## Decisions (locked)

| Question | Decision |
|---|---|
| Scope | Remove Supabase Auth entirely. Keep the existing Postgres database. |
| Existing accounts | None to preserve — the migration truncates user-scoped tables. |
| Session mechanism | Opaque random token in an httpOnly cookie; `sha256(token)` stored in a `session` table. Revocable, real logout. |
| Password reset | Out of scope for now (no email provider). Recreate account or reset via script. |
| Middleware auth | Cookie **presence** check only (no DB call at the edge). Full validation happens per-route in `withAuth` (Node runtime). |
| Sign-up UX | Add a "Confirmar senha" field; client validates the two entries match before submitting. |

Defaults chosen (adjustable during implementation): cookie name `pulso_session`,
session lifetime 30 days, minimum password length 8.

## Architecture

Follow the existing module pattern (`src/modules/<name>/<name>.repository.ts` +
`.service.ts`, wired in `src/modules/container.ts`). HTTP concerns stay in
`src/lib` / route handlers.

### New module: `src/modules/auth/`

- **`password.ts`** — pure util over Node's built-in `crypto.scrypt` (Node 22,
  already required). No new dependency.
  - `hashPassword(plain): Promise<string>` → `scrypt$<saltB64>$<hashB64>`
  - `verifyPassword(plain, stored): Promise<boolean>` — constant-time via
    `crypto.timingSafeEqual`; returns `false` on any malformed `stored`.
- **`auth.repository.ts`** — owns the `user` (auth columns) and `session` tables.
  - `findUserByEmail(email): Promise<{ id, email, passwordHash } | null>`
  - `createUser(email, passwordHash): Promise<{ id, email }>` — unique-violation
    on `email` surfaces as a typed "email taken" error.
  - `createSession(userId, tokenHash, expiresAt): Promise<void>`
  - `findSession(tokenHash): Promise<{ userId, email, expiresAt } | null>` — join `user`
  - `touchSession(tokenHash, now)` — update `last_used_at` (best-effort)
  - `deleteSession(tokenHash): Promise<void>`
  - `deleteExpiredSessions(now)` — used by a lazy sweep / future cron
- **`auth.service.ts`** — orchestration, returns plain results (no HTTP types).
  - `register({ email, password }): Promise<{ user, token }>` — validates email
    not taken, hashes, inserts user, mints session token.
  - `login({ email, password }): Promise<{ user, token } | null>` — `null` for
    both "no such user" and "bad password" (caller returns one generic error).
  - `authenticate(token): Promise<{ userId, email } | null>` — hash → `findSession`
    → expiry check → optional `touchSession`.
  - `logout(token): Promise<void>` — `deleteSession`.
  - Token minting: `crypto.randomBytes(32)` → base64url; store `sha256` hex;
    `expiresAt = now + 30d`.

### `src/lib/session-cookie.ts` (HTTP glue)

- `SESSION_COOKIE = 'pulso_session'`
- `readSessionToken(request): string | null`
- `setSessionCookie(response, token)` — `httpOnly`, `secure` in production,
  `sameSite: 'lax'`, `path: '/'`, `maxAge` 30d
- `clearSessionCookie(response)`

No `SESSION_SECRET` needed — the token is random and only its hash is persisted.

### `src/lib/auth.ts` (rewrite `getAuthenticatedUser`)

Reads the cookie via `readSessionToken`, calls `getServices().auth.authenticate(token)`,
throws `ApiError(401, 'unauthorized')` when absent/invalid. **`withAuth`'s
signature is unchanged**, so the ~15 existing `/api/v1/*` route handlers need no
edits.

### `src/lib/middleware.ts` (rewrite `handleApiAuthentication`)

- Drop `createSupabaseServerClient`.
- For a gated path, 401 only when the session cookie is entirely absent (cheap,
  no DB). Real validation is deferred to `withAuth`.
- `requiresAuthentication` gains two public paths:
  `/api/v1/auth/register`, `/api/v1/auth/login`. `/api/v1/auth/logout` and
  `/api/v1/auth/me` stay gated. `/api/v1/catalog` stays public.

### New routes under `src/app/api/v1/auth/`

All `runtime = 'nodejs'`. Zod validation via `validateRequestBody`.

| Route | Body | Success | Errors |
|---|---|---|---|
| `POST register/route.ts` | `{ email, password }` (email format, password ≥ 8) | `201` `{ user: { id, email } }` + `Set-Cookie` | `409 email_taken`, `422 validation` |
| `POST login/route.ts` | `{ email, password }` | `200` `{ user: { id, email } }` + `Set-Cookie` | `401 invalid_credentials` (generic, no user enumeration), `422` |
| `POST logout/route.ts` | — | `204` + cleared cookie | always succeeds |
| `GET me/route.ts` | — | `200` `{ userId, email }` | `401` |

`register` does **not** create preferences or touch onboarding — that flow is
unchanged and runs on first authenticated visit (`account.ensureUser` is already
called by `GET /api/v1/me` and `POST /api/v1/onboarding`).

### Container wiring

Add `auth: AuthService` to `Services` in `src/modules/container.ts`, wired from
`createAuthRepository(executor)` + `createAuthService(repository)`.

## Data model — migration `0004`

Hand-written SQL in `src/db/migrations/0004_*.sql` + Drizzle schema update in
`src/db/schema.ts` (+ generated snapshot/journal).

```sql
-- disposable data: user-scoped tables cleared so NOT NULL can be added
TRUNCATE TABLE
  "custom_subject", "streak_state", "day_ledger", "plan_item", "day_plan",
  "subject_progress", "review_log", "active_set", "preferences", "user"
  RESTART IDENTITY CASCADE;

ALTER TABLE "user" ADD COLUMN "password_hash" text NOT NULL;

CREATE TABLE "session" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "token_hash" text NOT NULL UNIQUE,
  "user_id" uuid NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "expires_at" timestamp NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "last_used_at" timestamp
);
CREATE INDEX "session_user_id_idx" ON "session" ("user_id");
```

Schema (`src/db/schema.ts`): add `passwordHash: text('password_hash').notNull()`
to `user`; add a `session` `pgTable` mirroring the SQL above.

## Frontend

### `src/app/(auth)/login/page.tsx`

- Remove `createSupabaseBrowserClient`, `getSiteUrl`, `emailRedirectTo`, and the
  `?error=auth_callback` message branch.
- `submit` calls `fetch('/api/v1/auth/login' | '/register', { method: 'POST',
  body: JSON.stringify({ email, password }) })`. On `ok` → `router.push('/')` +
  `router.refresh()`. On failure → map `{ error }` code through the existing
  `AUTH_ERROR_MESSAGES` map (keep `invalid_credentials`, `email_taken` →
  "Já existe uma conta com esse e-mail", drop `email_not_confirmed`).
- **Confirm-password flow (signup only):** new state `confirmPassword`; render a
  second `Input` ("Confirmar senha", `autoComplete="new-password"`) only when
  `mode === 'signup'`. Before submitting a signup, if `password !==
  confirmPassword` set an inline message ("As senhas não coincidem.") and abort —
  no request sent. Clear `confirmPassword` when toggling `mode`.
- Signup success no longer shows "confirme seu e-mail" — on `201` the cookie is
  already set, so go straight to `router.push('/')`.

### `src/app/(app)/layout.tsx`

- `useEffect`: replace `createSupabaseBrowserClient().auth.getUser()` with
  `fetch('/api/v1/auth/me').then(r => r.ok ? r.json() : null)`; set `email` from
  `data.email`. On `null`/401 → `router.push('/login')`.
- `signOut`: `await fetch('/api/v1/auth/logout', { method: 'POST' })` then
  `router.push('/login')` + `router.refresh()`.

## Removals

**Removed (auth coupling only):**

- Files: `src/app/(auth)/auth/callback/route.ts`, `src/lib/supabase.ts`,
  `src/lib/supabase-browser.ts`, `src/lib/site-url.ts` (confirm no other
  importers — current grep shows only login page + callback).
- Deps: `@supabase/ssr`, `@supabase/supabase-js` from `package.json`.
- Env: drop the "Supabase Auth" block (`NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL`) from `.env.example`;
  add `SEED_EMAIL` / `SEED_PASSWORD`, drop `SEED_USER_ID`.
- Docs: `DEPLOY.md` — remove the "Authentication → URL Configuration" step and
  the two `NEXT_PUBLIC_SUPABASE_*` env rows. `README.md` — drop the
  "email confirmation locally" aside. Both keep Supabase as the Postgres host.

**Intentionally kept:**

- `supabase/` directory + `scripts/dev-local.sh` (`npm run local:up`) — used
  only as a local Postgres/Studio/Mailpit provider, not an app dependency.
  Mailpit becomes unused but harmless.
- Supabase as the production Postgres host in `DEPLOY.md`.

## Seed script

`src/db/seed.ts` currently attaches seed data to a pre-existing `SEED_USER_ID`
(a Supabase auth uid). With `user.password_hash NOT NULL`, that path can no
longer create a user. Rework: when `SEED_EMAIL` + `SEED_PASSWORD` are set, call
`getServices().auth.register({ email, password })` to create the user, then
`onboarding.onboard(user.id, email, ...)` as today. This doubles as the
sanctioned "recreate my account" path.

`account.ensureUser`'s `INSERT ... onConflictDoNothing` branch becomes dead code
(a valid session always implies a `user` row via FK + `register`); leave it, but
it must never be the row's creator — it does not set `password_hash`.

## Testing

- `src/modules/auth/__tests__/password.test.ts` — `@fast-check/vitest` property
  test: `verifyPassword(p, hashPassword(p))` is always true; wrong password
  false; two hashes of the same password differ (random salt); malformed
  `stored` returns false.
- `src/modules/auth/__tests__/auth.service.test.ts` — against an in-memory fake
  repository (matches the repo's testing style; no route/DB tests exist here):
  register → authenticate round-trip; duplicate email → `EmailTakenError`;
  wrong password / unknown email → `null`; `authenticate` returns the user for a
  fresh token, `null` after `logout`, `null` once `now()` passes `expires_at`
  (inject `now`).
- `src/lib/__tests__/middleware.test.ts` — update: `register`/`login` public,
  `logout`/`me` gated; keep the existing `requiresAuthentication` cases.
- No route-level or DB-integration tests (the codebase has none). Coverage of
  the wired routes is the manual smoke in the rollout step.

## Rollout order

1. Migration `0004` + `schema.ts` + snapshot/journal.
2. `src/modules/auth/password.ts` (+ test).
3. `src/modules/auth/auth.repository.ts` + `auth.service.ts` (+ test); wire into
   `container.ts`.
4. `src/lib/session-cookie.ts`; rewrite `src/lib/auth.ts` and
   `src/lib/middleware.ts` (+ test update).
5. Routes `src/app/api/v1/auth/{register,login,logout,me}/route.ts`.
6. Frontend swap: `login/page.tsx` (incl. confirm-password), `(app)/layout.tsx`.
7. Delete Supabase files/dirs, drop deps, update `.env.example` + deploy docs.
8. Full `vitest` run + manual smoke (register → land on `/` → reload stays in →
   logout → `/login` → login back in).

## Out of scope

Password reset / forgot-password, email verification, OAuth, server-side page
protection for non-API routes (unchanged from today), "log out other devices" UI
(the `session` table supports it later).
