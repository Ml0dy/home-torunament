# Repository Guidelines

home-tournament: a round-robin tournament web app for organizers. Astro 7 SSR on Cloudflare Workers, React 19 islands, Tailwind 4, shadcn/ui, Supabase auth and Postgres. Requirements: @context/foundation/prd.md (Polish, source of truth). Stack rationale: @context/foundation/tech-stack.md.

## Hard rules

- Enforce data isolation in Postgres RLS: enable RLS on every new table with per-operation policies scoped to the owning organizer. A request for another organizer's tournament (page or API) must return "not found" and never reveal that it exists.
- Add every new organizer-only page to `PROTECTED_ROUTES` in `src/middleware.ts`. Today it lists `/dashboard` and `/tournaments`.
- Secrets go only in `.env` and `.dev.vars`.
- Never write under `context/archive/`.
- Edit this file only outside the `@przeprogramowani/10x-cli` BEGIN/END markers; the CLI rewrites that block on sync.

## Commands

- `npm run dev`: dev server on http://localhost:4321 (workerd). It detaches immediately; manage it with `npx astro dev status | logs | stop`.
- `npm run lint` / `npx astro check`: type-checked ESLint and type check. Run `npx astro sync` first after changing the env schema.
- `npm run build` / `npm run preview`: production build and its preview.
- `npm run test:schedule`: schedule rules for every number of players from 3 to 16 (`node --test`, no database or server).
- `npm run test:rls`: account isolation test, straight against the local database (needs `SUPABASE_URL` and `SUPABASE_KEY` of the local Supabase in the environment; see README). Extend it for every new table.
- `npm run check:migrations -- origin/master`: checks that committed migrations from `master` are unchanged and new ones have later timestamps. Never edit, rename or delete a migration that is on `master`, also in a revert. Only a migration that failed in production and was never applied may be edited; see README, "Deployment".
- `npm run smoke`: auth and tournament smoke test against a running server (`BASE_URL`, default `http://localhost:4321`).
  - Never ask the user for a smoke-test email or use a personal one; the app sends no emails. Locally the script generates it. Against production, run `BASE_URL=https://home-tournament.jakubwosiak99.workers.dev SMOKE_EMAIL=smoke@home-tournament.jakubwosiak99.workers.dev npm run smoke` (hosted Supabase rejects `example.com`; the script adds a unique tag per run). Each run leaves two accounts, `smoke+smoke-<timestamp>@…` and `smoke+smoke-<timestamp>-b@…`, and two tournaments in Supabase; tell the user so they can delete the accounts (the tournaments go with their owner).

## Testing

The automated tests are `scripts/schedule.test.mjs` (pure logic), `scripts/rls.mjs` (database) and `scripts/smoke.mjs` (running app). Keep domain logic (schedule generation, standings with the PRD tie-break order) as pure functions in `src/lib/services/`, testable without Astro or Supabase, and test it with Node's built-in runner (`node --test`), which loads the TypeScript file directly. Such a file may import only types through `@/`.

## Configuration

- `SUPABASE_URL` and `SUPABASE_KEY` are optional server secrets (@astro.config.mjs). Without them the app runs with auth disabled and shows the "Supabase nie jest skonfigurowany" banner (`src/lib/config-status.ts`). Write them to both `.env` and `.dev.vars`, then restart the dev server.
- Local Supabase: `npx supabase start` (Docker). `npx supabase status -o env` gives `API_URL` → `SUPABASE_URL` and `ANON_KEY` → `SUPABASE_KEY`.
- `package.json` pins `allowScripts` to exact esbuild/workerd versions; after upgrading them, re-approve with `npm install-scripts approve <pkg>`. `overrides.cross-spawn` patches an eslint dependency.

## Supabase problems

- For any Supabase or database error (local, CI or production: migrations, RLS, grants, auth, connection, CLI), load the `/supabase` skill before diagnosing, and check its advice against the current Supabase docs.
- Compare the error with the known failures in `context/deployment/deploy-plan.md` first, and add each newly solved one there.
- Where the skill and this file differ, this file wins: change the schema only through migration files, and let CI apply them to production. Never run SQL, `supabase link` or `supabase db push` against production.

## Code conventions

Paths below that do not exist yet are target locations; create them on first use.

- Astro components for static markup; React only for interactive islands, with hooks in `src/components/hooks/`.
- Merge Tailwind classes with `cn()` from `@/lib/utils`.
- Every new or changed view follows `context/foundation/design.md` (gray surfaces, green accent, Barlow fonts): colors only through the role tokens in `src/styles/global.css`, never palette classes or hex values. Do not copy the old navy and purple styles.
- ESLint rejects palette classes, hex values and sizes like `p-[13px]` in `src/**/*.{astro,tsx}`. It does not see `<style>` blocks, so do not put colors there. When you restyle an old view, remove it from the exceptions in `designConfig` (`eslint.config.js`); never add one.
- Check `src/components/ui/` before creating a component; add a missing one with `npx shadcn add <name>`, then import `cn` from `@/lib/utils` and drop the `cn` package if the generator added it. In Astro files use `buttonVariants()` on a native `<button>` or `<a>` instead of `<Button>`, because Astro wraps children of React components in an extra element.
- `/dev/ui` (dev server only, `src/dev/ui.astro`) shows the components in every state. Add new shared components and states there.
- API routes: uppercase `GET`/`POST` exports, Zod input validation, `export const prerender = false`.
- Shared entity and DTO types go in `src/types.ts`; migrations in `supabase/migrations/YYYYMMDDHHmmss_short_description.sql`.
- Use absolute imports with `@` instead of `../../`

## Commits and PRs

- Two sessions work in parallel in separate worktrees. Before any branch, commit, sync, PR or merge follow `context/foundation/git-workflow.md`: stay in your own folder, branch and files, sync with `git merge origin/master` (never rebase or force-push), and merge only when the user explicitly says so.
- Commit messages are in Polish: `<type>(<change-id>): <what changes>`.
- Pre-commit hooks run `eslint --fix` and `prettier --write` on staged files.
- CI (@.github/workflows/ci.yml, push/PR to `master`) runs sync, lint, `astro check`, the schedule test, build, the RLS test and the smoke test; run them locally before a PR. A push to `master` also applies new migrations to the production database before deploying, so keep migrations additive.

<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — Moduł 2, Lekcja 5 (interfejs 10xDevs 4.0)

**W przypadku pracy nad interfejsem widoku, który już się renderuje, zacznij od `/10x-ui <view>`.** To
punkt wejścia: krótki audyt wstępny, sugerowany identyfikator zmiany oraz polecenie `/10x-new` do
uruchomienia, a następnie opis audytu dla `/10x-research`. Zmiana wizualna przechodzi przez ten sam łańcuch
co każda inna zmiana (`/10x-new` → `/10x-research` → `/10x-plan` → `/10x-implement` →
`/10x-impl-review`); `/10x-ui <change-id>` wznawia pracę od pierwszego kroku, który nie został jeszcze wykonany. Przenosi
zasady:
kiedy rozpocząć i który widok wybrać, audyt do opłat, kontrakt systemu projektowego w formie,
w jakiej realizuje go to repozytorium, stany komponentów, bramkę zrzutu ekranu oraz zasadę, która
utrzymuje następnego agenta przy kontrakcie. Jego `references/` zawiera listę kontrolną jakości.

Tworzenie widoku po raz pierwszy nie jest zadaniem dla `/10x-ui` — utwórz go za pomocą
zwykłego łańcucha, a następnie wróć do niego z `/10x-ui`.

<!-- END @przeprogramowani/10x-cli -->
