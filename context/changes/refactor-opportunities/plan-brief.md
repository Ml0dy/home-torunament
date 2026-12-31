# M4L4: stan kopii zapasowej tldraw w jednym miejscu – skrót planu

> Pełny plan: `context/changes/refactor-opportunities/plan.md`
> Badanie: `context/changes/refactor-opportunities/research.md`

## What & Why

Serwer tablicy tldraw pamięta w sześciu osobnych polach, co już zapisał w kopii zapasowej. Przywrócenie starszej wersji ustawia je ręcznie, a nic nie sprawdza, czy lista jest pełna. Zbieramy ten stan w jednym obiekcie z typem, bez zmiany zachowania.

## Starting Point

Zerowanie jest w `onRestore` (`TLFileDurableObject.ts:954-966`), a deklaracje pól w dwóch odległych miejscach pliku. Przywracanie wersji nie ma dziś żadnego testu.

## Desired End State

Kto doda nowe pole i zapomni o przywracaniu, zobaczy błąd typów. Osoba korzystająca z tablicy nie zauważy żadnej różnicy.

## Key Decisions Made

| Decyzja               | Wybór                         | Dlaczego                                                        | Źródło   |
| --------------------- | ----------------------------- | --------------------------------------------------------------- | -------- |
| Opcja z rankingu      | K4, choć K1 jest wyżej        | czysty refaktor, a K1 zmienia zachowanie i wymaga osobnej pracy | Plan     |
| Kształt               | najpierw metoda, potem obiekt | dopiero typ wymusza pełną listę                                 | Plan     |
| Dodatek K5            | nie                           | wąski zakres                                                    | Plan     |
| `_lastPersistedClock` | bez zmian, poza obiektem      | nie wiadomo, czemu nie jest zerowany                            | Research |
| Aktualizacja obiektu  | w miejscu, bez podmiany       | podmiana mogłaby zgubić wynik trwającego odczytu                | Plan     |

## Scope

**In scope:** jeden plik produkcyjny i jeden nowy plik testu w `apps/dotcom/sync-worker`.

**Out of scope:** K1, K3, K5, format danych, kolejka zapisu, PR do tldraw.

## Architecture / Approach

Test obecnego zachowania → jedna metoda → jeden obiekt z dwoma pełnymi stanami: początkowym i po przywróceniu. Stany różnią się dwoma polami, więc „wyczyść wszystko” byłoby błędem.

## Phases at a Glance

| Faza                        | Co daje                      | Główne ryzyko                                   |
| --------------------------- | ---------------------------- | ----------------------------------------------- |
| 1. Test obecnego zachowania | 6 przypadków, kod bez zmian  | test zielony także po zepsuciu kodu             |
| 2. Jedna metoda zerowania   | zerowanie w jednym miejscu   | wyjście poza kolejkę zapisu                     |
| 3. Jeden obiekt z typem     | pominięte pole to błąd typów | podmiana obiektu zamiast aktualizacji w miejscu |

**Prerequisites:** zgoda na instalację zależności tldraw i `pnpm` 12.16.1.
**Estimated effort:** mały; 3 osobne commity.

## Open Risks & Assumptions

- Poleceń sprawdzających jeszcze nie uruchomiono, bo kopia tldraw nie ma zainstalowanych zależności.
- Zysk jest głównie na przyszłość: dziś pomyłka kosztuje zwykle dodatkową pełną kopię, a nie dane.
- Ręczna próba w lokalnym tldraw.com może wymagać bazy i kluczy usług.

## Success Criteria (Summary)

- Przywracanie wersji działa tak samo przed zmianą i po niej.
- Test robi się czerwony po usunięciu dowolnego przypisania.
- Nowe pole bez wartości po przywróceniu nie przechodzi sprawdzania typów.
