---
date: 2026-12-30T14:37:07+01:00
researcher: Claude Code z trzema podagentami (kształt, historia, wykonalność)
git_commit: 4ef85f278
branch: main
repository: tldraw/tldraw
topic: "Które problemy zapisu tablicy tldraw.com warto naprawić, w jakim kształcie i w jakiej kolejności"
tags: [research, m4l4, tldraw, sync-core, sync-worker, refactor-opportunities, verified]
status: complete
last_updated: 2026-12-30
last_updated_by: Claude Code
verified_against_commit: 4ef85f278
---

# M4L4: co warto naprawić w zapisie tablicy tldraw

> Zadanie z modułu 4, lekcji 4. Ścieżki dotyczą repozytorium [tldraw/tldraw](https://github.com/tldraw/tldraw), commit `4ef85f278`, a nie projektu, w którym leży ten plik. Punkt wyjścia: `context/changes/board-save-flow/research.md` (M4L3). **To ranking do decyzji, a nie decyzja.** Kodu tldraw nie zmieniono.

**Oznaczenia:** **[D]** dowód z kodu, commita lub PR-a, **[W]** wniosek z dowodów, **[?]** niewiadoma. Zdania z `plik:linia` lub numerem PR-a bez oznaczenia to dowody.

**Metoda:** czytanie kodu, pełna historia Gita od pierwszego publicznego commita, publiczne PR-y i zgłoszenia, `ast-grep` i `grep`. Aplikacji ani testów nie uruchamiano, więc żadnej opisanej awarii nie odtworzono.

**Skróty:** `SC` = `packages/sync-core/src/lib`, `SW` = `apps/dotcom/sync-worker/src`, `DO` = `SW/TLFileDurableObject.ts` (serwer jednej tablicy), R2 = magazyn plików z kopią zapasową.

## Najważniejsze wnioski

1. **Najlepszy stosunek skutku do kosztu ma K1**, czyli błąd odczytu bazy traktowany jak pusta baza. Najgorszy wariant to pusta tablica, a nie tylko starsza kopia. Poprawka jest mała, ale **zmienia zachowanie przy błędzie**, więc nie jest czystym refaktorem.
2. **Najlepszy czysty refaktor to K4**: zebranie rozsypanego stanu kopii zapasowej w jednym miejscu. To zarazem pierwszy krok do odchudzenia wielkiej klasy (K3).
3. **Cztery z ośmiu problemów z M4L3 okazały się mniej groźne albo celowe.** Poprawki do tamtego raportu są w osobnej sekcji.

## Lista problemów i podział

Kandydat to problem, którego naprawa zmieniłaby strukturę kodu.

| Nr  | Problem z M4L3                                                               | Punkt w M4L3 | Podział      | Werdykt historii       |
| --- | ---------------------------------------------------------------------------- | ------------ | ------------ | ---------------------- |
| K1  | błąd odczytu bazy wygląda jak pusta baza                                     | 1            | **kandydat** | przypadkowa złożoność  |
| K2  | zmiany bez internetu tylko w pamięci karty; jeden błędny rekord kończy sesję | 2            | **kandydat** | świadome ograniczenie  |
| K3  | jedna klasa robi prawie wszystko; węziej: wydzielenie kopii zapasowej        | 5            | **kandydat** | przypadkowa złożoność  |
| K4  | ręczne zerowanie stanu przy przywracaniu wersji                              | 6            | **kandydat** | przypadkowa złożoność  |
| K5  | dwie listy typów rekordów                                                    | 6            | **kandydat** | świadome ograniczenie  |
| K6  | różne wartości domyślne `objectAccess`                                       | 6            | **kandydat** | świadome ograniczenie  |
| K7  | stały tekst `{"type":"ping"}` w kilku miejscach                              | 6            | **kandydat** | unknown                |
| K8  | kopia w R2 bez numeru wersji                                                 | 6            | **kandydat** | unknown                |
| N1  | nieudana kopia niewidoczna dla użytkownika                                   | 3            | nie          | brak funkcji w ekranie |
| N2  | testy omijają prawdziwy serwer i parę pokój + SQLite                         | 4            | nie          | wejście do kosztu      |
| N3  | klient porzuca zmiany po błędzie ich ponownego nakładania                    | 4            | nie          | brak testu             |
| N4  | test w przeglądarce czeka stałą sekundę                                      | 4            | nie          | brak sygnału do testu  |

## Kandydaci

### K1. Błąd odczytu bazy wygląda jak pusta baza

**Obecny kształt**

- `hasBeenInitialized` łapie każdy błąd i zwraca `false` (`SC/SQLiteSyncStorage.ts:237-247`). Błąd ginie bez śladu.
- Ten sam wzorzec jest jeszcze w dwóch miejscach: w migracji (`:100-109`) i w `getDocumentClock` (`:265`).
- Pytanie „czy baza jest gotowa” pada dwa razy: na serwerze (`DO:323`) i w konstruktorze (`SC/SQLiteSyncStorage.ts:389`). Konstruktor po odpowiedzi „nie” czyści wiersze przez `DELETE FROM` i wstawia nowe (`:391-401`).

| Co zawodzi                           | Skutek [W]                                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| odczyt trwale                        | migracja próbuje utworzyć istniejącą tabelę i rzuca wyjątek; dane zostają, tablica się nie otwiera |
| tylko pierwszy odczyt, `DO:323`      | dane zastępuje starsza kopia z R2                                                                  |
| tylko odczyt w konstruktorze, `:389` | brak kopii do wczytania, więc wchodzi **pusta tablica**; następny zapis może nadpisać też R2       |

Trzeci wariant dotyczy też trzech szablonów SDK, które tworzą bazę bez kopii zapasowej: `simple-server-example`, `socketio-server-example` i `sync-cloudflare`.

**Dlaczego tak jest: przypadkowa złożoność**

- Metoda powstała w `967d3af52` (#7320). W przejrzanych PR-ach nie znaleziono uzasadnienia łapania wszystkich błędów.
- Specyfikacja obiecuje `false` tylko przy braku tabeli (`packages/sync-core/SPEC.md:119`, reguła SQ4). Kod łapie więcej, niż obiecuje.
- Wczytywanie ma już ponawianie (`DO:351`), ale połknięty błąd go nie uruchamia.
- Dawne zabezpieczenia z #7332 i #7355 usunięto w #7346 razem z przełącznikiem. Tego przypadku i tak by nie złapały [W].

**Wykonalność**

- Wzorzec jest już w tym repozytorium: `apps/mcp-app/src/worker.ts:319-332` toleruje tylko `no such table`, a resztę błędów rzuca dalej. Komentarz podaje ten sam powód.
- Testy bazy działają bez Cloudflare, na `node:sqlite` w pamięci, i są już precedensy wymuszonych błędów (`SQLiteSyncStorage.test.ts:309-330`).
- Metoda jest publicznym API. Podpis się nie zmieni, więc sprawdzanie API w CI **nie ostrzeże** o nowym zachowaniu.
- **Zachowanie się zmienia:** przy błędzie innym niż brak tabeli wczytanie jest ponawiane albo kończy się błędem.
- **Koszt:** mały. **Ryzyko:** małe do średniego. Obcy adapter bazy z innym komunikatem mógłby nie otworzyć nowej tablicy.

### K2. Zmiany bez internetu żyją tylko w pamięci karty

- **Kształt:** `speculativeChanges` to prywatne pole klienta. Po powrocie połączenia wszystko idzie jedną paczką (`SC/TLSyncClient.ts:825-834`).
- **Świadome ograniczenie:** dokumentacja SDK mówi wprost, że odświeżenie strony przed wysłaniem gubi zmiany (`apps/docs/content/sdk-features/collaboration.mdx:209`). Otwarte zgłoszenia #9927 i #10679 dotyczą tego samego tematu.
- **Stop:** prawdziwa naprawa to decyzja o produkcie: prywatność na wspólnym komputerze, konflikty po długiej przerwie, komunikaty. Nie jest to zmiana struktury.
- Podział paczki też nie jest neutralny: test RP12 celowo pilnuje zasady „wszystko albo nic”.

### K3. Jedna klasa robi prawie wszystko

**Obecny kształt**

- Kopia zapasowa to 12 metod i 402 linie w trzech miejscach klasy: `DO:867-895`, `:2208-2306` i `:2344-2631`.
- Tylko dla niej istnieje 9 pól, a kolejne ok. 18 zależności dzieli z resztą klasy (liczenie zależy od granicy wydzielenia).
- `persistToDatabase` robi więcej niż zapis: uruchamia wysyłkę komentarzy, kojarzy obrazki, planuje miniaturę i zmienia datę pliku w Postgresie (`DO:2218-2306`).
- Trudna logika jest już wydzielona i testowana, np. `versionChainWrite` i `snapshotUtils`. W klasie zostały stan, kolejność i ponowienia.

**Dlaczego tak jest: przypadkowa złożoność**

- Klasa rosła funkcja po funkcji: 439 linii w czerwcu 2024, 4226 w grudniu 2026. Uzasadnienia trzymania wszystkiego razem nie znaleziono.
- Nośne są natomiast szczegóły zapisane w komentarzach. Wysyłka komentarzy musi iść przed wczesnym wyjściem, a błąd historii wersji nie może oznaczać nieudanego zapisu.
- Autorzy dbają o historię pliku (#7346), więc przenoszenie kodu ma koszt.

**Wykonalność**

- Całość naraz dałaby szeroki interfejs. Tańsze są plastry: (1) funkcje wysyłki do R2, `DO:2520-2631`, (2) stan historii wersji razem z K4, (3) pętla zapisu.
- `persistToDatabase` i `onRestore` nie mają żadnego testu. Autorzy przyznają w #10571: „the durable object wiring has no test harness”.
- Atrapa R2 w `SW/test/fakeR2.ts` nie obsługuje wysyłki w częściach, od której zapis się zaczyna.
- **Koszt:** plaster 1 mały, 1+2 średni, całość duża. **Ryzyko:** średnie. Zachowanie i publiczne API bez zmian.

### K4. Ręczne zerowanie stanu przy przywracaniu wersji

**Obecny kształt**

- `onRestore` ustawia 6 pól i kasuje jeden zapisany klucz (`DO:954-966`). Pięć pól dostaje `null`, a `_versionChainLoaded` dostaje `true`.
- Wszystkie te pola są używane tylko w `DO`. To jeden stan „co już zapisano”, rozbity na luźne pola.
- Pominięcie pola historii najpewniej kosztuje dodatkową pełną kopię, a nie dane. Kod sam wykrywa niezgodność (`DO:957-959`).

**Dlaczego tak jest: przypadkowa złożoność**

- Pierwsze pole i kolejkę dodała naprawa błędu (#10571). Kolejne doszły z nowymi funkcjami (#10615, #10697).
- Każda nowa funkcja tego typu musi więc pamiętać o dopisaniu się do listy, a nic tego nie sprawdza.
- Celowe są: wspólna kolejka oraz różnica między `null` („sprawdzono, brak”) a `undefined` („jeszcze nie sprawdzano”, `DO:1994-1996`).

**Wykonalność**

- Wystarczy przenieść te same przypisania do jednej metody, a potem ewentualnie zgrupować pola.
- **Pułapka:** „utwórz nowy, pusty stan” byłoby błędem, bo wartości po przywróceniu różnią się od początkowych.
- `_lastPersistedClock` nie jest zerowany. Nie wiadomo, czy celowo, więc refaktor ma to zachować.
- **Koszt:** mały, test średni. **Ryzyko:** małe. Jeden plik, bez publicznego API, zachowanie bez zmian.

### K5. Dwie listy typów rekordów

- **Kształt:** obie strony składają te same dwa zbiory z `@tldraw/tlschema` (`apps/dotcom/client/src/utils/fileSchemaRecords.ts:14`, `SW/fileSchema.ts:8-10`). Powielona jest jedna linijka składu, a nie definicje. Dziś są zgodne.
- **Świadome ograniczenie:** oba pliki powstały razem w #11434 z komentarzami, które na siebie wskazują.
- **Wykonalność:** wystarczy test zgodności albo jeden wspólny plik w `packages/dotcom-shared`. Koszt i ryzyko małe. Żaden wariant nie chroni starej karty przed nowym serwerem.

### K6. Różne wartości domyślne `objectAccess`

- **Świadome ograniczenie:** odczyt po wybudzeniu to bezpieczna wartość domyślna. Opisuje ją komentarz (`SC/TLSocketRoom.ts:678-680`) i pilnuje test SR13 (`packages/sync-core/src/test/TLSocketRoom.test.ts:1449`).
- Ujednolicenie zmieniłoby uprawnienia w publicznym API i osłabiło zabezpieczenie.

### K7. Stały tekst `ping`

- **Kształt:** tekst na serwerze (`DO:650`) i w szablonie (`templates/sync-cloudflare/worker/TldrawDurableObject.ts:50`) musi pasować do wiadomości klienta (`SC/TLSyncClient.ts:648`).
- **Skutek rozjazdu [W]:** serwer i tak odpowie, tylko częściej się wybudzi. To koszt, a nie utrata danych.
- **Historia: unknown.** Cel jest opisany w #8070, ale powodu braku wspólnej stałej nie znaleziono.
- **Wykonalność:** wystarczy test dokładnego tekstu po stronie klienta.

### K8. Kopia w R2 bez numeru wersji

- **Kształt:** wersji nie ma tylko „koperta”. Rekordy mają zapisany schemat i po wczytaniu przechodzą migrację (`DO:360-362`).
- **Historia: unknown.** Wczytywanie bez sprawdzenia istnieje od pierwszego publicznego commita.
- **Wykonalność:** dopisanie numeru jest tanie. Odrzucanie przy wczytaniu zmieniłoby zachowanie, bo stara tablica mogłaby się nie otworzyć.

## Osłony, które już działają w CI

- Testy jednostkowe wszystkich pakietów (`.github/workflows/checks.yml:136`), typy (`:81`) i raport publicznego API (`:92`).
- Raport API pilnuje podpisów, a nie zachowania.
- Testy serwera działają w Node, a nie w środowisku Cloudflare. Dwa istniejące testy tworzą obiekt bez konstruktora, więc jego pola trzeba podać ręcznie.

## Refactor opportunities (ranked)

### 1. K1: błąd odczytu przestaje udawać pustą bazę

- **Obecny → docelowy kształt:** połknięty wyjątek → jawny kontrakt „tylko brak tabeli znaczy: pusta baza”, a każdy inny błąd idzie do istniejącego ponawiania.
- **Czemu to miejsce:** jedyny kandydat, przy którym wchodzi w grę ciche skasowanie danych użytkownika, a zmiana ma kilka linii i gotowy wzorzec w repozytorium.
- **Trade-off:** to poprawka błędu, która zmienia zachowanie publicznego API. Nie wiadomo, czy taki błąd zdarza się na produkcji.
- **Blast radius:** jeden plik w `sync-core`, `DO`, trzy szablony i zewnętrzni użytkownicy SDK. `bemo-worker` nie, bo trzyma dane w pamięci.
- **Ścieżka:** testy obecnego zachowania → zawężenie w `hasBeenInitialized` → to samo w migracji i `getDocumentClock` → opcjonalnie jedno pytanie zamiast dwóch.
- **Pierwszy krok:** test z bazą, która rzuca błąd przy jednym odczycie, na obu drogach: `DO:323` i konstruktor.

### 2. K4: stan kopii zapasowej w jednym miejscu

- **Obecny → docelowy kształt:** luźne pola zerowane z pamięci → jeden obiekt lub metoda, która zna cały stan „co już zapisano”.
- **Czemu to miejsce:** najtańszy czysty refaktor, bez zmiany zachowania, w jednym pliku. Otwiera drogę do K3.
- **Trade-off:** dzisiejszy skutek pomyłki jest mały. Zysk to głównie bezpieczniejsze kolejne zmiany.
- **Blast radius:** tylko `DO`.
- **Ścieżka:** test wyniku przywracania → jedna metoda z tymi samymi przypisaniami → opcjonalnie grupowanie pól.
- **Pierwszy krok:** test, który ustawia wszystkie pola, wywołuje przywracanie i porównuje cały stan oraz zapisany klucz.

### 3. K3 w wąskiej wersji: wysyłka kopii do R2 poza klasą

- **Obecny → docelowy kształt:** trzy metody wysyłki w klasie → osobny moduł z zależnościami w parametrach, tak jak `versionChainWrite`.
- **Czemu to miejsce:** największy dług, ale najdroższa droga. Ten plaster jest tani, lecz sam zmniejsza klasę tylko o ok. 110 z 4226 linii.
- **Trade-off:** bez dalszych plastrów zysk jest skromny, a przeniesienie psuje historię pliku.
- **Blast radius:** tylko `sync-worker`. Kolejka połączeń z R2 musi pozostać wspólna.
- **Ścieżka:** atrapa R2 z wysyłką w częściach → testy wysyłki i awaryjnego zapisu → przeniesienie funkcji → dopiero potem decyzja o kolejnych plastrach.
- **Pierwszy krok:** rozszerzenie `SW/test/fakeR2.ts` o wysyłkę w częściach.

### Rozważone i odrzucone

| Kandydat | Dlaczego nie teraz                                                                 |
| -------- | ---------------------------------------------------------------------------------- |
| K2       | decyzja o produkcie, a nie o strukturze kodu; duży koszt w publicznym SDK          |
| K5       | dziś zgodne; wystarczy tani test zgodności, który może dołączyć do dowolnej zmiany |
| K6       | celowa, bezpieczna wartość domyślna z testem; ujednolicenie by zaszkodziło         |
| K7       | skutkiem rozjazdu jest koszt, nie utrata danych; wystarczy test tekstu             |
| K8       | rekordy mają wersję; do numeru koperty wrócić przy prawdziwej zmianie formatu      |

## Co poprawia raport z M4L3

1. **Błąd odczytu:** konstruktor czyści wiersze, a nie kasuje tabele. Przy trwałym błędzie dane chroni przypadkowy wyjątek, za to istnieje gorszy wariant z pustą tablicą.
2. **Przywracanie wersji:** ryzyko było zawyżone, bo kod wykrywa większość pominięć.
3. **`objectAccess`:** nie jest to „ciche uzgodnienie, którego nic nie pilnuje”. Są komentarz i test.
4. **Kopia w R2:** brakuje wersji koperty, a nie wersji danych.
5. **Listy typów:** to dwa składy tych samych zbiorów, a nie dwie niezależne listy.

## Weryfikacja twierdzeń (ast-grep)

`ast-grep` 0.51.4, commit `4ef85f278`. Zera potwierdzono przez `grep`. Wyniki nie podważają pozycji żadnego kandydata.

| Twierdzenie                                               | Werdykt       | Dowód                                                                                                   | Metoda                                                                       |
| --------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `hasBeenInitialized` ma 3 wywołania w kodzie poza testami | potwierdzone  | `DO:323`, `SC/SQLiteSyncStorage.ts:261`, `:389`; w testach 4                                            | `$X.hasBeenInitialized($$$)` i `grep`                                        |
| 3 szablony tworzą bazę bez kopii                          | potwierdzone  | `simple-server-example` i `socketio-server-example` (`rooms.ts:30`, `:31`), `TldrawDurableObject.ts:57` | `new SQLiteSyncStorage($$$)`, trzeci tylko przez `grep`, bo ma parametr typu |
| `persistToDatabase` ma 3 wywołania                        | potwierdzone  | `DO:483`, `:1449`, `:3471`                                                                              | `this.persistToDatabase($$$)`                                                |
| kopia zapasowa to 12 metod i ok. 450 linii                | doprecyzowane | 12 metod, 402 linie (podagent: ok. 450)                                                                 | reguła `kind: method_definition`, suma długości                              |
| 9 pól służy tylko kopii i przywracaniu                    | potwierdzone  | wszystkie użycia w `DO`, żadnego w innych plikach `SW`                                                  | `this.POLE = $V` i `grep`                                                    |
| przywracanie ustawia 6 pól i kasuje 1 klucz               | potwierdzone  | `DO:956`, `:960-965`                                                                                    | `this.POLE = $V` i odczyt                                                    |
| `_lastPersistedClock` nie jest zerowany przy przywracaniu | potwierdzone  | zapisy tylko w `DO:2264`, `:2277`                                                                       | `this._lastPersistedClock = $V`                                              |
| testy nie dotykają `persistToDatabase` ani `onRestore`    | potwierdzone  | 0 plików `*.test.ts` w `SW`                                                                             | `grep`                                                                       |
| `ping` jako stały tekst jest w 2 miejscach                | potwierdzone  | `DO:650`, `TldrawDurableObject.ts:50`                                                                   | `grep` po obu cudzysłowach                                                   |
| wartość domyślna „odczyt” jest tylko w jednym miejscu     | potwierdzone  | `SC/TLSocketRoom.ts:680`; „zapis” w 5 miejscach                                                         | `grep`                                                                       |

## Czego nie wiadomo

- Czy chwilowy błąd pojedynczego odczytu SQLite zdarza się na produkcji i czy serwer przeżywa go bez restartu. **Od tego zależy realna waga K1.**
- Jaki dokładnie komunikat o braku tabeli zwraca baza w Cloudflare. `mcp-app` zakłada `no such table`.
- Czy przerwanie konstruktora w połowie cofa wcześniejsze zapisy.
- Czy były wcześniejsze próby podziału klasy. Wyszukiwarka GitHuba słabo radzi sobie z takimi pytaniami, a prywatnych rozmów zespołu nie widać.
