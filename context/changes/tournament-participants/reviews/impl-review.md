<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Skład turnieju (S-02)

- **Plan**: context/changes/tournament-participants/plan.md
- **Scope**: ukończone fazy 1 i 2 z 3 (commity daf9475, ab7ab32); faza 3 jeszcze nie powstała
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-24
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 4 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

## Evidence

- Lint, `astro check`, build, `test:rls`, `check:migrations` i smoke na podglądzie buildu przechodzą.
- Dwa niezależne przeglądy: zgodność z planem oraz bezpieczeństwo. Nie znaleziono sposobu na przekroczenie limitu 16, odczyt lub zmianę cudzego składu ani na rozpoznanie, że cudzy turniej istnieje.
- Próby na działającej aplikacji: żądania z obcej strony dostają 403, błędna treść żądania 400.
- Migracja nie wymaga zmian. Tylko dodaje obiekty, więc jest bezpieczna przed wdrożeniem aplikacji.

## Findings

### F1 — Niedozwolony znak w imieniu daje błąd 500

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/participants.ts:16
- **Detail**: Imię ze znakiem zerowym lub uszkodzonym znakiem Unicode przechodzi walidację, a baza go nie przyjmuje. API odpowiada 500 „Spróbuj ponownie”, choć ponowienie nigdy się nie uda, a w logach wygląda to na awarię bazy. Potwierdzone na działającej aplikacji. Możliwe tylko przy ręcznie spreparowanym żądaniu lub nietypowym wklejeniu.
- **Fix**: Odrzucać w walidacji znaki sterujące (także nową linię) i uszkodzony Unicode kodem 400; dodać krok w smoke teście.
- **Decision**: FIXED — kod `name-invalid` (400) dla znaków sterujących i uszkodzonego Unicode, krok w smoke teście

### F2 — Imię może składać się z samych niewidocznych znaków

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/participants.ts:17
- **Detail**: API przyjmuje imię będące tylko spacją o zerowej szerokości, a „Ala” z takim znakiem na końcu (np. wklejona z czatu) stoi obok „Ala” jako pozorny duplikat. Dotyczy tylko własnych danych organizatora i nie łamie FR-007.
- **Fix**: Usuwać z imienia znaki U+200B, U+2060 i U+FEFF przed sprawdzeniem długości. Bez U+200D, bo łączy złożone emoji.
- **Decision**: FIXED — znaki U+200B, U+2060 i U+FEFF są usuwane przed walidacją, dwa kroki w smoke teście

### F3 — Usunięcie turnieju w trakcie dodawania da 500 zamiast 404

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/participants.ts:57
- **Detail**: Gdy turniej zniknie między sprawdzeniem dostępu a zapisem, baza zgłasza błąd klucza obcego 23503, którego kod nie rozpoznaje. Dziś prawie nieosiągalne, stanie się możliwe po S-06 (usuwanie turnieju). Wniosek z kodu, nieodtworzony.
- **Fix**: Traktować 23503 jak „nie znaleziono”.
- **Decision**: FIXED — 23503 daje „nie znaleziono”; odtworzone na działającej aplikacji przez usunięcie turnieju w trakcie dodawania

### F4 — Odczyt składu nie rozróżnia cudzego turnieju od pustego

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Architecture
- **Location**: src/lib/services/participants.ts:66
- **Detail**: `listParticipants` zwraca pustą listę także dla cudzego i nieistniejącego turnieju. Dane nie wyciekają, a plan fazy 3 każe najpierw znaleźć turniej, ale kod tego nie mówi.
- **Fix**: Dopisać w komentarzu funkcji, że najpierw trzeba wywołać `findTournament`.
- **Decision**: FIXED — komentarz przy `listParticipants`

### F5 — Test jednoczesnych zapisów różni się od opisu w planie

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: scripts/rls.mjs:214
- **Detail**: Plan opisywał pojedyncze zapisy przy 15 osobach. Ta wersja przechodziła także bez blokady, więc test używa paczek po 9 osób; bez blokady nie przeszedł w 8 na 8 prób. Zmiana jest celowa i mocniejsza, ale nieopisana w planie.
- **Fix**: Zostawić test; ten raport jest zapisem odstępstwa od planu.
- **Decision**: ACCEPTED — mocniejszy test zostaje, ten raport zapisuje odstępstwo od planu
