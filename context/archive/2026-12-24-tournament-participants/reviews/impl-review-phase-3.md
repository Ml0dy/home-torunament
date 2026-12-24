<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Skład turnieju przed startem (S-02), faza 3

- **Plan**: context/changes/tournament-participants/plan.md
- **Scope**: Phase 3 of 3
- **Reviewed phases**: 3
- **Date**: 2026-12-24
- **Verdict**: NEEDS ATTENTION (przed poprawkami; po nich F1–F7 naprawione)
- **Findings**: 0 critical, 5 warnings, 3 observations

Sprawdzony kod: `701b22a` po dołączeniu `master` (`508395b`). F1–F5 odtworzone w przeglądarce (360 px) przy wstrzymanym lub zerwanym połączeniu. Przy szybkiej sieci lokalnej ich nie widać, dlatego sprawdzenie ręczne ich nie wykryło.

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | PASS    |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | WARNING |
| Success Criteria    | PASS    |

Lint, typy, build, test izolacji, smoke test i historia migracji przechodzą na `508395b`. Kroki ręczne 3.4–3.7 potwierdził użytkownik.

## Findings

### F1 — Przy wolnym połączeniu dwa imiona sklejają się w jedno

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/ParticipantsEditor.tsx:187-204
- **Detail**: Pole czyści się dopiero po odpowiedzi serwera. Wpisanie „Tomek”, Enter i od razu „Ania” daje w polu „TomekAnia”. Enter naciśnięty w trakcie zapisu jest ignorowany bez komunikatu. Dotyczy głównego przepływu: kilka imion pod rząd.
- **Fix**: Wyczyść pole od razu po zatwierdzeniu, a imiona zatwierdzone w trakcie zapisu wysyłaj po kolei. Po błędzie przywróć imię do pola, jeśli jest puste, i podaj je w komunikacie.
  - Strength: Szybkie wpisywanie działa niezależnie od sieci, a kolejność na liście zostaje.
  - Tradeoff: Mała kolejka w komponencie.
  - Confidence: HIGH — odtworzone.
  - Blind spot: Zachowanie prawdziwej klawiatury telefonu.
- **Decision**: FIXED — kolejka imion; zatwierdzone imię widać na liście jako „Zapisuję…”

### F2 — Zakończone usunięcie lub zmiana imienia zabiera kursor

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/ParticipantsEditor.tsx:80, 207, 216
- **Detail**: Po „Usuń” lub „Zapisz” użytkownik przechodzi do pola dodawania i pisze. Gdy przychodzi odpowiedź, kursor przeskakuje na nagłówek albo przycisk „Edytuj”, więc na telefonie zamknie się klawiatura. Podobnie sprawdzenie 16. osoby używa liczby sprzed zapisu.
- **Fix**: Przenoś kursor tylko wtedy, gdy użytkownik nie przeszedł w inne miejsce.
- **Decision**: FIXED

### F3 — Po usunięciu strona przeskakuje na górę

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/ParticipantsEditor.tsx:216
- **Detail**: Usunięcie osoby z dołu listy przewinęło stronę z 555 px do 2 px. Kolejne dotknięcie może trafić w „Usuń” przy innej osobie, a usunięcie nie wymaga potwierdzenia.
- **Fix**: Przenoś kursor na nagłówek bez przewijania (`preventScroll`).
- **Decision**: FIXED

### F4 — Urwana odpowiedź blokuje formularz

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useParticipants.ts:44, 52
- **Detail**: Gdy serwer zapisze imię, ale treść odpowiedzi nie dojdzie, „Dodaj” zostaje nieaktywne bez komunikatu aż do odświeżenia strony.
- **Fix**: Czytaj odpowiedź wewnątrz istniejącej obsługi błędów i pokaż komunikat.
- **Decision**: FIXED

### F5 — Ponowienie po zerwanym połączeniu zgłasza duplikat, którego nie widać

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/components/hooks/useParticipants.ts:22-34
- **Detail**: Serwer zapisał imię, lecz odpowiedź nie dotarła. Ponowna próba daje „To imię jest już w składzie. Dodaj np. inicjał nazwiska.”, choć listy z tym imieniem nie widać. Organizator może dodać tę samą osobę drugi raz pod inną nazwą. To samo dotyczy zmian z innego urządzenia.
- **Fix**: Gdy serwer zgłasza duplikat lub pełny skład, a lista na ekranie temu przeczy, odśwież stronę.
  - Strength: Ta sama reakcja co przy 404, bez nowego API.
  - Tradeoff: Odświeżenie czyści pole i zamyka klawiaturę; zdarza się rzadko.
  - Confidence: HIGH — odtworzone.
  - Blind spot: None significant.
- **Decision**: FIXED

### F6 — Błąd edycji na telefonie jest pod przyciskami

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/tournaments/ParticipantsEditor.tsx:127-158
- **Detail**: `design.md` wymaga komunikatu tuż pod polem. Na telefonie między polem a komunikatem są „Zapisz” i „Anuluj”.
- **Fix**: Umieść komunikat bezpośrednio pod polem.
- **Decision**: FIXED

### F7 — Smoke test nie sprawdza widocznej listy

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: scripts/smoke.mjs:246-251
- **Detail**: „Gracz 16” jest też w danych przekazywanych do komponentu, więc test przeszedłby nawet bez wyrenderowanej listy.
- **Fix**: Szukaj tekstu, który ma tylko wiersz listy: `Usuń: Gracz 16`.
- **Decision**: FIXED

### F8 — Podgląd /dev/ui bez stanu edycji i błędu

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/dev/ui.astro:112-129
- **Detail**: Podgląd pokazuje skład zwykły, pusty i pełny. Edycję i błąd trzeba obejrzeć na stronie turnieju, o czym mówi napis w podglądzie.
- **Fix**: Zostaw. Stany wymagałyby dodatkowych parametrów w komponencie tylko na potrzeby podglądu.
- **Decision**: ACCEPTED — bez zmian w komponencie tylko na potrzeby podglądu

## Sprawdzone, bez uwag

Zgłoszona utrata imienia wpisanego przed uruchomieniem skryptu strony nie wystąpiła w przeglądarce: imię zostało zapisane. Nie znaleziono wycieku cudzego składu, różnic na stronie 404 ani możliwości wstrzyknięcia kodu przez imię.
