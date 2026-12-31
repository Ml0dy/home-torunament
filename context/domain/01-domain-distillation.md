---
title: "M4L5: słownik domeny i różnice między PRD a kodem"
created: 2026-12-31
type: domain-distillation
---

# Słownik domeny i różnice między PRD a kodem

> Zadanie z modułu 4, lekcji 5, krok 1. Dotyczy aplikacji Domowy Turniej z tego repozytorium. To opis stanu, a nie plan: kod się nie zmienił.

**Najważniejszy wniosek:** kod dobrze oddaje PRD. Prawie wszystkich reguł pilnuje sama baza. Wyjątkiem jest ochrona zapisanego wyniku przed cichym nadpisaniem: stoi za nią tylko serwis aplikacji.

## Źródła i ograniczenia

- **Dokumenty:** `context/foundation/prd.md`, `context/foundation/roadmap.md`, `README.md` i zarchiwizowane plany.
- **Kod:** `src/`, `supabase/migrations/`, a do oceny testów `scripts/` i `tests/e2e/`.
- **Jedna sesja czytała dokumenty i kod.** Zgodność nazw mogła więc wypaść trochę za dobrze. Słowa z kodu policzono wyszukiwaniem, żeby to ograniczyć.
- Testów nie uruchamiano na potrzeby tego dokumentu.

**Skróty w cytatach**

| Skrót            | Plik                                                         |
| ---------------- | ------------------------------------------------------------ |
| `PRD`            | `context/foundation/prd.md`                                  |
| `ROADMAP`        | `context/foundation/roadmap.md`                              |
| `SQL-turnieje`   | `supabase/migrations/20261223150434_create_tournaments.sql`  |
| `SQL-uczestnicy` | `supabase/migrations/20261224084623_create_participants.sql` |
| `SQL-start`      | `supabase/migrations/20261224133500_start_tournament.sql`    |
| `SQL-usuwanie`   | `supabase/migrations/20261226093600_delete_tournament.sql`   |
| `SQL-wyniki`     | `supabase/migrations/20261226095507_match_results.sql`       |
| `POSTEP`         | `src/components/tournaments/TournamentProgress.tsx`          |

## 1. Wspólny język

| Pojęcie               | Co znaczy                                                             | Źródło        | W kodzie                                                                             |
| --------------------- | --------------------------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------ |
| Organizator           | Właściciel konta i turniejów, jedyna rola                             | `PRD:133`     | `owner_id` (`SQL-turnieje:6`), w sesji `user`                                        |
| Turniej               | Skład, terminarz i wyniki jednej rozgrywki                            | `PRD:80`      | `Tournament` (`src/types.ts:1`)                                                      |
| Uczestnik             | Osoba w składzie, bez konta                                           | `PRD:91`      | `Participant` (`src/types.ts:10`)                                                    |
| Gracz                 | Ta sama osoba, gdy mowa o meczach                                     | `PRD:125`     | `players` (`src/lib/services/schedule.ts:89`)                                        |
| Skład                 | Uczestnicy turnieju, od startu niezmienni                             | `PRD:96`      | brak osobnego typu; `roster` w `SQL-start:107`                                       |
| Start                 | Losowanie, zapis terminarza i zamknięcie składu                       | `PRD:96`      | `start_tournament` (`SQL-start:73`), `startedAt` (`src/types.ts:7`)                  |
| Terminarz             | Wszystkie mecze każdy z każdym, w kolejkach                           | `PRD:125`     | `drawSchedule` (`src/lib/services/schedule.ts:89`)                                   |
| Kolejka               | Mecze, w których nikt nie gra dwa razy                                | `PRD:125`     | `round`, tylko numer (`src/types.ts:18`)                                             |
| Pauza                 | Kolejka bez meczu przy nieparzystej liczbie graczy                    | `PRD:125`     | `findPausing` (`src/lib/services/schedule.ts:109`), liczona, nie zapisana            |
| Mecz                  | Para graczy z miejscem w terminarzu                                   | `PRD:125`     | `Match` (`src/types.ts:15`)                                                          |
| Najbliższy mecz       | Pierwszy nierozegrany według terminarza                               | `PRD:100`     | `findNextMatch` (`src/lib/services/standings.ts:97`)                                 |
| Wynik                 | Dwie różne nieujemne liczby całkowite a : b                           | `PRD:127`     | trzy typy, zobacz D-01                                                               |
| Korekta               | Zastąpienie zapisanego wyniku                                         | `PRD:107`     | `correctResult` (`src/lib/services/results.ts:161`)                                  |
| Wyczyszczenie         | Powrót meczu do nierozegranych                                        | `PRD:109`     | `clearResult` (`src/lib/services/results.ts:171`)                                    |
| Punkt                 | 1 za wygraną, 0 za porażkę                                            | `PRD:127`     | `points` (`src/lib/services/standings.ts:15`)                                        |
| Małe punkty           | Liczby z wyników meczów, zdobyte i stracone                           | `PRD:127`     | `scored`, `conceded` (`src/lib/services/standings.ts:20-21`)                         |
| Bilans                | Małe punkty zdobyte minus stracone                                    | `PRD:127`     | `balance` (`src/lib/services/standings.ts:22`)                                       |
| Tabela                | Kolejność graczy policzona z wyników                                  | `PRD:111`     | `calculateStandings` (`src/lib/services/standings.ts:61`), nigdy nie jest zapisywana |
| Mini-tabela           | Punkty i bilans tylko z meczów między graczami z równą liczbą punktów | `PRD:129`     | `mini` (`src/lib/services/standings.ts:77`)                                          |
| Dogrywka              | Dodatkowe mecze 3+ graczy z równą liczbą punktów                      | `PRD:113`     | **BRAK w kodzie**                                                                    |
| Turniej zakończony    | Wszystkie mecze rozegrane; PRD opisuje warunek, bez nazwy             | `PRD:129`     | **BRAK w kodzie** jako stan; jest tylko napis (`POSTEP:248`)                         |
| Zmiana nazwy turnieju | Edycja nazwy po utworzeniu                                            | `PRD:84`      | **BRAK w kodzie**                                                                    |
| Drabinka pucharowa    | Przegrany odpada, zwycięzca gra dalej                                 | `ROADMAP:217` | **BRAK w kodzie**; jest zapowiedź (`src/components/Welcome.astro:34`)                |
| Własne zasady         | Punktacja i kryteria ustalane przez organizatora                      | `ROADMAP:218` | **BRAK w kodzie**; jest zapowiedź (`src/components/Welcome.astro:40`)                |

