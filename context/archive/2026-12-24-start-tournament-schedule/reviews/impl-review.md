<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Start turnieju i terminarz (S-03)

- **Plan**: context/changes/start-tournament-schedule/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-24
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 7 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Kontrole powtórzone 2026-12-24: `test:schedule` 21/21, `test:rls`, smoke na zbudowanej aplikacji, lint, `astro check`, build i `check:migrations` przechodzą. Kroki ręczne 3.4–3.7 potwierdził użytkownik.

## Findings

### F1 — Start po cichu pomija niezapisany tekst

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/ParticipantsEditor.tsx (`busy`, `fieldset`)
- **Detail**: Start jest blokowany tylko podczas trwających zapisów. Imię wpisane, ale niedodane, oraz otwarta poprawka imienia przepadają bez ostrzeżenia, a po starcie nie da się ich nanieść. Zauważył to także użytkownik.
- **Fix**: „Rozpocznij turniej” zamiast pytania pokazuje, co dokończyć, i przenosi fokus do tego pola.
  - Strength: Skład w pytaniu zawsze jest tym, co widać na ekranie.
  - Tradeoff: Stan edycji wiersza musi być znany edytorowi.
  - Confidence: HIGH — zachowanie wynika wprost z kodu.
  - Blind spot: None significant.
- **Decision**: FIXED

### F2 — `too-few` nie odświeża nieaktualnej strony

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useParticipants.ts:11
- **Detail**: Gdy inne urządzenie zmniejszy skład poniżej 3 osób, strona nadal pokazuje stary skład i odrzuca każde ponowienie. Przycisk wymaga 3 osób, więc ta odpowiedź zawsze oznacza nieaktualną stronę.
- **Fix**: Dodać `too-few` do `OUTDATED_PAGE`.
- **Decision**: FIXED

### F3 — Zakleszczenie startu z usunięciem turnieju lub konta

- **Severity**: 👁 OBSERVATION
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261224133500_start_tournament.sql (`start_tournament`)
- **Detail**: Start blokuje najpierw uczestników, a potem turniej; usuwanie odwrotnie. Odtworzone w lokalnej bazie: „deadlock detected”, start przerwany, dane spójne. Dziś rzadkie, ale S-06 doda usuwanie turnieju.
- **Fix**: Sprawdzenie właściciela od razu blokuje wiersz turnieju (`for no key update`), zanim funkcja zablokuje uczestników.
  - Strength: Ta sama kolejność co przy usuwaniu; migracji nie ma jeszcze na `master`, więc można ją poprawić.
  - Tradeoff: W lokalnej bazie funkcję trzeba podmienić ręcznie, bo migracja jest tam już nałożona.
  - Confidence: HIGH — błąd odtworzony.
  - Blind spot: S-06 musi zachować tę kolejność.
- **Decision**: FIXED — próba powtórzona w obu kolejnościach, bez zakleszczenia

### F4 — Fokus ginie po nieudanym starcie

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/StartTournament.tsx (`start`)
- **Detail**: Naciśnięty przycisk staje się nieaktywny, więc fokus może uciec na początek strony i Escape przestaje działać.
- **Fix**: Przed wysłaniem przenieść fokus na pytanie.
- **Decision**: FIXED

### F5 — Odświeżenie po zmianie składu nie podaje powodu

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useParticipants.ts (`send`)
- **Detail**: Gdy skład zmienił się na innym urządzeniu, strona wraca do edytora bez wyjaśnienia, jakby start nic nie zrobił.
- **Fix**: Po odświeżeniu pokazać raz komunikat, że skład zmienił się w międzyczasie.
- **Decision**: FIXED

### F6 — Start porównuje osoby, ale nie ich imiona

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useParticipants.ts (`start`)
- **Detail**: Imię zmienione chwilę wcześniej na innym urządzeniu zostanie zamrożone, choć ta strona pokazuje stare. Komentarz w kodzie obiecuje więcej.
- **Fix**: Zaakceptować i doprecyzować komentarz.
- **Decision**: ACCEPTED — komentarz w kodzie doprecyzowany

### F7 — Dokumentacja smoke testu mówi o jednym turnieju

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: CLAUDE.md (`npm run smoke`), README.md:219
- **Detail**: Każde uruchomienie zostawia teraz dwa turnieje. Usunięcie kont nadal usuwa oba.
- **Fix**: Poprawić liczbę w obu plikach.
- **Decision**: FIXED

### F8 — Usuwanie konta z rozpoczętym turniejem nie ma stałego testu

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/rls.mjs
- **Detail**: Krok 2.5 sprawdzono jednorazowo w lokalnej bazie. Klient nie ma dziś prawa usuwania turnieju, więc test wymagałby klucza administratora.
- **Fix**: Dodać test w S-06, razem z usuwaniem turnieju.
- **Decision**: SKIPPED — test powstanie w S-06, razem z usuwaniem turnieju

### F9 — Start zwraca 204, a plan mówi o 201

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/pages/api/tournaments/[id]/start.ts:16
- **Detail**: Odpowiedź nie ma treści, a ekran rozpoznaje brak treści po 204, tak jak przy usuwaniu uczestnika. Działanie jest poprawne.
- **Fix**: Poprawić opis w planie.
- **Decision**: FIXED — poprawiony opis w planie
