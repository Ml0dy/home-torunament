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

Technical functionality is built test-first (TDD). This overrides the course block below, which calls `/10x-tdd` optional.

- Applies to: domain logic, input validation, API contracts, database rules (constraints, RLS, functions) and every bug fix, which starts with a test that reproduces the bug.
- `/10x-plan` puts this work in its own phases, marks each phase `TDD` or `implement`, and names the first failing test of every `TDD` phase in one sentence. Run `TDD` phases with `/10x-tdd`, the rest with `/10x-implement`.
- Write the test, run it and see it fail for the right reason, and only then write the code. Expected values come from the PRD or examples worked out by hand, never from the code's output. If the PRD does not settle the expected result, ask.
- Not test-first: layout and styling, static markup, configuration, CI and documentation. If the code of a phase already exists, use `/10x-implement` and do not call it TDD.
- What to test and at which layer: `context/foundation/test-plan.md`.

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
- CI (@.github/workflows/ci.yml, push/PR to `master`) runs sync, lint, `astro check`, the schedule test, build, the RLS test and the smoke test; run them locally before a PR. A push to `master` also applies new migrations to the production database before deploying, so keep migrations additive.

<!-- BEGIN @przeprogramowani/10x-cli -->

## Zestaw narzędzi AI 10xDevs — Moduł 3, Lekcja 1

Rozpocznij Moduł 3 od stworzenia **trwałego, ukierunkowanego na ryzyko kontraktu jakości** przed napisaniem jakiegokolwiek testu — następnie prowadź każdą fazę wdrożenia przez standardowy łańcuch zmian.

```
PRD + roadmap + archive
        │
        ▼
   /10x-test-plan  ──►  context/foundation/test-plan.md  (strategia §1–§5 zamrożona + cookbook §6 się rozwija)
        │
        ▼  (jedna faza wdrożenia naraz, /clear między przekazaniami)
   /10x-new ──► /10x-research ──► /10x-plan ──► /10x-implement
```

`/10x-test-plan` to **stanowy orkiestrator**, a nie generator jednorazowy. Przy pierwszym uruchomieniu zapisuje etapowe wdrożenie do `context/foundation/test-plan.md`. Przy każdym kolejnym uruchomieniu ponownie wyprowadza stan z artefaktów na dysku i prezentuje następne przekazanie. Lekcja skupia się na **strategii i sekwencjonowaniu wdrożenia, a nie konfiguracji**. Hooki, serwery MCP i CI YAML są konfigurowane w późniejszych lekcjach tego modułu.

### Router zadań — od czego zacząć

| Umiejętność                                          | Użyj, gdy                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Strategia jakości jako plik reguł (temat lekcji)** |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `/10x-test-plan`                                     | Masz PRD (a najlepiej także roadmapę i kilka zarchiwizowanych fragmentów) i zaraz napiszesz pierwsze testy projektu albo zauważyłeś, że testy generowane przez AI trafiają w helpery, podczas gdy krytyczne przepływy pozostają niepokryte. Pierwsze wywołanie uruchamia discovery (PRD + roadmap + archive + skan hot spotów), 5-pytaniowy wywiad z użytkownikiem oraz etap syntezy z obowiązkową kontrolą challengera, a następnie zapisuje `test-plan.md` w `context/foundation/` z mapą ryzyk (5–7 scenariuszy awarii), tabelą etapowego wdrożenia, tabelą stosu, tabelą bramek jakości, sekcją cookbook (`§6`, uzupełnianą w miarę dostarczania faz) oraz sekcją negatywnej przestrzeni (czego celowo nie testujemy). Kolejne wywołania przesuwają wdrożenie o jedno przekazanie naraz. |
| `/10x-test-plan --status`                            | `test-plan.md` już istnieje i chcesz uzyskać zwięzły obraz stanu wdrożenia — które fazy mają status `not started`, `change opened`, `researched`, `planned`, `implementing` lub `complete`, oraz jaka jest następna akcja. Nie wykonuje pracy; można bezpiecznie uruchomić w dowolnym momencie.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `/10x-test-plan --refresh`                           | `test-plan.md` już istnieje i wystąpiło jedno z następujących: nowe ryzyko z top 3 pojawiło się w roadmapie lub archive, data `checked:` narzędzia jest starsza niż trzy miesiące, stos technologiczny projektu się zmienił albo negatywna przestrzeń §7 nie odpowiada już temu, co uważa zespół. Otwiera nowy folder zmiany `test-plan-refresh-<YYYY-MM-DD>` zamiast edytować przewodnik w miejscu.                                                                                                                                                                                                                                                                                                                                                                                         |

