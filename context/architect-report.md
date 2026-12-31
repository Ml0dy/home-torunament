# Raport architektoniczny: moduł 4 (10xArchitect)

Stan na 2026-12-31. Analizy przygotował agent AI, decyzje z sekcji 6 są moje. Żadnego z opisanych refaktorów jeszcze nie wykonano.

## 1. Opisane projekty

| Projekt                  | Co to jest                             | Stack                                     | Skala                                                  | Lekcje     |
| ------------------------ | -------------------------------------- | ----------------------------------------- | ------------------------------------------------------ | ---------- |
| **tldraw** (cudzy kod)   | tablica do rysowania: SDK i tldraw.com | TypeScript, React, Cloudflare, SQLite, R2 | sama klasa `Editor` ma 12 084 linie; commit `4ef85f27` | L2, L3, L4 |
| **Domowy Turniej** (mój) | liga każdy z każdym dla 3–16 graczy    | Astro, React, Supabase, Cloudflare        | mała aplikacja, 5 migracji bazy                        | L5         |

W L5 używam własnej aplikacji, bo ma PRD i zapisane decyzje, z którymi można porównać kod.

## 2. Mapa projektu (tldraw)

- **Dwa produkty w jednym repozytorium.** tldraw.com korzysta z tego samego SDK, które dostają obcy programiści. Zmiana w SDK ma więc szeroki zasięg.
- **Największe ryzyko to zapis tablic.** Klasa `TLFileDurableObject` ma 4226 linii i obsługuje połączenia, zapis, historię wersji, komentarze i MCP.
- **Centrum edytora to `Editor.ts`:** zależy od niego 50 plików i miał najwięcej zmian w roku (137 commitów).
- **Aktywność myli.** Wysoki udział poprawek w zaznaczaniu to głównie jedna kampania przeglądu kodu, a nie stałe psucie się.
- **Niewiadoma:** jak często opisane problemy zdarzają się na produkcji. Tego nie widać w kodzie.

## 3. Analiza funkcji: zapis zmiany na tablicy (tldraw)

**Dlaczego ten przepływ:** to strefa ryzyka nr 1 z mapy. Błąd może zgubić czyjąś pracę.

**Jak działa:** zmiana pojawia się u autora od razu, ale tylko w pamięci karty. Serwer sprawdza uprawnienia i dane, po czym zapisuje całość w jednej transakcji w SQLite. Od tej chwili to baza jest źródłem prawdy. Autor dostaje potwierdzenie, druga osoba samą zmianę, a kopia zapasowa trafia do R2 zwykle w ciągu 8 sekund.

**Najważniejszy dług:**

1. **Błąd odczytu bazy wygląda jak pusta baza.** Serwer może wtedy zastąpić nowsze dane starszą kopią, a w najgorszym razie pustą tablicą.
2. **Testy omijają prawdziwy serwer.** `ast-grep` potwierdził: żaden test nie tworzy `TLFileDurableObject`.
3. **Przywracanie wersji ustawia ręcznie 6 pól,** a kompletności pilnuje tylko komentarz.

## 4. Plan refaktoryzacji (tldraw)

**Co:** opcja K4. Sześć osobnych pól ze stanem kopii zapasowej trafia do jednego obiektu z typem. Kto doda nowe pole i zapomni o przywracaniu, zobaczy błąd typów. Działanie aplikacji się nie zmienia.

**Czego nie robimy:** poprawki błędu odczytu bazy (K1), podziału wielkiej klasy, zmian formatu danych ani PR-a do tldraw.

| Faza                        | Sprawdzenie                                                                      |
| --------------------------- | -------------------------------------------------------------------------------- |
| 1. Test obecnego zachowania | auto: test czerwienieje po usunięciu dowolnego przypisania; ręcznie: przypadki   |
| 2. Jedna metoda zerowania   | auto: testy, typy, lint; ręcznie: w diffie tylko przeniesienie                   |
| 3. Jeden obiekt z typem     | auto: testy, a pominięte pole nie przechodzi typów; ręcznie: przywrócenie wersji |

Poleceń z planu nie uruchomiono, bo kopia tldraw nie ma zainstalowanych zależności.

## 5. Domena (Domowy Turniej)

**Język:**

- **Kolejka:** mecze, w których nikt nie gra dwa razy. „Runda” jest zarezerwowana dla drabinki.
- **Punkty i małe punkty:** 1 za wygraną w tabeli, a osobno liczby z wyniku, np. 11 : 7.
- **Mini-tabela:** wyniki tylko między graczami z równą liczbą punktów.
- **Remis:** równy wynik meczu, niedozwolony. W tabeli mówimy „równa liczba punktów”.

**Różnice między PRD a kodem:** wynik ma w kodzie kilka nazw (`Result`, `Score`); drugi otwarty ekran nie odświeża się sam, choć PRD mówi, że tabela nigdy nie jest nieaktualna; strona główna nazywa „remisem” równą liczbę punktów w tabeli.

**Najważniejszy niezmiennik:** potwierdzony wynik nie znika bez wiedzy organizatora. Należy do agregatu **wynik meczu**. Dziś pilnuje go serwis aplikacji, a baza przyjęłaby nadpisanie. Plan przenosi regułę do jednej funkcji w bazie.

**Anti-Corruption Layer:** przecieka Supabase. Zna go 12 plików w czterech miejscach serwera: typach globalnych, middleware, trasach i serwisach. Do przeglądarki nie trafia.

## 6. Decyzje, które należą do mnie

- **Sedno aplikacji.** Agent uznał dodawanie uczestników za część pomocniczą. Nie zgadzam się: bez graczy nie ma kto z kim grać. Skład, terminarz, wyniki i tabela to jeden spójny przebieg ligi i dopiero razem są mocniejsze od Excela.
- **Ochrona wyniku.** Przeniesienie jej do bazy odkładam do czasu dogrywki lub drabinki. To ważny punkt, ale nie wpływa na MVP, bo dziś wynik zapisuje tylko jedno miejsce w kodzie.
- **Supabase.** Agent proponował uporządkować logowanie i obsługę błędów. Nic nie zmieniam: w tej wersji logowanie służy tylko obsłudze turnieju na kilku urządzeniach i ograniczeniu dostępu.
- **tldraw: K4 czy K1.** Plan dotyczy K4, bo ten refaktor można zrobić bez ważniejszych decyzji. K1 uważam jednak za ważniejsze, bo skutek błędu jest dużo gorszy. Poprawka jest mała, ale zmienia działanie i może wpłynąć na wiele miejsc, więc najpierw trzeba sprawdzić, czy taki błąd zdarza się na produkcji.
- **Poza MVP zostają:** podgląd na żywo, dokładniejsza mini-tabela i ogłoszenie końca turnieju. Na domowy wieczór wystarcza tabela.

## Źródła

- **L2:** `context/map/repo-map.md`
- **L3:** `context/changes/board-save-flow/research.md`
- **L4:** `context/changes/refactor-opportunities/plan.md`
- **L5:** `context/domain/01-domain-distillation.md`, `02-invariant-aggregate-refactor.md`, `03-anti-corruption-layer.md`, `glossary.md`
