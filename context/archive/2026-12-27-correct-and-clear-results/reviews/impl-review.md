<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Korekta i czyszczenie wyniku (S-05)

- **Plan**: context/changes/correct-and-clear-results/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3
- **Date**: 2026-12-27
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 2 warnings, 6 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Kontrole na commicie `a9c078d`: 132 testy jednostkowe, lint, `astro check`, build, `test:rls`, smoke i historia migracji przechodzą. Kroki ręczne 3.3–3.9 potwierdził użytkownik. F1 i F2 odtworzone w przeglądarce, F3–F6 wynikają z czytania kodu.

## Findings

### F1 — Po utraconej odpowiedzi ekran może pokazać inny wynik niż baza

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/TournamentProgress.tsx (`submit`, `closeForm`)
- **Detail**: Poprawka 11 : 7 → 7 : 11 zapisuje się, ale odpowiedź ginie. Organizator wpisuje z powrotem 11 : 7 i zapisuje: formularz uznaje, że nic się nie zmieniło, i zamyka się bez żądania. Ekran i tabela pokazują 11 : 7, baza ma 7 : 11. Podobnie po „Anuluj”. Łamie to zasadę PRD, że tabela nigdy nie pokazuje nieaktualnego stanu.
- **Fix**: Zapamiętać w wersji roboczej, że próba skończyła się bez znanego wyniku. Wtedy zapis zawsze wysyła żądanie (`PUT` z tym samym wynikiem już działa i zwraca prawdę), a „Anuluj” odświeża stronę.
  - Strength: Bez zmian w API; decyzję można przenieść do result-drafts.ts i sprawdzić testem.
  - Tradeoff: Odświeżenie po „Anuluj” kasuje liczby wpisane w innych otwartych formularzach.
  - Confidence: HIGH — odtworzone.
  - Blind spot: Pierwszy wynik (S-04) ma to samo przy „Anuluj”; poprawka obejmie oba.
- **Decision**: FIXED. „Anuluj” najpierw sprawdza połączenie: bez niego strona i liczby zostają, a z nim strona się odświeża.

### F2 — Komunikat o odmowie zostaje po późniejszym udanym zapisie

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/components/tournaments/TournamentProgress.tsx (`send`)
- **Detail**: Przy wyniku 7 : 11 nadal widać „ma teraz wynik 11 : 9. Nie zapisano…”. Po wyczyszczeniu fokus trafia na „Zamknij” tego komunikatu, a nie na nagłówek najbliższego meczu, czego wymaga plan.
- **Fix**: Po udanej zmianie usunąć komunikat tego meczu, a przycisk wiersza wybierać po nazwie.
- **Decision**: FIXED

### F3 — Podwójne stuknięcie „Anuluj” w pytaniu może zamknąć też formularz

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/TournamentProgress.tsx (`closeForm`)
- **Detail**: „Anuluj” formularza nie ma ochrony, którą mają pozostałe przyciski. Przy krótkich imionach przyciski mogą na siebie zachodzić i wpisane liczby znikną. Przy długim imieniu nieodtworzone, przy krótkich niesprawdzone.
- **Fix**: Sprawdzać `isDoubleTap()` w „Anuluj” formularza.
- **Decision**: FIXED. Po poprawce sprawdzone w przeglądarce także przy krótkich imionach.

### F4 — Odmowa bez wyjaśnienia, gdy wynik zdąży wrócić do oczekiwanego

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/results.ts (`changeResult`)
- **Detail**: Bardzo rzadki wyścig: warunek nie pasuje, a przed odczytem inne urządzenie przywraca oczekiwany wynik. Serwer odpowiada 409, formularz zostaje otwarty bez komunikatu.
- **Fix**: Zwracać wtedy `save-failed`, jak przy pierwszym wyniku.
- **Decision**: FIXED

### F5 — Komunikat „Nie zapisano – : –.” dla pustych pól

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/result-drafts.ts
- **Detail**: Usunięcie obu liczb w poprawce liczy się jako niezapisane liczby, gdy inne urządzenie zmieni wynik.
- **Fix**: Dwa puste pola zawsze traktować jako brak wpisu i dodać przykład do testu.
- **Decision**: FIXED

### F6 — Nieudane czyszczenie mówi o zapisie wyniku

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/results.ts (`ERRORS`)
- **Detail**: Błąd bazy przy czyszczeniu pokazuje „Nie udało się zapisać wyniku.”.
- **Fix**: „Nie udało się zapisać zmiany. Spróbuj ponownie.”
- **Decision**: FIXED

### F7 — Smoke test nie sprawdza błędnego `expected`

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/smoke.mjs
- **Detail**: Plan mówi „brak lub zły”, a testowany jest tylko brak. Komentarz „Every refusal is followed by a look at the result” obiecuje więcej, niż robią kroki.
- **Fix**: Dodać krok z `expected` 9 : 9 i poprawić komentarz.
- **Decision**: FIXED

### F8 — Drobne braki w dokumentacji i roadmapie

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: CLAUDE.md, context/foundation/roadmap.md
- **Detail**: Opis smoke testu w CLAUDE.md nie wspomina o poprawianiu i czyszczeniu. S-05 ma w roadmapie nadal `planning`.
- **Fix**: Uzupełnić opis i ustawić `in-progress`; `done` ustawi archiwizacja.
- **Decision**: FIXED
