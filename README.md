# 10x Astro Starter

![](./public/template.png)

A modern, opinionated starter template for building fast, accessible web applications.

## Tech Stack

- [Astro](https://astro.build/) v7 - Modern web framework with server-first rendering
- [React](https://react.dev/) v19 - UI library for interactive components
- [TypeScript](https://www.typescriptlang.org/) v6 - Type-safe JavaScript
- [Tailwind CSS](https://tailwindcss.com/) v4 - Utility-first CSS framework
- [Supabase](https://supabase.com/) - Authentication and backend-as-a-service
- [Cloudflare Workers](https://workers.cloudflare.com/) - Edge deployment runtime

## Prerequisites

- Node.js v26.13.0 (as specified in `.nvmrc`)
- npm (comes with Node.js)

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/przeprogramowani/10x-astro-starter.git
cd 10x-astro-starter
```

2. Install dependencies:

```bash
npm install
```

3. Set up Supabase and configure environment variables — see [Supabase Configuration](#supabase-configuration) below.

4. Create a `.dev.vars` file for local Cloudflare dev secrets:

```bash
cp .env.example .dev.vars
```

5. Run the development server:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` - Start development server (Cloudflare workerd runtime)
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint with type-checked rules
- `npm run lint:fix` - Auto-fix ESLint issues
- `npm run format` - Run Prettier
- `npm run smoke` - Smoke test the auth and tournament flow against a running server (`BASE_URL`, defaults to `http://localhost:4321`)
- `npm run test:unit` - Run every `scripts/*.test.mjs`: the schedule rules for 3 to 16 players, the standings and their tie-breaks, the result rules, saving, correcting and clearing a result, the open result forms, the schema comparison and the agent hooks; needs no database or server
- `npx playwright test` - Browser tests on a phone-sized screen against a local production build and the local Supabase (setup: `context/foundation/test-stack.md`)
- `npm run test:rls` - Test account isolation directly in the local database (see [Database migrations](#database-migrations))

## Project Structure

```md
.
├── src/
│ ├── layouts/ # Astro layouts
│ ├── pages/ # Astro pages
│ │ └── api/ # API endpoints
│ ├── components/ # UI components (Astro & React)
│ └── assets/ # Static assets
├── public/ # Public assets
├── wrangler.jsonc # Cloudflare Workers config
```

## Supabase Configuration

This project uses [Supabase](https://supabase.com/) for authentication and the database. Environment variables are declared via Astro's `astro:env` schema and are treated as **server-only secrets** — they are never exposed to the client.

### First-time setup (local, no cloud project needed)

Requires [Docker](https://www.docker.com/) and ~7 GB RAM.

1. Create your `.env` file:

```bash
cp .env.example .env
```

2. Initialize the local Supabase project (creates a `supabase/` config folder):

```bash
npx supabase init
```

3. Start the local stack (downloads Docker images on first run):

```bash
npx supabase start
```

4. Copy the credentials printed by the CLI into your `.env` and `.dev.vars`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon key from CLI output>
```

5. To stop the stack when done:

```bash
npx supabase stop
```

The local Studio UI is available at `http://localhost:54323`.

### Database migrations

Tables and access rules live in `supabase/migrations/`. `npx supabase start` applies them to a new local database; after pulling or adding a migration, run:

```bash
npx supabase migration up
```

`scripts/rls.mjs` then proves, with separate accounts and an anonymous user, that nobody can read or change someone else's tournaments, and that deleting a tournament or an account leaves nothing behind. It refuses to run against anything but a local Supabase. The service role key bypasses all access rules, so use only the local one, only for this test, and keep it out of `.env` and `.dev.vars`:

```bash
eval "$(npx supabase status -o env 2>/dev/null | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY)=')"
SUPABASE_URL=$API_URL SUPABASE_KEY=$ANON_KEY SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY npm run test:rls
```

### Using a cloud Supabase project instead

If you prefer to use a hosted Supabase project, add these variables to your `.env` and `.dev.vars` files:

| Variable       | Description                                                   |
| -------------- | ------------------------------------------------------------- |
| `SUPABASE_URL` | Project URL from Supabase dashboard → Settings → API          |
| `SUPABASE_KEY` | Publishable key from Supabase dashboard → Settings → API Keys |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<publishable-key>
```

Use the publishable key, not the legacy `anon` key (deprecated in early 2027), and never the secret key.

When you add tables: hosted Supabase does not expose new tables to the Data API automatically. Each migration needs explicit `GRANT`s as well as RLS policies; without them, queries fail with error `42501`.

### Email confirmation in local development

By default Supabase requires email confirmation before a user can sign in. To skip this during local development:

1. Open the Supabase dashboard for your project
2. Go to **Authentication → Email → Confirm email**
3. Toggle it **off**

Sign-up then opens the dashboard right away. With confirmation on, the account is created, but the user is sent to the sign-in page.

### Auth routes

| Route               | Description                                                      |
| ------------------- | ---------------------------------------------------------------- |
| `/auth/signin`      | Email/password sign-in form                                      |
| `/auth/signup`      | Email/password sign-up form                                      |
| `/dashboard`        | Own tournaments (redirects to `/auth/signin` if unauthenticated) |
| `/tournaments/<id>` | One tournament; 404 unless it belongs to the signed-in organizer |

Route protection is handled in `src/middleware.ts`. Add paths to the `PROTECTED_ROUTES` array there to require authentication.

## Deployment

This project deploys to [Cloudflare Workers](https://workers.cloudflare.com/).

Production: https://home-tournament.jakubwosiak99.workers.dev

Every merge to `master` deploys automatically, including documentation-only changes. The `deploy` job in `.github/workflows/ci.yml` runs after `ci` and `smoke` pass. It builds the app, applies new migrations to the production database, checks that its schema matches the migrations and only then deploys; a failed migration or a difference stops the deploy.

It needs these GitHub Actions secrets:

| Secret                  | Description                                                                                                                 |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | Limited to editing Workers on this account                                                                                  |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account                                                                                                          |
| `SUPABASE_ACCESS_TOKEN` | Supabase token scoped to the production project, read-only: Project settings, API keys, API key secrets, Connection pooling |
| `SUPABASE_DB_PASSWORD`  | Database password of the production project                                                                                 |
| `SUPABASE_PROJECT_ID`   | Reference of the project that the production app reads from                                                                 |

Keep migrations additive (new tables and columns). The previous app version must keep working on the new schema, because migrations run first and are never rolled back.

Never edit, rename or delete a migration that is on `master`, also when reverting a pull request. After a deleted or renamed one `supabase db push` refuses to run and blocks every deploy; after an edited one it reports success, but production silently keeps the old version. A new migration needs a later timestamp than all migrations on `master`. CI checks this on pull requests and again before each deploy; locally run `npm run check:migrations -- origin/master`.

The one exception is a migration that failed in production and was never applied. It blocks all later ones, so fix it in the same file: check in the log of the failed `deploy` job that this migration caused the error, then add the line `-- never applied: <URL of that run>` to the file. The check accepts an edit only with a new line like this.

Change the production schema only through migrations. If someone changes it by hand, the step "Check that the production schema matches the migrations" (`scripts/check-schema.mjs`) stops the deploy, and the previous app version keeps running. The step only reads the `public` schema, never data. Its log shows each statement that is `MISSING` in production or `EXTRA` there; a changed function or policy appears as both. Then:

- **The manual change should stay:** write it as a new migration. It runs on production too, where the change already exists, so it must not fail there (`create or replace`, `if not exists`, `drop policy if exists` before `create policy`).
- **The manual change should go:** the project owner reverts it in the Supabase dashboard, then re-runs the failed job.
- **Nobody changed anything:** it is a permanent difference between local and hosted Supabase. Add it to `IGNORED` in `scripts/check-schema.mjs`, as narrowly as possible, with a test in `scripts/check-schema.test.mjs`.

The running app reads `SUPABASE_URL` and `SUPABASE_KEY` from Workers secrets. Set them with `npx wrangler secret put <NAME>`; a deploy without them fails.

To deploy by hand, run `npm run build && npx wrangler deploy`. This skips database migrations, so use it only when the production database is already up to date. To return to the previous version, run `npx wrangler rollback`; it does not undo database changes. Fix a bad migration with another migration.

The first deploy and its history are recorded in `context/deployment/deploy-plan.md`.

## Smoke test

`scripts/smoke.mjs` is a dependency-free Node script that walks the auth and tournament flow over HTTP: sign-up that opens the dashboard right away, sign-in, creating, starting and deleting a tournament, the list, the schedule, saving, correcting and clearing a result, the standings, and a second account that must not see any of it. Run it against the dev server or the production preview after dependency upgrades:

```bash
npm run dev            # or: npm run build && npm run preview
BASE_URL=http://localhost:4321 npm run smoke
```

It needs a reachable Supabase instance (local or cloud) with email confirmation disabled.

Hosted Supabase rejects `example.com` addresses, so set `SMOKE_EMAIL` when testing production. The script adds a unique tag per run:

```bash
BASE_URL=https://home-tournament.jakubwosiak99.workers.dev SMOKE_EMAIL=smoke@home-tournament.jakubwosiak99.workers.dev npm run smoke
```

Each production run leaves two accounts, `smoke+smoke-<timestamp>@…` and `smoke+smoke-<timestamp>-b@…`, and one tournament. Delete the accounts in Supabase under Authentication → Users; the tournament goes with its owner.

> **Note:** this script exists primarily to guard the development of the starter itself — it is a fast sanity check that dependency upgrades did not break the build, the Cloudflare adapter or the Supabase auth flow. It is **not** a substitute for a real test suite. Once you build your own product on top of this starter, add proper tests (unit, integration, end-to-end) suited to your application.

## CI

GitHub Actions runs `ci` and `smoke` on every push and PR to `master`, and `deploy` only on pushes to `master`:

- **ci** — migration history check (pull requests only), lint, `astro check`, the unit tests and build. The build needs no Supabase secrets; it only warns that they are missing.
- **smoke** — starts a local Supabase via the Supabase CLI, saves the schema built from the migrations as the `expected-schema` artifact, runs `npm run test:rls`, builds, serves the production preview on the Cloudflare runtime and runs `npm run smoke` against it, then the browser tests from `tests/e2e/` with an account created in that database. No secrets required.
- **deploy** — after both jobs pass, builds, applies database migrations, compares the production schema with the `expected-schema` artifact, runs `wrangler deploy` and checks that production responds. One deploy runs at a time.

## License

MIT
