<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Usuwanie turnieju (S-06) i etap 4 planu testów

- **Plan**: context/changes/delete-tournament/plan.md
- **Scope**: Phase 1 of 5
- **Reviewed phases**: 1
- **Date**: 2026-12-26
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 2 observations

Przegląd wykonała ta sama sesja, która napisała kod, bez subagentów. Poza testami z planu sprawdzono na lokalnej bazie nietypowe nazwy, dwa usunięcia naraz oraz usunięcie równoczesne ze zmianą imion i usuwaniem uczestników.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

## Findings

### F1 — Rozpoczętego turnieju z nietypową spacją w nazwie nie da się usunąć

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261226093600_delete_tournament.sql (porównanie `p_name`)
- **Detail**: Formularz przyjmuje nazwę z dwiema spacjami w środku, twardą spacją lub niewidocznym znakiem, np. wklejoną z czatu. Strona pokazuje ją jak zwykłą nazwę, a baza odrzuca to, co organizator widzi i przepisuje. Dwóch spacji nie da się nawet skopiować ze strony, bo przeglądarka je skleja. Odtworzone na lokalnej bazie: `tournament_name_mismatch` w każdym z tych przypadków.
- **Fix**: Przed porównaniem usunąć z obu nazw znaki niewidoczne (te same co w `participants.ts`), a każdy ciąg spacji, także twardych, zamienić na jedną. Najpierw czerwony test w `scripts/rls.mjs`. Trzeba to zrobić przed merge'em, bo potem migracji nie wolno edytować.
- **Decision**: FIXED — czerwony test, potem funkcja `comparable_name` w tej samej migracji

### F2 — Zbiorcze usunięcie uczestników może zakleszczyć się z usunięciem turnieju

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: supabase/migrations/20261226093600_delete_tournament.sql (blokada uczestników)
- **Detail**: Jedno polecenie usuwające wszystkich uczestników blokuje ich w innej kolejności niż `order by id`. W 1 z 15 prób pojawiło się `deadlock detected`. Aplikacja usuwa uczestników pojedynczo, więc wymaga to ręcznego zapytania do API bazy o własny turniej. Dane pozostają spójne, a operację można powtórzyć. `start_tournament` blokuje uczestników tak samo.
- **Fix**: Nie zmieniać kodu, zaakceptować ryzyko.
- **Decision**: ACCEPTED — aplikacja usuwa uczestników pojedynczo, dane pozostają spójne

### F3 — README mówi o dwóch kontach, a test zakłada trzy

- **Severity**: 👁 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: README.md („Database migrations”)
- **Detail**: Test usuwania konta zakłada trzecie konto i je kasuje.
- **Fix**: Zamienić „with two accounts” na „with separate accounts”.
- **Decision**: FIXED
