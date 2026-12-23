# Repository Guidelines

home-tournament: a round-robin tournament web app for organizers. Astro 7 SSR on Cloudflare Workers, React 19 islands, Tailwind 4, shadcn/ui, Supabase auth and Postgres. Requirements: @context/foundation/prd.md (Polish, source of truth). Stack rationale: @context/foundation/tech-stack.md.

## Hard rules

- Enforce data isolation in Postgres RLS: enable RLS on every new table with per-operation policies scoped to the owning organizer. A request for another organizer's tournament (page or API) must return "not found" and never reveal that it exists.
- Add every new organizer-only page to `PROTECTED_ROUTES` in `src/middleware.ts`. Today it lists only `/dashboard`.
- Secrets go only in `.env` and `.dev.vars`.
- Never write under `context/archive/`.
- Edit this file only outside the `@przeprogramowani/10x-cli` BEGIN/END markers; the CLI rewrites that block on sync.

## Commands

- `npm run dev`: dev server on http://localhost:4321 (workerd). It detaches immediately; manage it with `npx astro dev status | logs | stop`.
- `npm run lint` / `npx astro check`: type-checked ESLint and type check. Run `npx astro sync` first after changing the env schema.
- `npm run build` / `npm run preview`: production build and its preview.
- `npm run smoke`: auth-flow smoke test against a running server (`BASE_URL`, default `http://localhost:4321`).
  - Never ask the user for a smoke-test email or use a personal one; the app sends no emails. Locally the script generates it. Against production, run `BASE_URL=https://home-tournament.jakubwosiak99.workers.dev SMOKE_EMAIL=smoke@home-tournament.jakubwosiak99.workers.dev npm run smoke` (hosted Supabase rejects `example.com`; the script adds a unique tag per run). Each run leaves a `smoke+smoke-<timestamp>@…` account in Supabase; tell the user so they can delete it.

## Testing

No unit-test runner is configured; `scripts/smoke.mjs` is the only automated test. Keep domain logic (schedule generation, standings with the PRD tie-break order) as pure functions in `src/lib/services/`, testable without Astro or Supabase.

## Configuration

- `SUPABASE_URL` and `SUPABASE_KEY` are optional server secrets (@astro.config.mjs). Without them the app runs with auth disabled and shows the "Supabase nie jest skonfigurowany" banner (`src/lib/config-status.ts`). Write them to both `.env` and `.dev.vars`, then restart the dev server.
- Local Supabase: `npx supabase start` (Docker). `npx supabase status -o env` gives `API_URL` → `SUPABASE_URL` and `ANON_KEY` → `SUPABASE_KEY`.
- `package.json` pins `allowScripts` to exact esbuild/workerd versions; after upgrading them, re-approve with `npm install-scripts approve <pkg>`. `overrides.cross-spawn` patches an eslint dependency.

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
- CI (@.github/workflows/ci.yml, push/PR to `master`) runs sync, lint, `astro check`, build and the smoke test; run them locally before a PR.

<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — Moduł 2, Lekcja 1

Przejdź od konfiguracji sprintu zerowego do orkiestracji projektu za pomocą **łańcucha roadmapy**:

```
(Module 1 foundation docs) -> /10x-roadmap -> backlog-ready roadmap items
```

`/10x-roadmap` jest tematem lekcji. `/10x-new` zostaje celowo wprowadzone w Module 2, Lesson 2, gdy wybrany element roadmapy staje się folderem zmiany implementacyjnej.

### Router zadań — od czego zacząć

| Skill                                                                                                                   | Użyj, gdy                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Roadmap (temat lekcji)**                                                                                              |                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `/10x-roadmap`                                                                                                          | Masz `context/foundation/prd.md` oraz przygotowaną bazę projektu i potrzebujesz roadmapy MVP o priorytecie pionowych przekrojów. Skill odczytuje PRD, analizuje bazę kodu, wykorzystuje dostępne dokumenty podstawowe, takie jak `tech-stack.md`, `infrastructure.md` i `deploy-plan.md`, a następnie zapisuje `context/foundation/roadmap.md`. Użyj go PRZED utworzeniem folderów dla poszczególnych zmian lub planów implementacji. |
| **W razie potrzeby uruchom ponownie etap wcześniejszy**                                                                 |                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `/10x-shape` / `/10x-prd` / `/10x-tech-stack-selector` / `/10x-bootstrapper` / `/10x-agents-md` / `/10x-infra-research` | Zestawione z Module 1, aby kontrakty podstawowe można było poprawić przed ustaleniem kolejności roadmapy. Jeśli generowanie roadmapy ujawni lukę w PRD, popraw PRD, zanim uznasz backlog za gotowy.                                                                                                                                                                                                                                   |

### Jak łańcuch przekazuje pracę dalej

- `/10x-roadmap` łączy produkt z implementacją. Nie wybiera frameworków, nie projektuje schematów ani nie tworzy planu implementacji dla pojedynczej zmiany.
- Wynikiem jest `context/foundation/roadmap.md`: uporządkowane kamienie milowe, pionowe przekroje, ograniczone fundamenty, zależności, niewiadome, ryzyka oraz pola przekazania do backlogu.
- Elementy roadmapy powinny otrzymywać stabilne, czytelne dla ludzi identyfikatory w narzędziach backlogu. Rzeczywisty folder `context/changes/<change-id>/` zostanie utworzony w Lekcji 2 za pomocą `/10x-new`.

### Granice roadmapy

- Domyślnie stosuj pionowe przekroje: widoczne dla użytkownika rezultaty obejmujące UI, dane, logikę biznesową i integracje.
- Praca horyzontalna jest dozwolona tylko jako ograniczony element umożliwiający realizację, który wskazuje docelowy pionowy kamień milowy, jaki odblokowuje.
- Unikaj osieroconej pracy horyzontalnej, takiej jak „zbuduj całą bazę danych”, „zbuduj wszystkie endpointy API” lub „zaprojektuj cały UI” przed pierwszym przepływem widocznym dla użytkownika.
- Roadmapa nie jest estymacją kalendarzową. Nie wymyślaj dat, punktów historyjek ani prędkości sprintu, chyba że użytkownik wyraźnie poprosi o osobny artefakt planowania.

### Ścieżki podstawowe używane przez tę lekcję

- `context/foundation/prd.md` — dane wejściowe
- `context/foundation/tech-stack.md` — opcjonalne dane wejściowe
- `context/foundation/infrastructure.md` — opcjonalne dane wejściowe
- `context/deployment/deploy-plan.md` — opcjonalne dane wejściowe
- `context/foundation/roadmap.md` — dane wyjściowe
- `context/foundation/lessons.md` — powtarzające się reguły i pułapki
- `docs/reference/contract-surfaces.md` — rejestr nazw krytycznych dla działania

Skills nie mogą zapisywać do `context/archive/`. Zarchiwizowane zmiany są niezmienne; jeśli rozwiązana ścieżka docelowa zaczyna się od `context/archive/`, przerwij z komunikatem: „This change is archived. Open a new change with `/10x-new` instead.”

<!-- END @przeprogramowani/10x-cli -->
