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
- `npm run test:rls`: account isolation test, straight against the local database (needs `SUPABASE_URL` and `SUPABASE_KEY` of the local Supabase in the environment; see README). Extend it for every new table.
- `npm run check:migrations -- origin/master`: checks that committed migrations from `master` are unchanged and new ones have later timestamps. Never edit, rename or delete a migration that is on `master`, also in a revert. Only a migration that failed in production and was never applied may be edited; see README, "Deployment".
- `npm run smoke`: auth and tournament smoke test against a running server (`BASE_URL`, default `http://localhost:4321`).
  - Never ask the user for a smoke-test email or use a personal one; the app sends no emails. Locally the script generates it. Against production, run `BASE_URL=https://home-tournament.jakubwosiak99.workers.dev SMOKE_EMAIL=smoke@home-tournament.jakubwosiak99.workers.dev npm run smoke` (hosted Supabase rejects `example.com`; the script adds a unique tag per run). Each run leaves two accounts, `smoke+smoke-<timestamp>@…` and `smoke+smoke-<timestamp>-b@…`, and one tournament in Supabase; tell the user so they can delete the accounts (the tournament goes with its owner).

## Testing

No unit-test runner is configured; the automated tests are `scripts/rls.mjs` (database) and `scripts/smoke.mjs` (running app). Keep domain logic (schedule generation, standings with the PRD tie-break order) as pure functions in `src/lib/services/`, testable without Astro or Supabase.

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
- API routes: uppercase `GET`/`POST` exports, Zod input validation, `export const prerender = false`.
- Shared entity and DTO types go in `src/types.ts`; migrations in `supabase/migrations/YYYYMMDDHHmmss_short_description.sql`.
- Use absolute imports with `@` instead of `../../`

## Commits and PRs

- Commit convention: not defined yet (no history).
- Pre-commit hooks run `eslint --fix` and `prettier --write` on staged files.
- CI (@.github/workflows/ci.yml, push/PR to `master`) runs sync, lint, `astro check`, build, the RLS test and the smoke test; run them locally before a PR. A push to `master` also applies new migrations to the production database before deploying, so keep migrations additive.

<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — Moduł 2, Lekcja 3

Przejrzyj kod wygenerowany przez AI przed scaleniem, korzystając z **łańcucha przeglądu implementacji**:

```
/10x-implement -> /10x-impl-review -> triage -> (/10x-lesson | fix | skip | disagree)
```

`/10x-impl-review` jest głównym tematem lekcji. Przegląd jest bramką jakości, a nie poleceniem naprawienia każdego znaleziska.

### Router zadań — od czego zacząć

| Umiejętność                             | Użyj jej, gdy                                                                                                                                                                                                                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Przegląd kodu (główny temat lekcji)** |                                                                                                                                                                                                                                                                                  |
| `/10x-impl-review <change-id>`          | Zaimplementowano kod i chcesz przeprowadzić ustrukturyzowany przegląd przed scaleniem. Umiejętność sprawdza zgodność z planem, dyscyplinę zakresu, bezpieczeństwo i jakość, architekturę, spójność wzorców oraz kryteria sukcesu, a następnie przedstawia ustalenia do selekcji. |
| **Wynik powtarzającej się lekcji**      |                                                                                                                                                                                                                                                                                  |
| `/10x-lesson`                           | Ustalenie ujawnia powtarzającą się regułę projektu lub wzorzec błędów agenta. Zapisz je w `context/foundation/lessons.md` zamiast traktować je jako jednorazową notatkę.                                                                                                         |

### Dyscyplina selekcji

- Dotkliwość określa, jak poważne jest ustalenie. Wpływ określa, jak duże znaczenie ma teraz decyzja.
- Prawidłowe wyniki: napraw teraz, napraw inaczej, pomiń, zaakceptuj jako ryzyko, zapisz jako powtarzającą się regułę (`/10x-lesson`), nie zgódź się.
- Naprawiaj krytyczne ustalenia. Nie poświęcaj godzin na obserwacje o niskim wpływie tylko dlatego, że agent je znalazł.
- Świadome pomijanie ustaleń o niskim wpływie jest prawidłowym wynikiem przeglądu, a nie zaniedbaniem.
- Jeśli nie zgadzasz się z ustaleniem, zapisz dlaczego. Błędne rozumowanie agenta również jest sygnałem.

### Granice przeglądu

- Ta lekcja dotyczy przeglądu zaimplementowanego kodu. Nie tworzy planu, nie wykonuje nowych faz ani nie uczy przeglądu CI.
- Strategia testowania i bramki jakości zostaną wprowadzone w Module 3.
- Nie używaj `/10x-contract` jako wyniku selekcji w tej lekcji.

### Ścieżki używane przez tę lekcję

- `context/changes/<change-id>/plan.md` — oczekiwany kontrakt implementacji
- `context/changes/<change-id>/reviews/` — wynik przeglądu
- `context/foundation/lessons.md` — powtarzające się lekcje

Umiejętności nie mogą zapisywać do `context/archive/`. Zarchiwizowane zmiany są niezmienne; jeśli rozwiązana ścieżka docelowa zaczyna się od `context/archive/`, przerwij z komunikatem: "Ta zmiana jest zarchiwizowana. Zamiast tego otwórz nową zmianę za pomocą `/10x-new`."

<!-- END @przeprogramowani/10x-cli -->
