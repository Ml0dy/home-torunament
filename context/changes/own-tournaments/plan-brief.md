# Własne turnieje (S-01) — Plan Brief

> Full plan: `context/changes/own-tournaments/plan.md`

## What & Why

Organizator tworzy turniej z nazwą i widzi listę wyłącznie własnych turniejów. To pierwszy zapis danych w aplikacji, więc ustala wzorzec izolacji kont dla składu, terminarza i wyników.

## Starting Point

Działa logowanie, ochrona panelu i automatyczny deploy. Nie ma żadnej tabeli ani migracji, a strona główna i panel to anglojęzyczne ekrany startera.

## Desired End State

Po zalogowaniu organizator trafia do polskiego panelu, tworzy turniej i ląduje na jego stronie. Turniej jest na liście także po ponownym zalogowaniu. Inne konto dostaje pod tym adresem „nie znaleziono”, tak samo jak dla nieistniejącego turnieju.

## Key Decisions Made

| Decision                 | Choice                                | Why (1 sentence)                                                     |
| ------------------------ | ------------------------------------- | -------------------------------------------------------------------- |
| Po utworzeniu            | Strona turnieju `/tournaments/<id>`   | S-02 doda tam skład, więc droga do pierwszego meczu jest najkrótsza. |
| Powtarzające się nazwy   | Dozwolone, z datą i godziną na liście | PRD wymaga unikalności tylko dla imion uczestników.                  |
| Migracje na produkcji    | CI z trzema istniejącymi sekretami    | Nie trzeba dodawać sekretów przed merge.                             |
| Izolacja kont            | RLS i minimalne prawa w bazie         | Błąd w kodzie aplikacji nie ujawni cudzych danych.                   |
| Długość nazwy            | 1–80 znaków po obcięciu spacji        | Nazwa mieści się na telefonie, a pusta jest odrzucana.               |
| Lista i cel po logowaniu | Panel `/dashboard`                    | Organizator od razu widzi swoje turnieje.                            |
| Zmiana i usuwanie        | Zablokowane w bazie                   | Prawa dodaje dopiero wycinek, który ich potrzebuje.                  |

## Scope

**In scope:** tabela i izolacja kont, tworzenie, lista i strona turnieju, polska strona główna i panel, migracje w pipeline, testy z drugim kontem.

**Out of scope:** uczestnicy, edycja nazwy, usuwanie, natychmiastowe logowanie po rejestracji i tłumaczenie ekranów logowania (S-07), nowy wygląd.

## Architecture / Approach

Formularz w panelu wysyła `POST /api/tournaments`, serwer sprawdza nazwę i zapisuje turniej w imieniu zalogowanego użytkownika, po czym przekierowuje na stronę turnieju. Właściciela ustawia baza, a RLS filtruje każdy odczyt. Strony renderuje serwer, bez React.

## Phases at a Glance

| Phase                                 | What it delivers                            | Key risk                                                     |
| ------------------------------------- | ------------------------------------------- | ------------------------------------------------------------ |
| 1. Baza i izolacja kont               | Tabela, RLS i test izolacji                 | Błąd powieliłby się w kolejnych wycinkach                    |
| 2. Tworzenie, lista i strona turnieju | Działający przepływ i smoke z drugim kontem | Ujawnienie, że cudzy turniej istnieje                        |
| 3. Polska strona główna i panel       | Aplikacja zamiast ekranów startera          | Poziome przewijanie na telefonie                             |
| 4. Migracje w pipeline                | Migracje przed każdym deployem              | Pierwsza migracja na produkcji sprawdzi się dopiero po merge |

**Prerequisites:** działający lokalny Supabase; sekrety Supabase w GitHubie wskazują produkcyjny projekt.
**Estimated effort:** 4 fazy, jeden PR; po fazach 2 i 3 potrzebne Twoje sprawdzenie na telefonie.

## Open Risks & Assumptions

- Merge zmienia produkcyjną bazę, a cofnięcie wersji aplikacji nie cofa migracji. Migracja tylko dodaje tabelę.
- Token Supabase w GitHubie daje dostęp do całego konta Supabase (świadomy wybór).
- Smoke na produkcji zostawia dwa konta testowe i turniej do usunięcia.
- Do czasu S-07 ekrany logowania i rejestracji pozostają po angielsku.

## Success Criteria (Summary)

- Organizator tworzy turniej na telefonie i widzi go po ponownym zalogowaniu.
- Drugie konto nie zobaczy, nie zmieni i nie usunie cudzego turnieju ani w aplikacji, ani wprost w bazie.
- Merge do `master` sam nakłada migrację i wdraża działającą wersję.