Dla pozycji „BRAK” przeszukano `src/` i `supabase/migrations/` pod kątem słów: `finish`, `zakończ`, `completed`, `tiebreak`, `dogryw`, `playoff`, `rename`, `knockout`, `bracket`, `drabin`, `rules`, `zasad`. Trafienia `rename` i `rules` dotyczą uczestników oraz sprawdzania danych, a nie tych pojęć.

### Słowa o dwóch znaczeniach

| Słowo      | Znaczenie 1                                                  | Znaczenie 2                                                                    | Granica            |
| ---------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------ | ------------------ |
| **punkty** | w tabeli: 1 za wygraną (`PRD:127`)                           | w meczu: „małe punkty”, np. 11 z wyniku 11 : 7 (`PRD:106`)                     | Tabela i Wyniki    |
| **remis**  | w meczu: niedozwolony (`PRD:127`)                            | w tabeli: równa liczba punktów (`src/components/Welcome.astro:42`)             | Tabela i Wyniki    |
| **mecz**   | w terminarzu: kto z kim i kiedy, niezmienny (`SQL-start:10`) | w wynikach: liczby, które można poprawiać (`SQL-wyniki:4-6`)                   | Terminarz i Wyniki |
| **result** | wynik meczu (`src/lib/services/results.ts:18`)               | czy zapis się udał: `SaveResult` (`src/components/hooks/useParticipants.ts:6`) | Domena i technika  |

Kod rozdziela oba znaczenia **punktów** na `points` i `scored`, a tabela na ekranie ma osobne kolumny „Pkt” i „MP”. **Remis** nie jest rozdzielony i to on będzie mylił przy własnych zasadach.

## 2. Podział domeny

| Obszar                 | Rodzaj     | Dlaczego                                                                                                                     |
| ---------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Terminarz              | Core       | Połowa wartości produktu (`PRD:24`) i osobny guardrail (`PRD:51`)                                                            |
| Wyniki i korekty       | Core       | Bezpieczna korekta to druga rzecz, której nie dają inne narzędzia (`PRD:24`)                                                 |
| Tabela                 | Core       | Guardrail zgodności z wynikami (`PRD:52`) i własna kolejność kryteriów (`PRD:129`)                                           |
| Turniej i skład        | Core       | Decyzja właściciela: bez graczy nie ma kto z kim grać. Agent proponował Supporting, bo samo dodawanie osób nie jest przewagą |
| Usuwanie turnieju      | Supporting | Chroni przed pomyłką (`PRD:86`), nie jest celem                                                                              |
| Konta, sesje, izolacja | Generic    | Typowe rozwiązanie, które dostarcza Supabase; wymagane przez `PRD:75`                                                        |

