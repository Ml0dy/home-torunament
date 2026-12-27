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
- `npm run test:unit`: every `scripts/*.test.mjs` (`node --test`, no database or server): schedule rules for 3 to 16 players, the standings with the PRD tie-break order, the result rules, saving, correcting and clearing a result, the open result forms, the schema comparison and the agent hooks. A new file with that name is picked up by the hooks and CI on its own.
- `npm run test:rls`: account isolation test, straight against the local database (needs `SUPABASE_URL`, `SUPABASE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` of the local Supabase in the environment; see README). Extend it for every new table.
- `npm run check:migrations -- origin/master`: checks that committed migrations from `master` are unchanged and new ones have later timestamps. Never edit, rename or delete a migration that is on `master`, also in a revert. Only a migration that failed in production and was never applied may be edited; see README, "Deployment".
- `npm run smoke`: auth and tournament smoke test, including saving, correcting and clearing a result, against a running server (`BASE_URL`, default `http://localhost:4321`).
  - Never ask the user for a smoke-test email or use a personal one; the app sends no emails. Locally the script generates it. Against production, run `BASE_URL=https://home-tournament.jakubwosiak99.workers.dev SMOKE_EMAIL=smoke@home-tournament.jakubwosiak99.workers.dev npm run smoke` (hosted Supabase rejects `example.com`; the script adds a unique tag per run). Each run leaves two accounts, `smoke+smoke-<timestamp>@…` and `smoke+smoke-<timestamp>-b@…`, and one tournament in Supabase; tell the user so they can delete the accounts (the tournament goes with its owner).

## Testing

The automated tests are `scripts/schedule.test.mjs`, `scripts/standings.test.mjs`, `scripts/result-rules.test.mjs` and `scripts/result-drafts.test.mjs` (pure logic), `scripts/results.test.mjs` (result service with an in-memory client), `scripts/rls.mjs` (database) and `scripts/smoke.mjs` (running app). Keep domain logic (schedule generation, standings with the PRD tie-break order) as pure functions in `src/lib/services/`, testable without Astro or Supabase, and test it with Node's built-in runner (`node --test`), which loads the TypeScript file directly. Such a file may import only types through `@/`.

Technical functionality is built test-first (TDD). This overrides the course block below, which calls `/10x-tdd` optional.

- Applies to: domain logic, input validation, API contracts, database rules (constraints, RLS, functions) and every bug fix, which starts with a test that reproduces the bug.
- `/10x-plan` puts this work in its own phases, marks each phase `TDD` or `implement`, and names the first failing test of every `TDD` phase in one sentence. Run `TDD` phases with `/10x-tdd`, the rest with `/10x-implement`.
- Write the test, run it and see it fail for the right reason, and only then write the code. Expected values come from the PRD or examples worked out by hand, never from the code's output. If the PRD does not settle the expected result, ask.
- Not test-first: layout and styling, static markup, configuration, CI and documentation. If the code of a phase already exists, use `/10x-implement` and do not call it TDD.
- What to test and at which layer: `context/foundation/test-plan.md`.

Agent hooks (`.claude/settings.json` → `.claude/hooks/check.mjs`) report problems back to you: after each Write/Edit, lint of that file and the unit tests that import it; at the end of a turn, lint of all changed files, all unit tests and `astro check`. A red test in the RED step of TDD is expected, so say so instead of hurrying the code. The hooks do not cover the database, the running app or the browser: run `test:rls` and `smoke` yourself.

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
- Every new or changed view follows `context/foundation/design.md` (gray surfaces, green accent, Barlow fonts): colors only through the role tokens in `src/styles/global.css`, never palette classes or hex values.
- ESLint rejects palette classes, hex values and sizes like `p-[13px]` in `src/**/*.{astro,tsx}`. It does not see `<style>` blocks, so do not put colors there. The rule (`designConfig` in `eslint.config.js`) has no exceptions; never add one.
- Check `src/components/ui/` before creating a component; add a missing one with `npx shadcn add <name>`, then import `cn` from `@/lib/utils` and drop the `cn` package if the generator added it. In Astro files use `buttonVariants()` on a native `<button>` or `<a>` instead of `<Button>`, because Astro wraps children of React components in an extra element.
- `/dev/ui` (dev server only, `src/dev/ui.astro`) shows the components in every state. Add new shared components and states there.
- API routes: uppercase `GET`/`POST` exports, Zod input validation, `export const prerender = false`.
- Shared entity and DTO types go in `src/types.ts`; migrations in `supabase/migrations/YYYYMMDDHHmmss_short_description.sql`.
- Use absolute imports with `@` instead of `../../`

## Commits and PRs

- Two sessions work in parallel in separate worktrees. Before any branch, commit, sync, PR or merge follow `context/foundation/git-workflow.md`: stay in your own folder, branch and files, sync with `git merge origin/master` (never rebase or force-push), and merge only when the user explicitly says so.
- Commit messages are in Polish: `<type>(<change-id>): <what changes>`.
- Pre-commit hooks run `eslint --fix` and `prettier --write` on staged files.
- CI (@.github/workflows/ci.yml, push/PR to `master`) runs sync, lint, `astro check`, the unit tests, build, the RLS test and the smoke test; run them locally before a PR. A push to `master` also applies new migrations to the production database before deploying, so keep migrations additive.

<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs - Moduł 3, Lekcja 3 (10xDevs 4.0 Hooks)

Traktuj hook jako **bramkę jakości uruchamianą przez harness dla agenta**, a nie skrypt, który według ciebie agent zauważy. Hooki działają poza modelem, więc przetrwają kompresję kontekstu i zapomniane instrukcje — ale tylko hook, którego sygnał faktycznie dociera do agenta, zamyka pętlę:

