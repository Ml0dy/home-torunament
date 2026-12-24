# Skład turnieju (S-02) — Plan Brief

> Full plan: `context/changes/tournament-participants/plan.md`

## What & Why

Organizator układa skład turnieju przed startem: dodaje, poprawia i usuwa uczestników. Bez składu nie da się wygenerować terminarza, a unikalne imiona są potrzebne później do czytelnej tabeli i rozstrzygania remisów.

## Starting Point

Organizator może utworzyć turniej i otworzyć jego stronę z nazwą i datą. Izolacja kont, trasy API i testy z dwoma kontami są gotowe do powielenia. Nie ma tabeli uczestników, a nowy szaro-zielony wygląd powstaje równolegle w S-08.

## Desired End State

Na stronie turnieju organizator wpisuje imiona jedno po drugim i widzi ponumerowaną listę z licznikiem „5 z 16”. Skład przetrwa odświeżenie i zalogowanie na innym urządzeniu, a inne konto dostaje „nie znaleziono”.

## Key Decisions Made

| Decision       | Choice                                 | Why (1 sentence)                                                         |
| -------------- | -------------------------------------- | ------------------------------------------------------------------------ |
| Dodawanie      | Po jednym, Enterem                     | Komunikat dotyczy zawsze jednego imienia, a każde jest od razu zapisane. |
| Edycja         | W wierszu listy, bez przeładowania     | Widać resztę składu, a ekran działa płynnie na telefonie.                |
| Usuwanie       | Od razu, bez pytania                   | Przed startem nie ma wyników, więc pomyłkę łatwo naprawić.               |
| Długość        | 1–30 znaków po obcięciu spacji         | Mieści imię z nazwiskiem, a para w terminarzu pozostaje czytelna.        |
| Kolejność      | Kolejność dodania                      | Od razu widać ostatnio wpisane imię.                                     |
| Duplikat       | Bez względu na wielkość liter i spacje | Tak wymaga PRD; „Zoe” i „Zoé” to różne osoby.                            |
| Limit i reguły | Pilnuje ich baza                       | Dwa zapisy w tej samej chwili nie przepuszczą 17. osoby ani duplikatu.   |
| Testy          | Rozszerzone obecne, ekran ręcznie      | Bez nowych narzędzi, a reguły są w pełni pokryte.                        |
| Wydanie        | Jeden PR po S-08                       | Jedno wdrożenie kompletnej funkcji, a ekran powstaje raz.                |

## Scope

**In scope:** tabela i izolacja uczestników, API dodawania, zmiany i usuwania, ekran składu, nowy wygląd strony turnieju, testy z drugim kontem.

**Out of scope:** start turnieju, minimum 3 osób przy starcie i blokada składu (S-03), wklejanie listy, zmiana kolejności, usuwanie turnieju, Playwright.

## Architecture / Approach

Strona turnieju renderuje skład na serwerze i oddaje go komponentowi React. Komponent wywołuje API w formacie JSON, a API zapisuje w imieniu zalogowanego użytkownika. Baza sprawdza własność, długość, unikalność i limit, a aplikacja zamienia jej błędy na polskie komunikaty.

## Phases at a Glance

| Phase                   | What it delivers                            | Key risk                              |
| ----------------------- | ------------------------------------------- | ------------------------------------- |
| 1. Baza i izolacja kont | Tabela, reguły i test izolacji              | Limit przy równoległych zapisach      |
| 2. Logika i API         | Zapis składu i smoke test z drugim kontem   | Ujawnienie, że cudzy turniej istnieje |
| 3. Ekran składu         | Działający skład na telefonie w nowym stylu | Czeka na merge S-08                   |

**Prerequisites:** działający lokalny Supabase; dla fazy 3 S-08 na `master`.
**Estimated effort:** 3 fazy, jeden PR; po fazie 3 potrzebne Twoje sprawdzenie na telefonie.

## Open Risks & Assumptions

- Opóźnienie S-08 opóźnia ekran składu, a za nim S-03 i S-04. Fazy 1 i 2 nie są zagrożone.
- Merge dodaje tabelę do produkcyjnej bazy; cofnięcie wersji aplikacji jej nie usuwa.
- Klikania w ekranie nie sprawdza CI, więc późniejsze zepsucie wykryje dopiero ręczny test.

## Success Criteria (Summary)

- Organizator wpisuje 5 osób na telefonie jedna po drugiej i widzi je po ponownym zalogowaniu.
- 17. osoba i duplikat imienia są odrzucane z komunikatem.
- Drugie konto nie odczyta ani nie zmieni cudzego składu w aplikacji ani wprost w bazie.