### Łańcuch wdrożenia — co dzieje się po zapisaniu przewodnika

Tabela §3 _Phased Rollout_ przewodnika jest stanem orkiestratora. Dla każdego wiersza, który nie ma statusu `complete`, orkiestrator wybiera następne przekazanie na podstawie istniejących artefaktów w `context/changes/<change-id>/`:

| Stan na dysku                                       | Następne przekazanie                                                                 | Status przechodzi na        |
| --------------------------------------------------- | ------------------------------------------------------------------------------------ | --------------------------- |
| brak folderu zmiany                                 | `/10x-new <change-id>`                                                               | `change opened`             |
| tylko `change.md`                                   | `/10x-research` (z opisem ryzyk do zweryfikowania)                                   | `researched`                |
| `+ research.md`                                     | `/10x-plan` (z ograniczeniami cost × signal + aktualizacji cookbooka)                | `planned`                   |
| `+ plan.md` z oczekującymi elementami `## Progress` | `/10x-implement <change-id> phase <N>`                                               | `implementing` / `complete` |
| `+ plan.md` w pełni `[x]`                           | Oznacz wiersz §3 jako `complete`; przejdź w pętli do następnego oczekującego wiersza | —                           |

Każde przekazanie jest punktem **STOP**. Orkiestrator kopiuje następne polecenie do schowka, prosi użytkownika o wykonanie `/clear` i uruchomienie go, a następnie kończy działanie. Ponownie wywołaj `/10x-test-plan` (bez argumentów), aby przejść dalej.

### Reguły priorytetyzacji zorientowanej na ryzyko

- Ryzyka to **scenariusze awarii w kategoriach użytkownika / biznesu**, a nie nazwy testów. „Wylogowany użytkownik uzyskuje dostęp do płatnej treści przez nieaktualny token” to ryzyko; „przetestuj formularz logowania” nim nie jest.
- Od 5 do 7 ryzyk. Mniej jest zbyt ogólne; więcej czyni priorytetyzację bezużyteczną.
- Wpływ i prawdopodobieństwo są ocenami użytkownika/biznesu, a nie złożoności technicznej.
- Każde ryzyko ma źródło: sekcję PRD, zarchiwizowany fragment, wpis roadmapy, pytanie z wywiadu Fazie 2, katalog hot spotu z liczbą zmian lub ograniczenie stosu technologicznego. Żadnych wymyślonych ryzyk.
- **Sygnał, nie wiedza.** §2 cytuje _dowody, które podniosły ryzyko_, nigdy plik jako „miejsce, gdzie występuje awaria”. Kotwice file:line, nazwy funkcji, nazwy schematów i nazwy modułów są zabronione w §2 — należą do wyniku `/10x-research`, tworzonego dla każdej fazy wdrożenia względem aktualnego kodu. Plan jest specyfikacją QA; nie jest audytem kodu.
- Pokrycie nie jest metryką. Metryką jest **pokrycie ryzyka**.

### Reguły mapowania dwuwarstwowego