**Ocena właściciela (2026-12-31):** skład, terminarz, wyniki i tabela to jeden spójny przebieg ligi: każdy gra z każdym, a wyniki i tabela wyłaniają zwycięzcę. „Aplikacja składa się na kilka funkcjonalności i wszystkie spójnie są o wiele mocniejsze od Excela”. Zgadza się to z PRD, które widzi wartość w połączeniu terminarza i wyników w jednym miejscu (`PRD:24`).

## 3. Reguły, które muszą być zawsze prawdziwe

| ID   | Reguła                                                            | Źródło    | Kto pilnuje                                                                                                               | Status                                                    |
| ---- | ----------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| N-01 | Każdy gra z każdym raz, najwyżej raz w kolejce, z równymi pauzami | `PRD:51`  | baza przy starcie (`SQL-start:129-141`) i generator (`src/lib/services/schedule.ts:89`)                                   | egzekwowana                                               |
| N-02 | Po starcie skład i terminarz się nie zmieniają                    | `PRD:96`  | wyzwalacz (`SQL-start:65`) i brak prawa zapisu do meczów poza wynikiem (`SQL-wyniki:23`)                                  | egzekwowana                                               |
| N-03 | Wynik to dwie różne nieujemne liczby całkowite albo nic           | `PRD:127` | baza (`SQL-wyniki:7-9`), serwis (`src/lib/services/results.ts:58`), formularz (`POSTEP:158`)                              | egzekwowana                                               |
| N-04 | Potwierdzony wynik nie znika bez wiedzy organizatora              | `PRD:119` | tylko serwis: warunek w zapisie (`src/lib/services/results.ts:137-138`); baza przyjmie zmianę bez niego (`SQL-wyniki:13`) | egzekwowana w jednej warstwie                             |
| N-05 | Tabela zawsze odpowiada wynikom                                   | `PRD:52`  | liczona od nowa z meczów (`src/components/tournaments/Standings.tsx:59`)                                                  | egzekwowana na ekranie, który zapisuje; drugi ekran: D-03 |
| N-06 | W składzie jest 3–16 osób o różnych imionach                      | `PRD:91`  | baza (`SQL-uczestnicy:14`, `SQL-uczestnicy:24`, `SQL-start:100`)                                                          | egzekwowana                                               |
| N-07 | Organizator widzi i zmienia tylko swoje dane                      | `PRD:134` | reguły dostępu w bazie, np. `SQL-turnieje:15-21`                                                                          | egzekwowana                                               |
| N-08 | Usunięcie rozpoczętego turnieju wymaga jego nazwy                 | `PRD:86`  | funkcja bazy (`SQL-usuwanie:43-47`)                                                                                       | egzekwowana                                               |

**Kandydaci na agregaty**

- **Turniej** pilnuje N-01, N-02, N-06 i N-08. Tę rolę pełnią już funkcje i wyzwalacze w bazie.
- **Wynik meczu** powinien pilnować N-03 i N-04 razem. Dziś N-03 jest w bazie, a N-04 nie.
- **Tabela nie jest agregatem.** To obliczenie bez własnego stanu, więc nie może się rozjechać z zapisanymi wynikami.

## 4. Różnice między PRD a kodem

