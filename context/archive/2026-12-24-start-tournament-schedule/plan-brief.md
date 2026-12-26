# Start turnieju i terminarz (S-03) — Plan Brief

> Full plan: `context/changes/start-tournament-schedule/plan.md`

## What & Why

Organizator rozpoczyna turniej jednym przyciskiem i dostaje wylosowany terminarz każdy z każdym. To zastępuje osobną aplikację do terminarza i jest podstawą wyników oraz tabeli z S-04.

## Starting Point

Organizator może utworzyć turniej i ułożyć skład do 16 osób. Turniej nie ma jeszcze stanu, składu nic nie blokuje, a terminarza nie ma.

## Desired End State

Po potwierdzeniu startu strona turnieju pokazuje wszystkie kolejki z meczami i pauzami. Terminarz przetrwa odświeżenie i zalogowanie na innym urządzeniu, a składu nie da się już zmienić. Na liście turniej ma etykietę „W trakcie”.

## Key Decisions Made

| Decision          | Choice                             | Why (1 sentence)                                                       |
| ----------------- | ---------------------------------- | ---------------------------------------------------------------------- |
| Start             | Z potwierdzeniem                   | Startu nie da się cofnąć, a brakującej osoby nie da się dodać.         |
| Układ kolejek     | Wszystkie jedna pod drugą          | Widać cały wieczór, a strona nie wymaga dodatkowego kodu.              |
| Lista turniejów   | Etykieta „W trakcie”               | Łatwo trafić na dzisiejszy turniej.                                    |
| Kolejność meczów  | Bez gry z rzędu od 5 graczy        | Przy jednym stole każdy ma przerwę; przy 3 i 4 graczach to niemożliwe. |
| Imiona po starcie | Zablokowane razem ze składem       | PRD pozwala na edycję tylko przed startem.                             |
| Widok po starcie  | Terminarz zamiast listy składu     | Imiona są w meczach, więc osobna lista tylko wydłużałaby stronę.       |
| Generator         | Czysta funkcja w TypeScript        | Da się ją sprawdzić dla każdej liczby graczy bez bazy.                 |
| Zapis i blokada   | Jedna operacja w bazie             | Zmiana z drugiego urządzenia nie rozjedzie terminarza ze składem.      |
| Test terminarza   | Wbudowany w Node, uruchamiany w CI | Bez nowych zależności.                                                 |
| Wydanie           | Jeden PR                           | Jedno wdrożenie kompletnej funkcji.                                    |

## Scope

**In scope:** generator z testem, start z potwierdzeniem, tabela meczów i jej izolacja, blokada składu, ekran terminarza, etykieta na liście.

**Out of scope:** wyniki, tabela i najbliższy mecz (S-04), usuwanie turnieju (S-06), cofnięcie startu, ponowne losowanie, ręczne układanie meczów.

## Architecture / Approach

Ekran wysyła skład, który widzi organizator. API układa z niego terminarz i przekazuje go funkcji w bazie. Ta w jednej transakcji sprawdza właściciela, zgodność składu i kompletność meczów, zapisuje je i ustawia datę startu. Wyzwalacz odrzuca późniejsze zmiany składu. Terminarz renderuje serwer.

## Phases at a Glance

| Phase                   | What it delivers                          | Key risk                                     |
| ----------------------- | ----------------------------------------- | -------------------------------------------- |
| 1. Generator terminarza | Funkcja i test dla 3–16 graczy            | Błąd, którego po starcie nie da się poprawić |
| 2. Baza i izolacja kont | Start, mecze, blokada składu i test RLS   | Start zbiegający się ze zmianą składu        |
| 3. API i ekran          | Działający start i terminarz na telefonie | Nieaktualny ekran na drugim urządzeniu       |

**Prerequisites:** S-02 na `master` (spełnione) i działający lokalny Supabase.
**Estimated effort:** 3 fazy, jeden PR; po fazie 3 potrzebne Twoje sprawdzenie na telefonie.

## Open Risks & Assumptions

- Literówki w imieniu po starcie nie da się poprawić; trzeba założyć nowy turniej.
- Funkcja startu omija RLS, więc sama sprawdza właściciela. Pilnuje tego test z drugim kontem.
- Merge zmienia produkcyjną bazę; cofnięcie wersji aplikacji nie cofa migracji.
- Klikania w ekranie nie sprawdza CI, więc późniejsze zepsucie wykryje dopiero ręczny test.

## Success Criteria (Summary)

- Organizator rozpoczyna turniej z 5 osobami i widzi 10 meczów w 5 kolejkach, a każdy pauzuje raz.
- Po starcie nie da się zmienić składu ani wylosować terminarza ponownie.
- Drugie konto nie rozpocznie cudzego turnieju i nie zobaczy jego terminarza.