- Najpierw warstwa klasyczna: wygrywa najtańszy test dający rzeczywisty sygnał. Awansuj do e2e tylko wtedy, gdy żadna tańsza warstwa nie pokrywa ryzyka.
- Następnie warstwa AI-native i tylko tam, gdzie dodaje sygnał, którego klasyczne testy nie dostarczają tanio.
- Każdy wiersz AI-native ma linię **„When NOT to use”**. Jeśli nie potrafisz jej napisać, usuń wiersz.
- Każda nazwa narzędzia zawiera datę `checked: <YYYY-MM-DD>`. Nazwy narzędzi są przykładami kategorii, a nie rekomendacjami.
- Obie warstwy muszą być niepuste w końcowym przewodniku, jeśli projekt ich wymaga. Tylko klasyczna warstwa to plan z 2020 roku; tylko AI-native to hype. Fazy AI-native nie są obowiązkowe — uwzględniaj je tylko wtedy, gdy brief uzasadnił je w ramach cost × signal.

### Reguły bramek jakości

- Wymagane bramki (lint, typecheck, unit+integration, e2e dla krytycznych przepływów) muszą mapować się na rzeczywiste kroki CI. Jeśli wymagana bramka nie jest jeszcze podłączona, oznacz ją jako `required after §3 Phase <N>` i pozwól wskazanej fazie wdrożenia ją podłączyć.
- Hook po edycji jest **zalecany lokalnie**, a nie substytutem CI.
- Multimodalny przegląd wizualny jest **selektywny**, stosowany do 1–3 krytycznych ekranów, a nie do każdej strony.
- Zapasowe rozwiązanie oparte na wizji (Anthropic Computer Use lub OpenAI CUA) jest zarezerwowane dla powierzchni niedostępnych przez DOM; kosztowne na akcję.

### Wzorce cookbooka (§6) — uzupełniane z czasem

`test-plan.md` jest zarówno etapową strategią, jak i **rosnącym cookbookiem**. §6 zaczyna się od placeholderów (`TBD — see §3 Phase <N>`) i jest uzupełniany stopniowo — plan każdej fazy wdrożenia kończy się podfazą aktualizującą odpowiedni wpis §6 (lokalizacja, nazewnictwo, test referencyjny, polecenie uruchomienia). Po ukończeniu Modułu 3 §6 staje się kanoniczną odpowiedzią na pytanie „jak dodać test dla X w tym projekcie?” — i jest tym, co `/10x-tdd` odczytuje w Lekcji 2.

### Granice lekcji

- Nie pisz kodu testów. To temat Lekcji 2 (`/10x-tdd` i tworzenie testów jednostkowych).
- Nie konfiguruj hooków, cyklu życia hooków ani hooków debugowania. To temat Lekcji 3.
- Nie konfiguruj serwerów MCP, Playwright API, kodu e2e ani kodu scenariuszy multimodalnych. To temat Lekcji 4.
- Nie uruchamiaj przepływu bug-to-fix-to-regression-test. To temat Lekcji 5.
- Nie twórz od podstaw potoków CI/CD ani nie pisz GitHub Actions YAML. Przewodnik wskazuje bramki; konfiguracja należy do Modułu 1 Lekcji 5 i Modułu 2 Lekcji 5.
- Nie porównuj modeli multimodalnych. Cytuj kryteria (cost, latency, agent-friendliness), nigdy ranking.
- Nie czytaj codebase w celu zdobywania wiedzy (grafy wywołań, schematy, „który plik odpowiada za tę awarię”). To zadanie `/10x-research`, wykonywane dla każdej fazy wdrożenia.

### Ścieżki używane przez tę lekcję

- `context/foundation/test-plan.md` — kontrakt jakości tworzony i utrzymywany przez `/10x-test-plan`
- `context/foundation/prd.md` — główne źródło ryzyk
- `context/foundation/roadmap.md` — ważenie prawdopodobieństwa
- `context/foundation/tech-stack.md` — dane wejściowe stosu (gdy obecne)
- `context/archive/<change-id>/plan.md` — zaimplementowana powierzchnia ryzyka
- `context/changes/<change-id>/` — folder zmiany dla każdej fazy wdrożenia (po jednym na wiersz w §3)

<!-- END @przeprogramowani/10x-cli -->
