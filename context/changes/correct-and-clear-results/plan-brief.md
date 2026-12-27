# Korekta i czyszczenie wyniku (S-05) — skrót planu

> Pełny plan: `context/changes/correct-and-clear-results/plan.md`

## What & Why

Organizator poprawi zapisany wynik albo wyczyści go po potwierdzeniu, a tabela i najbliższy mecz od razu to pokażą. Dziś pomyłki we wpisanym wyniku nie da się naprawić w aplikacji, więc przy pierwszym błędzie organizator wróciłby do Excela.

## Starting Point

S-04 działa na produkcji: pierwszy wynik zapisuje się raz, a tabela liczy się z meczów od zera. Baza już pozwala właścicielowi zmienić i wyczyścić wynik, więc brakuje tylko API i ekranu.

## Desired End State

Przy każdym rozegranym meczu jest „Popraw”. Otwiera formularz z obecnym wynikiem, w którym można zapisać inny wynik albo go wyczyścić po pytaniu. Gdy inne urządzenie zmieniło wynik w międzyczasie, zmiana jest odrzucona z wyjaśnieniem i nic nie znika po cichu.

## Key Decisions Made

| Decision                     | Choice                                                           | Why (1 sentence)                                                             |
| ---------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Zmiana z dwóch urządzeń      | Odmowa z komunikatem, gdy w bazie jest inny wynik niż na ekranie | Potwierdzony zapis nie może zniknąć po cichu, tak jak przy pierwszym wyniku. |
| Wejście w edycję             | Jeden przycisk „Popraw”, czyszczenie w formularzu                | Mieści się na telefonie i trudno wyczyścić wynik przypadkiem.                |
| Potwierdzenie czyszczenia    | Pytanie w miejscu formularza                                     | Ten sam wzorzec co przy usuwaniu turnieju.                                   |
| Testy w przeglądarce         | Odłożone do etapu 2 planu testów                                 | Korekty szybciej trafią na produkcję przed terminem 4 stycznia.              |
| Baza                         | Bez migracji                                                     | Obecne prawa i ograniczenia obejmują już poprawianie i czyszczenie.          |
| Wpisane liczby w innym meczu | Zostają, dopóki wynik widziany przy otwarciu jest aktualny       | Zapis jednego meczu nie może skasować otwartej poprawki innego.              |

## Scope

**In scope:**

- `PUT` i `DELETE` wyniku z odmową przy zmianie z innego urządzenia
- „Popraw”, formularz poprawki i pytanie przed wyczyszczeniem
- Testy: serwis, baza, smoke z porównaniem całej tabeli po ciągu zmian
- Poprawka odłożonej uwagi z S-04 („null : null”)

**Out of scope:**

- Playwright i testy w przeglądarce
- Historia zmian, cofanie, dogrywka
- Automatyczne odświeżanie drugiego ekranu
- Zmiany w bazie i nowe zależności

## Architecture / Approach

Formularz pamięta wynik z chwili otwarcia i wysyła go razem ze zmianą. Serwis zmienia mecz jednym poleceniem tylko wtedy, gdy w bazie jest nadal ten wynik, i odsyła wszystkie mecze. Z tej listy istniejące funkcje liczą tabelę i najbliższy mecz.

## Phases at a Glance

| Phase                            | What it delivers                                        | Key risk                                                  |
| -------------------------------- | ------------------------------------------------------- | --------------------------------------------------------- |
| 1. API poprawiania i czyszczenia | `PUT` i `DELETE` z testami serwisu, bazy i smoke        | Fałszywy konflikt przy ponowieniu po utraconej odpowiedzi |
| 2. Logika otwartych formularzy   | Czysta reguła, które wpisane liczby zostają             | Zmiana zachowania pierwszego zapisu z S-04                |
| 3. Ekran                         | „Popraw”, czyszczenie z pytaniem, podgląd, dokumentacja | Przypadkowe wyczyszczenie i zgubiony fokus na telefonie   |

**Prerequisites:** S-04 na `master` (jest); działająca lokalna baza i serwer.
**Estimated effort:** 3 fazy, z Twoją zgodą po każdej i ręcznym sprawdzeniem na telefonie po ostatniej.

## Open Risks & Assumptions

- Do etapu 2 dwa ekrany sprawdza tylko człowiek; zasadę konfliktu chronią testy serwisu, bazy i smoke.
- Drugi ekran dowiaduje się o zmianie dopiero przy swoim zapisie albo odświeżeniu.
- Archiwizacja S-04 jeszcze czeka, więc jej PR może zmienić `roadmap.md` równolegle.

## Success Criteria (Summary)

- Po dowolnym ciągu zapisów, poprawek i czyszczeń tabela jest taka, jakby liczono ją od zera.
- Wyczyszczenie wymaga potwierdzenia i przywraca tabelę sprzed zapisu.
- Zmiana ze starego ekranu nigdy nie nadpisuje nowszego wyniku.
