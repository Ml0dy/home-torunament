<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Pierwszy wynik i tabela na bieżąco (S-04)

- **Plan**: context/changes/first-result-live-standings/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-26
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 6 observations

Przegląd obejmuje commity do `c754817`, także poprawkę losowania `458d2fe`, o którą poprosił użytkownik poza planem. `origin/master` z ukończonym S-06 nie był jeszcze dołączony.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Kontrole powtórzone 2026-12-26: `test:unit` (64 testy), `lint`, `astro check`, `build`, `test:rls`, `smoke` i `check:migrations` przechodzą. Punkty ręczne 4.3–4.8 potwierdził użytkownik.

## Findings

### F1 — Przy 4 i 6 graczach jedna osoba nadal może otwierać każdą kolejkę

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/schedule.ts (`drawSchedule`)
- **Detail**: Poprawka tylko losuje kolejność meczów w kolejce i niczego nie gwarantuje. Jedna osoba gra w pierwszym meczu każdej kolejki w około 50% losowań dla 4 graczy i 12% dla 6. Test sprawdza tylko 8 graczy, więc tego nie wykrył.
- **Fix**: Powtarzać losowanie, dopóki jedna osoba otwiera wszystkie kolejki (od 4 graczy), i sprawdzić to testem dla każdej liczby graczy od 4 do 16.
- **Decision**: FIXED. Test dla 3–16 graczy; zamiast powtarzać losowanie, szukamy kolejności meczów, w której nikt nie otwiera wszystkich kolejek.

### F2 — `Map.groupBy` w przeglądarce nie działa na starszych telefonach

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/Schedule.tsx:60, src/lib/services/standings.ts:80
- **Detail**: Wymaga Safari 17.4, Chrome 117 lub Firefoksa 119. Na iPhonie z iOS 16 cały widok turnieju zniknąłby po wczytaniu. PRD obiecuje tylko aktualne przeglądarki.
- **Fix**: Zastąpić grupowanie zwykłą pętlą w obu miejscach.
- **Decision**: FIXED

### F3 — Zapis bez limitu czasu blokuje kolejne zapisy

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/send-request.ts:25
- **Detail**: Gdy sieć zawiśnie bez błędu, formularz zostaje na „Zapisuję…”, a innych wyników nie da się zapisać, aż przeglądarka się podda.
- **Fix**: Dodać `AbortSignal.timeout(...)` dla zapisu wyniku. Ponowienie jest bezpieczne, bo serwer przyjmuje ten sam wynik drugi raz.
- **Decision**: FIXED. Limit 15 s, tylko dla zapisu wyniku; test `scripts/send-request.test.mjs`.

### F4 — Nieoczekiwana treść odpowiedzi 200 blokuje formularz

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useResults.ts:40
- **Detail**: Odpowiedź 200 z treścią `null` rzuca wyjątek, zanim zniknie stan „Zapisuję…”. Obecne API nigdy takiej nie wysyła.
- **Fix**: Odczytywać `answer.data?.matches`.
- **Decision**: FIXED. Bez testu: hooki Reacta nie mają jeszcze testów.

### F5 — Usunięcie turnieju tuż po zapisie pokazuje „Wszystkie mecze rozegrane.”

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/results.ts:76
- **Detail**: Gdy drugie urządzenie usunie turniej między zapisem a odczytem meczów, API zwraca 200 z pustą listą. Stało się to możliwe wraz z S-06.
- **Fix**: Najpierw sprawdzać, czy mecz jest w odczytanej liście, i zwracać `not-found`, gdy go nie ma.
- **Decision**: FIXED. Test `scripts/results.test.mjs`.

### F6 — Po dodaniu czyszczenia wyniku konflikt może pokazać „null : null”

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/results.ts:79
- **Detail**: Kod zakłada, że mecz, którego nie udało się zapisać, ma wynik. Dziś to prawda, ale S-05 pozwoli go wyczyścić w międzyczasie.
- **Fix**: Uwzględnić w S-05: pusty wynik po nieudanym zapisie to ponowienie albo `save-failed`.
- **Decision**: SKIPPED. Do zrobienia w S-05, zapisane w `follow-ups/review-fixes.md`.

### F7 — Kopie komunikatu o błędzie obok wspólnego komponentu

- **Severity**: 👁️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/tournaments/ErrorMessage.tsx
- **Detail**: Prawie takie same lokalne wersje są w `ParticipantsEditor.tsx` i `StartTournament.tsx`.
- **Fix**: Użyć wspólnego komponentu przy następnej zmianie tych plików.
- **Decision**: SKIPPED. Przy następnej zmianie tych plików.