| ID   | Dokument mówi                                                                                                   | Kod robi                                                                                                                                                                                                                                                                                                                             | Co naprawić |
| ---- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| D-01 | Wynik to jedno pojęcie: para a : b (`PRD:127`)                                                                  | Ta sama para ma nazwy `Result` (`src/lib/services/results.ts:18`) i `Score` (`src/lib/services/result-drafts.ts:13`), a `MatchResult` (`src/lib/services/standings.ts:6`) to para razem z graczami                                                                                                                                   | kod         |
| D-02 | Organizator nigdy nie traci potwierdzonego zapisu (`PRD:119`)                                                   | Baza pozwala właścicielowi nadpisać wynik bez sprawdzenia, co było wcześniej (`SQL-wyniki:13-23`). Pilnuje tego tylko serwis                                                                                                                                                                                                         | decyzja     |
| D-03 | Tabela nigdy nie pokazuje stanu nieaktualnego (`PRD:52`)                                                        | Drugi otwarty ekran pokazuje stary stan do własnego zapisu lub odświeżenia. To świadoma decyzja z S-05 (`context/archive/2026-12-27-correct-and-clear-results/plan.md:32`)                                                                                                                                                           | dokument    |
| D-04 | Wynik, imię i nazwa turnieju bez górnej granicy (`PRD:105`, `PRD:91`, `PRD:80`)                                 | Granice to 999 (`SQL-wyniki:8`), 30 (`SQL-uczestnicy:8`) i 80 (`SQL-turnieje:7`). Zapisane decyzje: wynik `context/archive/2026-12-26-first-result-live-standings/plan-brief.md:22`, imię `context/archive/2026-12-24-tournament-participants/plan-brief.md:24`, nazwa `context/archive/2026-12-23-own-tournaments/plan-brief.md:25` | dokument    |
| D-05 | „Remisów nie ma” (`PRD:127`)                                                                                    | Strona główna pisze o „remisie w tabeli” (`src/components/Welcome.astro:42`), czyli o równej liczbie punktów                                                                                                                                                                                                                         | kod (tekst) |
| D-06 | Mini-tabela dla graczy z równą liczbą punktów (`PRD:129`), bez słowa o tym, co po częściowym rozdzieleniu grupy | Liczona raz dla całej grupy (`src/lib/services/standings.ts:77`). Zapisana decyzja: `context/archive/2026-12-26-first-result-live-standings/plan-brief.md:21`                                                                                                                                                                        | dokument    |
| D-07 | Dogrywka rusza „po rozegraniu wszystkich meczów” (`PRD:113`)                                                    | Koniec turnieju nie ma nazwy; wynika z braku najbliższego meczu (`POSTEP:248`)                                                                                                                                                                                                                                                       | decyzja     |
| D-08 | MVP bez drabinki i z jedną punktacją (`PRD:142`, `PRD:127`)                                                     | Strona zapowiada drabinkę i własne zasady (`src/components/Welcome.astro:34-43`). Późniejsza decyzja: `ROADMAP:217-218`                                                                                                                                                                                                              | dokument    |

**To nie są różnice:** zmiana nazwy turnieju i dogrywka są w PRD jako nice-to-have, a roadmapa świadomie je odkłada (`ROADMAP:222-223`).

## 5. Co warto poprawić najpierw

Ryzyko jest dziś małe: do bazy pisze tylko ta aplikacja, a ona zawsze używa serwisu.

| Miejsce | Co                            | Wartość                                       | Ryzyko dziś                                       | Gotowe, gdy…                                                                                                  |
| ------- | ----------------------------- | --------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| 1       | **Wynik meczu** (N-04, D-02)  | wysoka: korekty są sednem produktu (`PRD:24`) | średnie: nowa ścieżka zapisu może pominąć warunek | test w `scripts/rls.mjs` pokazuje, że baza odrzuca zmianę wyniku bez podania poprzedniego                     |
| 2       | **Jedna nazwa wyniku** (D-01) | średnia: mniej pomyłek przy własnych zasadach | małe                                              | para a : b ma w `src/` jedną definicję typu, a pozostałe miejsca ją importują                                 |
| 3       | **Turniej** (N-01, N-02)      | wysoka                                        | bardzo małe: pilnuje baza i testy                 | nic do zrobienia; przy drabince sprawdzić ponownie, bo reguła „każdy z każdym” przestanie dotyczyć wszystkich |

**Pierwsze miejsce ma wynik meczu**, bo łączy najważniejszą obietnicę produktu z jedyną regułą, której nie pilnuje baza.

### Pytania do właściciela produktu

1. Czy PRD ma mówić wprost, że drugi ekran odświeża się dopiero przy zapisie lub ręcznie (D-03)? **Odpowiedź (2026-12-31): tak.** Podgląd na żywo, przydatny przy kilku meczach naraz, to pomysł poza MVP.
2. Czy dopisać do PRD granice 999, 30 i 80 oraz liczenie mini-tabeli raz dla całej grupy (D-04, D-06)? **Odpowiedź (2026-12-31):** granice zostają i warto je opisać, ale przy danych, a nie w PRD. Mini-tabela zostaje liczona raz: „spełnia MVP i tak miało być”.
3. Jak nazwać równą liczbę punktów w tabeli, żeby nie używać słowa „remis” (D-05)? Propozycja: „równa liczba punktów”. **Odpowiedź (2026-12-31):** „równa liczba punktów”, bo remis jest obecnie niemożliwy.
4. Czy turniej ma mieć nazwany koniec, np. „zakończony”, i czy po nim można poprawiać wyniki (D-07)? **Odpowiedź (2026-12-31):** na później. Dla domowego turnieju tabela wystarczy, a wyraźny koniec będzie „fajnym dodatkiem” przy rozwoju aplikacji.
