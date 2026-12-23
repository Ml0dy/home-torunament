<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Własne turnieje (S-01)

- **Plan**: context/changes/own-tournaments/plan.md
- **Scope**: Full plan (fazy 1–3 w całości; z fazy 4 tylko kod, bo jej kryteria wymagają PR-a i wdrożenia)
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-23
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Kryteria automatyczne faz 1–3 uruchomione ponownie: lint, astro check, build, test:rls i smoke przechodzą. Kroki ręczne 2.4, 2.5 i 3.3 potwierdził użytkownik.

## Findings

### F1 — Po „Wstecz” lista nie pokazuje nowego turnieju

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/dashboard.astro:96
- **Detail**: Odtworzone w przeglądarce: po utworzeniu turnieju i cofnięciu panel nadal pokazuje „Nie masz jeszcze turniejów” z aktywnym przyciskiem. Organizator może utworzyć duplikat, którego nie usunie przed S-06. Po wylogowaniu na wspólnym urządzeniu „Wstecz” może też pokazać poprzednią listę (nieodtworzone).
- **Fix**: Wysyłać `Cache-Control: private, no-store` dla chronionych tras w middleware i odświeżać panel, gdy `pageshow` ma `event.persisted`.
- **Decision**: FIXED — nagłówek `private, no-store` w middleware i odświeżenie po `event.persisted`; w przeglądarce lista po „Wstecz” pokazuje nowy turniej, a po wylogowaniu otwiera się logowanie.

### F2 — Wygasła sesja jest odświeżana dwa razy

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/pages/dashboard.astro:9, src/pages/tournaments/[id].astro:16, src/pages/api/tournaments/index.ts:8
- **Detail**: Middleware i strona tworzą osobnych klientów z tych samych ciasteczek żądania. Odtworzone: jedno wejście na panel z wygasłą sesją wysyła dwa odświeżenia. Oba się udały dzięki 10-sekundowej tolerancji Supabase. Gdy drugie zawiedzie, zalogowany użytkownik zobaczy błąd wczytywania lub zapisu (tego skutku nie odtworzono).
- **Fix**: Tworzyć klienta raz w middleware i przekazywać go przez `context.locals.supabase`.
  - Strength: Jedno odświeżenie na żądanie; kolejne wycinki kopiują poprawny wzorzec.
  - Tradeoff: Zmiana w middleware, env.d.ts i trzech plikach tras.
  - Confidence: HIGH — mechanizm potwierdzony w logach Supabase Auth.
  - Blind spot: Nie sprawdzono tolerancji ustawionej na produkcyjnym projekcie.
- **Decision**: FIXED — jeden klient w `context.locals.supabase`; wygasła sesja daje teraz jedno odświeżenie na wejście.

### F3 — Zmieniona historia migracji zatrzyma wdrożenia

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/ci.yml:81
- **Detail**: `supabase db push` odmawia pracy w dwóch sytuacjach: gdy scalony branch dodaje migrację starszą niż już nałożona oraz gdy „Revert” na GitHubie usunie plik nałożonej migracji. Baza i działająca wersja pozostają nienaruszone, ale kolejne wdrożenia stoją, a CI na PR-ze tego nie wykrywa. Komunikaty istnieją w CLI 2.122.0; samej sytuacji nie odtworzono.
- **Fix A ⭐ Recommended**: Krok CI na PR-ze, który wymaga, by migracje z `master` pozostały niezmienione, a nowe były od nich późniejsze, plus wpis w dokumentacji
  - Strength: Oba problemy widać przed merge'em.
  - Tradeoff: Krótki dodatkowy skrypt do utrzymania.
  - Confidence: HIGH — porównanie nazw plików, bez dostępu do produkcji.
  - Blind spot: Dwa PR-y zielone jednocześnie; drugi trzeba odświeżyć względem `master`.
- **Fix B**: Sam wpis w README i deploy-plan.md
  - Strength: Bez zmian w pipeline.
  - Tradeoff: Trzeba o tym pamiętać.
  - Confidence: MEDIUM — wystarcza przy pracy w pojedynkę, wycinek po wycinku.
  - Blind spot: Problem wychodzi dopiero przy wdrożeniu.
- **Decision**: FIXED (Fix A) — `scripts/check-migrations.mjs` w CI na PR-ze i wpisy w README, CLAUDE.md i deploy-plan.md; wykrywa migrację starszą, usuniętą i zmienioną.

### F4 — Zewnętrzna akcja instaluje narzędzie z dostępem do produkcyjnej bazy

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: .github/workflows/ci.yml:77
- **Detail**: `supabase/setup-cli@v1` to przesuwalny tag, a zainstalowany program dostaje token i hasło bazy. Ta sama wersja CLI jest już w package-lock.json z sumą kontrolną.
- **Fix**: W jobie `deploy` usunąć akcję i użyć `npx supabase`.
- **Decision**: FIXED — job `deploy` używa `npx supabase` z package-lock.json; pierwsze uruchomienie dopiero po merge'u.

### F5 — Komentarz w teście izolacji obiecuje za dużo

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: scripts/rls.mjs:79
- **Detail**: Próbę podrzucenia turnieju blokuje brak prawa do kolumny `owner_id`, zanim zadziała reguła dodawania. Test nie wykryje więc osłabienia samej reguły. Dziś nic to nie odsłania, ale plik jest wzorem dla kolejnych tabel.
- **Fix**: Poprawić komentarz, by mówił, co naprawdę blokuje próbę i co sprawdzić w tabelach, które pozwalają podać właściciela.
- **Decision**: FIXED — komentarz poprawiony.

### F6 — README nie mówi, że ręczny deploy pomija migracje

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: README.md:193
- **Detail**: `npm run build && npx wrangler deploy` nie nakłada migracji, inaczej niż CI.
- **Fix**: Dodać jedno zdanie ostrzeżenia.
- **Decision**: FIXED — ostrzeżenie dodane.