```
test-plan.md "Quality Gates" -> pick the moment per gate -> /10x-configure-hook -> prove with sample JSON -> watch the agent fix a deliberate error
```

### Router zadań - Od czego zacząć

| Umiejętność                                                      | Użyj jej, gdy                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/10x-configure-hook`                                            | Przekształcasz bramki z `context/foundation/test-plan.md` w hooki agenta, naprawiasz hooki, które się uruchamiają, ale agent nigdy nie reaguje, albo audytujesz istniejącą konfigurację hooków. Wykrywa harness na podstawie repozytorium i zawiera datowane referencje dla każdego harness. |
| `/10x-test-plan --status`                                        | Odczytujesz aktualne bramki i stan wdrożenia. Zmiana tego, które bramki istnieją, należy do Lekcji 1, nie tutaj.                                                                                                                                                                             |
| `/10x-new` -> `/10x-research` -> `/10x-plan` -> `/10x-implement` | Hook ujawnił awarię, której agent nie może naprawić trywialną korektą (błędna logika biznesowa, niestabilna integracja). Otwórz zmianę zamiast zapętlać hook.                                                                                                                                |

### Cykl życia hooka

1. **Wyzwalacz** — zdarzenie w harness: narzędzie zakończyło edycję pliku, agent zaraz zakończy swoją turę.
2. **Matcher** — zawęża, na które wywołania narzędzi lub pliki reaguje hook. Nie każdy harness obsługuje matchery w ten sam sposób.
3. **Handler** — zwykle polecenie powłoki lub skrypt, który odczytuje ładunek zdarzenia jako JSON ze standardowego wejścia.
4. **Sygnał** — co zwraca hook. Kod wyjścia, stderr, stdout i pola JSON oznaczają różne rzeczy w różnych harness, a tylko jeden kanał na zdarzenie faktycznie dociera do agenta. **Kanał sygnału różni się zależnie od harness — przed napisaniem lub przeglądem hooka sprawdź referencje umiejętności.**

Hook, który się uruchamia, ale wysyła komunikat niewłaściwym kanałem, jest najczęstszą awarią: użytkownik widzi „hook error”, agent nie widzi niczego i kontynuuje.

### Momenty i warstwy

Im wolniejsza kontrola, tym rzadszy moment:

| Moment                             | Typowe kontrole                                                                   | Dociera do agenta?              |
| ---------------------------------- | --------------------------------------------------------------------------------- | ------------------------------- |
| Przy każdej edycji                 | Lint/formatowanie **tylko edytowanego pliku**; powiązane testy, jeśli są szybkie  | Tak, w trakcie pracy            |
| Koniec tury (Stop lub odpowiednik) | Lint + testy dla każdego pliku zmienionego w tej turze, typecheck całego projektu | Tak, zanim agent przekaże wynik |
| Pre-commit (git)                   | Lint + testy dla plików w stagingu; wyłapuje edycje wykonane bez agenta           | Nie — blokuje commit            |
| Pre-push (git)                     | Cięższe zestawy, e2e uruchamiane lokalnie                                         | Nie — blokuje push              |
| CI                                 | Integracja, współdzielony stan, infrastruktura niedostępna lokalnie               | Nie — feedback dla PR           |

Lokalne warstwy nie zastępują CI; każda z nich oszczędza jeden cykl zwrotny CI. Zacznij od jednego hooka lint przy każdej edycji i jednego typechecka na koniec tury, a następnie dodawaj warstwy, gdy zobaczysz, co się przedostaje.

### Kontrakt

- Odczytaj bramki z sekcji „Quality Gates” w `context/foundation/test-plan.md` (według tytułu, nie numeru sekcji). Bramka, którą plan wyraźnie odkłada, pozostaje odłożona, chyba że użytkownik to zmieni — cytuj odroczenie, gdy pytasz.
- Hooki przy każdej edycji sprawdzają tylko edytowany plik. Nigdy nie uruchamiaj `--fix` ani lintera dla całego projektu przy każdej edycji.
- Hooki końca tury, które mogą odesłać agenta z powrotem, muszą zatrzymać się po jednej próbie ponowienia (flaga harness „already continued” lub odpowiednik), aby nienaprawialny błąd nie tworzył pętli.
- Hooki przy każdej edycji widzą tylko narzędzia edycji harness; plik nadpisany za pomocą polecenia powłoki je omija. Hook końca tury ponownie sprawdza każdy plik zmieniony w tej turze (`git diff`), więc stanowi zabezpieczenie dla tych edycji.
- Limity czasu są zwykle podawane w **sekundach**. Sprawdź jednostkę przed skopiowaniem liczby.
- Udowodnij działanie każdego hooka, zanim mu zaufasz: uruchom skrypt z przykładowym ładunkiem na celowo uszkodzonym pliku i na czystym, a następnie cofnij błąd.
- Nigdy nie nadpisuj po cichu istniejącej konfiguracji hooków. Przeprowadź audyt, nazwij defekty, scal i pokaż diff.

### Granice lekcji

- Nie zmieniaj strategii ryzyka ani definicji bramek — to Lekcja 1 (`/10x-test-plan`).
- Nie pisz tutaj nowych testów — hooki uruchamiają tylko testy utworzone w Lekcji 2.
- Nie pisz scenariuszy E2E ani weryfikacji w przeglądarce — to Lekcja 4.
- Nie twórz potoków CI ani nie instaluj bez pytania menedżerów git-hooków; rekomenduj bramki pre-commit/pre-push i pozwól użytkownikowi zdecydować.

<!-- END @przeprogramowani/10x-cli -->
