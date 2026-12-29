# Repository Guidelines

home-tournament: a round-robin tournament web app for organizers. Astro 7 SSR on Cloudflare Workers, React 19 islands, Tailwind 4, shadcn/ui, Supabase auth and Postgres. Requirements: `context/foundation/prd.md` (Polish, source of truth); read it before planning or changing what the app does. Stack rationale: `context/foundation/tech-stack.md`.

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
- `npm run test:unit`: every `scripts/*.test.mjs` (`node --test`, no database or server): schedule rules for 3 to 16 players, the standings with the PRD tie-break order, the result rules, saving, correcting and clearing a result, the open result forms, the schema comparison and the agent hooks. A new file with that name is picked up by the hooks and CI on its own.
- `npm run test:rls`: account isolation test, straight against the local database (needs `SUPABASE_URL`, `SUPABASE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` of the local Supabase in the environment; see README). Extend it for every new table.
- `npm run check:migrations -- origin/master`: checks that committed migrations from `master` are unchanged and new ones have later timestamps. Never edit, rename or delete a migration that is on `master`, also in a revert. Only a migration that failed in production and was never applied may be edited; see README, "Deployment".
- `npx playwright test`: browser tests on a phone-sized screen (`tests/e2e/`), against a local production build and the local Supabase. Account and port come from the gitignored `playwright/.auth/e2e.env`; see `context/foundation/test-stack.md`.
- `npm run smoke`: auth and tournament smoke test, including saving, correcting and clearing a result, against a running server (`BASE_URL`, default `http://localhost:4321`).
  - Never ask the user for a smoke-test email or use a personal one; the app sends no emails. Locally the script generates it. Against production, run `BASE_URL=https://home-tournament.jakubwosiak99.workers.dev SMOKE_EMAIL=smoke@home-tournament.jakubwosiak99.workers.dev npm run smoke` (hosted Supabase rejects `example.com`; the script adds a unique tag per run). Each run leaves two accounts, `smoke+smoke-<timestamp>@…` and `smoke+smoke-<timestamp>-b@…`, and one tournament in Supabase; tell the user so they can delete the accounts (the tournament goes with its owner).

## Testing

The automated tests are `scripts/schedule.test.mjs`, `scripts/standings.test.mjs`, `scripts/result-rules.test.mjs` and `scripts/result-drafts.test.mjs` (pure logic), `scripts/results.test.mjs` (result service with an in-memory client), `scripts/rls.mjs` (database), `scripts/smoke.mjs` (running app) and `tests/e2e/` (browser). Keep domain logic (schedule generation, standings with the PRD tie-break order) as pure functions in `src/lib/services/`, testable without Astro or Supabase, and test it with Node's built-in runner (`node --test`), which loads the TypeScript file directly. Such a file may import only types through `@/`.

Technical functionality is built test-first (TDD). This overrides the course block below, which calls `/10x-tdd` optional.

- Applies to: domain logic, input validation, API contracts, database rules (constraints, RLS, functions) and every bug fix, which starts with a test that reproduces the bug.
- `/10x-plan` puts this work in its own phases, marks each phase `TDD` or `implement`, and names the first failing test of every `TDD` phase in one sentence. Run `TDD` phases with `/10x-tdd`, the rest with `/10x-implement`.
- Write the test, run it and see it fail for the right reason, and only then write the code. Expected values come from the PRD or examples worked out by hand, never from the code's output. If the PRD does not settle the expected result, ask.
- Not test-first: layout and styling, static markup, configuration, CI and documentation. If the code of a phase already exists, use `/10x-implement` and do not call it TDD.
- What to test and at which layer: `context/foundation/test-plan.md`.

Agent hooks (`.claude/settings.json` → `.claude/hooks/check.mjs`) report problems back to you: after each Write/Edit, lint of that file and the unit tests that import it; at the end of a turn, lint of all changed files, all unit tests and `astro check`. A red test in the RED step of TDD is expected, so say so instead of hurrying the code. The hooks do not cover the database, the running app or the browser: run `test:rls`, `smoke` and `npx playwright test` yourself.

## Configuration

- `SUPABASE_URL` and `SUPABASE_KEY` are optional server secrets (`astro.config.mjs`). Without them the app runs with auth disabled and shows the "Supabase nie jest skonfigurowany" banner (`src/lib/config-status.ts`). Write them to both `.env` and `.dev.vars`, then restart the dev server.
- Local Supabase: `npx supabase start` (Docker). `npx supabase status -o env` gives `API_URL` → `SUPABASE_URL` and `ANON_KEY` → `SUPABASE_KEY`.
- `package.json` pins `allowScripts` to exact esbuild/workerd versions; after upgrading them, re-approve with `npm install-scripts approve <pkg>`. `overrides.cross-spawn` patches an eslint dependency.

## Supabase problems

