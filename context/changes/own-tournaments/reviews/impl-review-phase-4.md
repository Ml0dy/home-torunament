<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Własne turnieje (S-01), faza 4: Migracje w pipeline

- **Plan**: context/changes/own-tournaments/plan.md
- **Scope**: Phase 4 of 4 (stan na `master` @ 2740860, razem z poprawkami po pierwszym przeglądzie)
- **Reviewed phases**: 4
- **Date**: 2026-12-23
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 5 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

## Success criteria

- 4.1: run 51450152629 (PR #13) zielony razem z testem izolacji.
- 4.2: run 51451743184 zielony po ponowieniu, migracja nałożona; run 51455896957 zielony, baza aktualna.
- 4.3: smoke test na produkcji przeszedł w drugim przebiegu po wdrożeniu; w tym przeglądzie go nie powtarzano, żeby nie tworzyć kolejnych kont.
- 4.4–4.6: 4.4 i 4.6 potwierdził użytkownik, PR #13 zmergował sam.
- Powtórzone lokalnie: lint, `astro check`, build, `test:rls`, `check:migrations`, smoke. Wszystkie przeszły.

## Findings

### F1 — Starszy commit może nadpisać nowszą wersję na produkcji

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/ci.yml:71
- **Detail**: `concurrency` w jobie `deploy` nie dopuszcza dwóch wdrożeń naraz, ale nie pilnuje kolejności i nic nie sprawdza, czy commit jest nadal najnowszy na `master`. Ponowienie starego nieudanego runu, które zaleca deploy-plan.md:63, albo dwa szybkie merge'e mogą wdrożyć starszy kod po nowszym. Jeśli nowszy merge nie dodał migracji, CI będzie zielone. Wniosek z kodu workflow, nieodtworzony na GitHubie.
- **Fix**: Przed migracjami przerwać `deploy`, gdy `GITHUB_SHA` nie jest czubkiem `master`; kolejkować całe runy po pushu do `master`; w deploy-plan.md dopisać, że ponawia się tylko najnowszy run.
  - Strength: Chroni oba przypadki, także ręczne ponowienie.
  - Tradeoff: Drugi z dwóch szybkich merge'y czeka na cały pierwszy run.
  - Confidence: HIGH — zachowanie `concurrency` i ponowień jest udokumentowane.
  - Blind spot: Działanie kolejki potwierdzą dopiero prawdziwe runy.
- **Decision**: FIXED — kolejka runów `master` na poziomie workflow, krok „Stop if master has a newer commit” i dopisek w deploy-plan.md

### F2 — Kontrolę migracji można ominąć, a edycja przejdzie niezauważona

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/ci.yml:19
- **Detail**: Kontrola działa tylko na PR-ach, a `master` nie ma ochrony ani reguł (sprawdzone przez API). Po bezpośrednim pushu lub merge'u czerwonego PR-a edycja nałożonej migracji daje zielone CI: smoke buduje świeżą bazę z nowego pliku, a `db push` porównuje tylko numery wersji. Produkcja zostaje np. ze starą regułą RLS.
- **Fix**: Uruchamiać kontrolę także po pushu, względem `github.event.before`; dodatkowo użytkownik włącza na GitHubie regułę dla `master`: wymagany PR, zielone `ci` i `smoke`, aktualny branch.
  - Strength: Kontrola po pushu zatrzymuje `deploy`, a reguła nie dopuszcza do takiego merge'u.
  - Tradeoff: Koniec z bezpośrednim pushem do `master`, także dla commitów archiwizacji.
  - Confidence: HIGH — `deploy` już zależy od `ci`.
  - Blind spot: Nie sprawdzono, czy plan GitHuba tego repozytorium pozwala na reguły.
- **Decision**: FIXED (część w repozytorium) — kontrola także po pushu, względem ostatniego udanego wdrożenia zamiast `github.event.before`, bo kolejny push ukryłby zmianę. Regułę ochrony `master` włącza użytkownik na GitHubie

### F3 — Kontrola blokuje opisaną naprawę nieudanej migracji

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: scripts/check-migrations.mjs:38, context/deployment/deploy-plan.md:64
- **Detail**: deploy-plan.md każe poprawić SQL w tej samej migracji, jeśli nigdy nie została nałożona. Taki plik jest już na `master`, więc kontrola odrzuci PR i poradzi dodać nową migrację. To nie pomoże: `db push` najpierw znów uruchomi zepsuty plik. README i CLAUDE.md zakazują edycji bez wyjątku.
- **Fix**: Opisać jeden wyjątek w README, CLAUDE.md, deploy-plan.md i komunikacie skryptu: migrację, która według logu wdrożenia nigdy nie została nałożona, wolno poprawić, a użytkownik świadomie merguje PR mimo tej jednej czerwonej kontroli.
  - Strength: Usuwa sprzeczność bez furtki w skrypcie.
  - Tradeoff: Razem z F2 naprawa wymaga chwilowego ominięcia reguły i kontroli po pushu.
  - Confidence: MEDIUM — po wdrożeniu F2 potrzebny będzie jawny wyjątek w kontroli, nie sam opis.
  - Blind spot: Taka awaria jeszcze się nie zdarzyła.
- **Decision**: FIXED inaczej — zamiast merge'u z czerwoną kontrolą jawny znacznik `-- never applied: <URL runu>` w pliku migracji; działa też z regułą ochrony `master`

### F4 — Dokumentacja podaje zły skutek edycji migracji

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: README.md:191, scripts/check-migrations.mjs:1
- **Detail**: Według opisu `db push` odmówi po każdej takiej zmianie. Dotyczy to migracji usuniętych, przemianowanych i starszych, ale nie edytowanych.
- **Fix**: Dopisać, że edycja nałożonej migracji po cichu nie trafia na produkcję.
- **Decision**: FIXED

### F5 — Mylący komunikat, gdy branch jest za `master`

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/check-migrations.mjs:36
- **Detail**: Ponowienie CI na starszym PR-ze, po dodaniu migracji do `master`, zgłasza „was deleted or renamed”, choć PR jej nie ruszał.
- **Fix**: Dodać do komunikatu, że branch może być nieaktualny i trzeba go zaktualizować.
- **Decision**: FIXED

### F6 — Następna główna wersja Supabase CLI zatrzyma wdrożenia

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/ci.yml:87
- **Detail**: Log wdrożenia ostrzega, że `db push` bez `--linked` będzie domyślnie celował w lokalną bazę. Teraz działa, bo lockfile trzyma 2.122.0.
- **Fix**: Użyć `npx supabase db push --linked --yes`.
- **Decision**: FIXED

### F7 — Sekrety produkcyjne są dostępne spoza `master`

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/ci.yml:66
- **Detail**: Sekrety są na poziomie repozytorium, więc branch ze zmienionym ci.yml może ich użyć przed merge'em. Wymaga to prawa zapisu do repozytorium; forki sekretów nie dostają.
- **Fix**: Środowisko `production` na GitHubie ograniczone do `master`, przeniesione tam sekrety wdrożenia i `environment: production` w jobie `deploy`.
  - Strength: Merge staje się rzeczywistą granicą dostępu do produkcji.
  - Tradeoff: Użytkownik musi ponownie wpisać pięć sekretów.
  - Confidence: HIGH — standardowy mechanizm GitHuba.
  - Blind spot: Nie sprawdzono dostępności środowisk w planie GitHuba. Ryzyko jest małe, dopóki repozytorium ma jedną osobę.
- **Decision**: ACCEPTED — użytkownik zostawia ryzyko, dopóki repozytorium ma jedną osobę

### F8 — Nieaktualna lista sekretów w infrastructure.md

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/foundation/infrastructure.md:78
- **Detail**: Plik mówi, że GitHub Actions ma tylko dwa sekrety Cloudflare, a ma też trzy sekrety Supabase do migracji.
- **Fix**: Dopisać trzy sekrety Supabase.
- **Decision**: FIXED
