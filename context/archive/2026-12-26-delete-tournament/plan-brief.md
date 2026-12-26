# Usuwanie turnieju (S-06) i etap 4 planu testów — Plan Brief

> Full plan: `context/changes/delete-tournament/plan.md`

## What & Why

Organizator będzie mógł usunąć własny turniej razem ze składem, terminarzem i wynikami (FR-006). Usunięcia nie da się cofnąć, więc plan pilnuje, żeby kasowało dokładnie to, co trzeba, i nie skasowało rozpoczętego turnieju przez pomyłkę. Razem z tym powstaje kontrola, czy produkcyjna baza zgadza się z migracjami.

## Starting Point

Turnieju nie da się dziś usunąć, bo klienci nie mają do tego prawa w bazie. Kaskady już istnieją, ale nie ma testu, który potwierdza, że nic po turnieju nie zostaje. Nikt nie sprawdza też, czy ktoś nie zmienił produkcyjnej bazy ręcznie.

## Desired End State

Na dole strony turnieju jest „Usuń turniej”. Przed startem wystarcza potwierdzenie, po starcie trzeba wpisać nazwę. Potem organizator widzi listę z komunikatem „Turniej został usunięty.”. Wdrożenie zatrzymuje się, gdy produkcyjna baza różni się od migracji.

## Key Decisions Made

| Decision               | Choice                                          | Why (1 sentence)                                                                             | Source     |
| ---------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------- | ---------- |
| Sposób usuwania        | Funkcja `delete_tournament`, bez prawa `DELETE` | Zwykłe usunięcie zakleszcza się z dodawaniem uczestnika, co odtworzyliśmy na lokalnej bazie. | Plan       |
| Kolejność blokad       | Jak w `start_tournament`                        | Odwrotna kolejność grozi zakleszczeniem.                                                     | Użytkownik |
| Kiedy wymagana nazwa   | Zawsze po starcie, także po ostatnim meczu      | Chroni komplet wyników i nie zależy od tabel S-04.                                           | Użytkownik |
| Gdzie sprawdzana nazwa | W funkcji bazy, pod blokadą                     | Start na drugim urządzeniu nie pozwoli skasować turnieju zwykłym potwierdzeniem.             | Użytkownik |
| Porównanie nazw        | Bez wielkości liter i spacji na brzegach        | Ta sama zasada co przy imionach, wygodna na telefonie.                                       | Użytkownik |
| Po usunięciu           | Lista z jednorazowym komunikatem                | Organizator dostaje jasne potwierdzenie.                                                     | Użytkownik |
| Baza inna niż migracje | Zatrzymanie wdrożenia                           | Plan testów wymaga tu obowiązkowej bramki.                                                   | Użytkownik |
| Podział na PR-y        | Faza 1 osobno, fazy 2–5 razem                   | Na migrację czeka S-04.                                                                      | Użytkownik |

## Scope

**In scope:**

- funkcja w bazie, API, komponent na dole strony turnieju, komunikat na liście
- testy izolacji, resztek, usunięcia konta i równoczesnych operacji
- kontrola schematu produkcyjnej bazy przy wdrożeniu

**Out of scope:**

- zmiany w terminarzu, tabeli, wynikach i edytorze składu
- kosz, cofanie usunięcia, usuwanie z listy, usuwanie konta w aplikacji
- naprawianie produkcyjnej bazy przez CI

## Architecture / Approach

Komponent → `DELETE /api/tournaments/[id]` → `delete_tournament` w bazie → kaskady. Wszystkie reguły (właściciel, nazwa, blokady) są w funkcji, a API tłumaczy jej błędy. Osobno: job `smoke` zapisuje schemat zbudowany z migracji, a job `deploy` porównuje go z produkcją po nałożeniu migracji, przed wdrożeniem aplikacji.

## Phases at a Glance

| Phase                                               | What it delivers                   | Key risk                                         |
| --------------------------------------------------- | ---------------------------------- | ------------------------------------------------ |
| 1. Funkcja usuwania w bazie (TDD)                   | Migracja i testy, osobny PR        | Test wyścigu, który nie wykrywa zakleszczenia    |
| 2. API usuwania (TDD)                               | Trasa i kroki w smoke teście       | Odpowiedź zdradzająca istnienie cudzego turnieju |
| 3. Komponent na stronie turnieju (implement)        | Przycisk, potwierdzenia, komunikat | Konflikt z S-04 w pliku strony turnieju          |
| 4. Porównanie schematów (TDD)                       | Skrypt z testami                   | Pominięcie prawdziwej różnicy                    |
| 5. Bramka przy wdrożeniu i dokumentacja (implement) | Krok w CI, README, plan testów     | Fałszywy alarm zatrzymuje wdrożenia obu torów    |

**Prerequisites:** działająca lokalna baza Supabase, sekrety Supabase w GitHubie (już są), zgoda użytkownika na oba PR-y.
**Estimated effort:** 5 faz, 2 PR-y; czekanie na CI i merge poza samą pracą.

## Open Risks & Assumptions

- Porównania z prawdziwą produkcją nie da się sprawdzić przed merge'em drugiego PR-a. Przy fałszywym alarmie działa dalej poprzednia wersja, a poprawka idzie małym PR-em. Dlatego termin merge'u trzeba uzgodnić z torem A.
- S-04 musi blokować najpierw wiersz turnieju, a nową tabelę z wynikami powiązać kaskadą.
- Od merge'u fazy 1 `npm run test:rls` wymaga także `SUPABASE_SERVICE_ROLE_KEY`, również w torze A.

## Success Criteria (Summary)

- Organizator usuwa turniej z telefonu, a po starcie nie zrobi tego bez wpisania nazwy.
- Po usunięciu turnieju lub konta nie zostają żadne wiersze, a inne turnieje są nietknięte.
- Obce konto nie dowie się, że turniej istnieje, a rozbieżność produkcyjnej bazy zatrzymuje wdrożenie.