- For any Supabase or database error (local, CI or production: migrations, RLS, grants, auth, connection, CLI), load the `/supabase` skill before diagnosing, and check its advice against the current Supabase docs.
- Compare the error with the known failures in `context/deployment/deploy-plan.md` first, and add each newly solved one there.
- Where the skill and this file differ, this file wins: change the schema only through migration files, and let CI apply them to production. Never run SQL, `supabase link` or `supabase db push` against production.

## Code conventions

- Astro components for static markup; React only for interactive islands, with hooks in `src/components/hooks/`.
- Merge Tailwind classes with `cn()` from `@/lib/utils`.
- Every new or changed view follows `context/foundation/design.md` (gray surfaces, green accent, Barlow fonts): colors only through the role tokens in `src/styles/global.css`, never palette classes or hex values.
- ESLint rejects palette classes, hex values and sizes like `p-[13px]` in `src/**/*.{astro,tsx}`. It does not see `<style>` blocks, so do not put colors there. The rule (`designConfig` in `eslint.config.js`) has no exceptions; never add one.
- Check `src/components/ui/` before creating a component; add a missing one with `npx shadcn add <name>`, then import `cn` from `@/lib/utils` and drop the `cn` package if the generator added it. In Astro files use `buttonVariants()` on a native `<button>` or `<a>` instead of `<Button>`, because Astro wraps children of React components in an extra element.
- `/dev/ui` (dev server only, `src/dev/ui.astro`) shows the components in every state. Add new shared components and states there.
- API routes: uppercase exports named after the HTTP method (`POST`, `PUT`, `PATCH`, `DELETE`), Zod input validation, `export const prerender = false`.
- Shared entity and DTO types go in `src/types.ts`; migrations in `supabase/migrations/YYYYMMDDHHmmss_short_description.sql`.
- Use absolute imports with `@` instead of `../../`

## Commits and PRs

- Two sessions work in parallel in separate worktrees. Before any branch, commit, sync, PR or merge follow `context/foundation/git-workflow.md`: stay in your own folder, branch and files, sync with `git merge origin/master` (never rebase or force-push), and merge only when the user explicitly says so.
- Commit messages are in Polish: `<type>(<change-id>): <what changes>`.
- Pre-commit hooks run `eslint --fix` and `prettier --write` on staged files.
- CI (`.github/workflows/ci.yml`, push/PR to `master`) runs sync, lint, `astro check`, the unit tests, build, the RLS test, the smoke test and the browser tests; run them locally before a PR. A push to `master` also applies new migrations to the production database before deploying, so keep migrations additive.

<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — Moduł 3, Lekcja 4 (testy E2E)

**W przypadku testów E2E używaj dwóch umiejętności M3L4 w tej kolejności:**

1. **`/10x-e2e-setup`** — jednorazowa konfiguracja: konfiguracja Playwright (`webServer`,
   projekt uwierzytelniania `setup`, `storageState`), zielony test seed oraz `context/foundation/test-stack.md`.
2. **`/10x-e2e`** — pętla dla każdego ryzyka: ryzyko → eksploracja uruchomionej aplikacji za pomocą
   `playwright-cli` → generowanie → przegląd względem pięciu antywzorców → ponowne zapytanie po nazwie → weryfikacja poprzez celowe wprowadzenie błędu.

Katalogi `references/` umiejętności zawierają pełne reguły, antywzorce, wzorzec seed oraz
szablon promptu.

Kilka twardych zasad obowiązujących jeszcze przed wywołaniem umiejętności:

- **Lokatory:** najpierw `getByRole` / `getByLabel` / `getByText`; `getByTestId`
  tylko wtedy, gdy atrybuty dostępności są niejednoznaczne. Nigdy selektory CSS, XPath
  ani struktura DOM.
- **Nigdy `page.waitForTimeout()`.** Czekaj na stan: `toBeVisible()`,
  `waitForURL()`, `waitForResponse()`.
- **Niezależność testów + czyszczenie.** Każdy test uruchamia się samodzielnie — własna konfiguracja,
  akcja, asercja i czyszczenie; unikalne identyfikatory (sufiks timestamp), aby równoległe uruchomienia
  i ponowne uruchomienia nie kolidowały.

Dwie granice, które należy jasno rozróżniać:

- **DOM (snapshot) jest domyślny.** Vision (`--caps=vision`) stanowi uzupełnienie dla
  ryzyk wyłącznie wizualnych (układ, z-index, animacja); do regresji pikselowych preferuj
  deterministyczne narzędzia (`toHaveScreenshot`, Argos, Lost Pixel). Wybór/koszt modelu VLM
  to temat debugowania (Lekcja 5), a nie testowania.
- **Czerwony test jest sygnałem, a nie obowiązkiem.** Zmieniony selektor → zaktualizuj
  lokator w sprawdzonym diffie. Zmienione zachowanie biznesowe → test wykrył
  błąd; nigdy nie edytuj asercji, aby je dopasować. Naprawianie nieudanych testów to Lekcja 5.

<!-- END @przeprogramowani/10x-cli -->
