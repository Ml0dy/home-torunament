---
title: "M4L5: ochrona zapisanego wyniku w jednym miejscu"
created: 2026-12-31
type: refactor-plan
---

# Ochrona zapisanego wyniku w jednym miejscu

> Zadanie z modułu 4, lekcji 5, krok 2. To plan, kod się nie zmienił. Numery reguł (N) i różnic (D) pochodzą z `context/domain/01-domain-distillation.md`.

**W skrócie:** reguła „potwierdzony wynik nie znika bez wiedzy organizatora” dziś działa, ale pilnuje jej tylko serwis aplikacji. Plan przenosi ją do funkcji w bazie, przez którą musi przejść każda zmiana wyniku.

## 1. Którą regułę wybrać

Oceny są w skali: niska, średnia, wysoka.

| Reguła                                           | Jak ważna dla produktu | W ilu miejscach żyje         | Jak dobrze pilnowana                    |
| ------------------------------------------------ | ---------------------- | ---------------------------- | --------------------------------------- |
| N-01 pełny terminarz                             | wysoka                 | generator i baza             | wysoka                                  |
| N-02 niezmienny skład i terminarz                | wysoka                 | baza                         | wysoka                                  |
| N-03 poprawny wynik                              | wysoka                 | formularz, serwis, baza      | wysoka                                  |
| **N-04 wynik nie znika bez wiedzy organizatora** | **wysoka**             | **ekran, trasa API, serwis** | **średnia: baza przyjmie każdą zmianę** |
| N-05 tabela zgodna z wynikami                    | wysoka                 | jedno obliczenie             | wysoka na ekranie, który zapisuje       |
| N-06 skład 3–16 osób o różnych imionach          | średnia                | formularz, serwis, baza      | wysoka                                  |
| N-07 tylko własne dane                           | wysoka                 | baza                         | wysoka                                  |
| N-08 nazwa przy usuwaniu                         | średnia                | formularz i baza             | wysoka                                  |

**Wybór: N-04.** PRD obiecuje, że organizator „nigdy nie traci potwierdzonego zapisu” (`context/foundation/prd.md:119`), a częste i bezpieczne korekty to jeden z dwóch powodów powstania aplikacji (`context/foundation/prd.md:24`). To jedyna ważna reguła, której baza nie zna.

## 2. Gdzie reguła jest dziś

| Warstwa   | Co robi                                                            | Miejsce                                                            | Ocena              |
| --------- | ------------------------------------------------------------------ | ------------------------------------------------------------------ | ------------------ |
| Ekran     | zapamiętuje wynik widoczny przy otwarciu formularza                | `src/components/tournaments/TournamentProgress.tsx:86`             | potrzebne          |
| Ekran     | wybiera rodzaj żądania: zapis, korekta, czyszczenie                | `src/components/hooks/useResults.ts:43`                            | potrzebne          |
| Ekran     | po odpowiedzi zamyka formularze, których mecz się zmienił          | `src/lib/services/result-drafts.ts:55`                             | potrzebne          |
| Trasa API | przekazuje żądanie do jednej z trzech funkcji                      | `src/pages/api/tournaments/[id]/matches/[matchId]/result.ts:43-47` | bez reguły, dobrze |
| Serwis    | pierwszy zapis tylko do meczu bez wyniku                           | `src/lib/services/results.ts:98`                                   | **strażnik nr 1**  |
| Serwis    | korekta i czyszczenie tylko przy zgodnym poprzednim wyniku         | `src/lib/services/results.ts:137-138`                              | **strażnik nr 2**  |
| Baza      | pozwala właścicielowi zmienić obie liczby bez pytania o poprzednie | `supabase/migrations/20261226095507_match_results.sql:13-23`       | **nie zna reguły** |

**Co jest w porządku:** ekran nie jest jedynym strażnikiem, a warunek jest częścią zapisu, więc z dwóch jednoczesnych zmian uda się jedna. Potwierdzają to testy serwisu, bazy i przeglądarki (`scripts/results.test.mjs:74`, `scripts/rls.mjs:796`, `tests/e2e/two-devices.spec.ts:29`).

**Co jest słabe:**

- **Nowy kod może pominąć warunek.** Baza przyjmie zapis, a test bazy sam dopisuje warunek do żądania (`scripts/rls.mjs:812`), więc tego nie wykryje.
- **Odmowa jest cicha.** Gdy warunek nie pasuje, baza zgłasza sukces i zero zmienionych wierszy. Serwis musi pamiętać, żeby to sprawdzić (`src/lib/services/results.ts:145`).
- **Są dwie prawie takie same funkcje**, `saveResult` i `changeResult` (`src/lib/services/results.ts:82`, `src/lib/services/results.ts:118`). Pierwszy zapis to przecież zmiana z „brak wyniku”.

## 3. Projekt: jeden strażnik

**Agregat: wynik meczu.** Ma jedną operację, „zmień z tego, co widziałem, na to, co chcę”. Obejmuje ona pierwszy zapis, korektę i czyszczenie.

| Sytuacja                                      | Odpowiedź                                                |
| --------------------------------------------- | -------------------------------------------------------- |
| mecz ma wynik, który widział organizator      | zmiana zapisana                                          |
| mecz ma już wynik, który organizator chce     | sukces bez zmiany: powtórka po utraconej odpowiedzi      |
| mecz ma jakikolwiek inny wynik                | błąd `result_changed`, nic się nie zmienia               |
| mecz nie istnieje albo należy do kogoś innego | błąd `match_not_found`, taka sama odpowiedź w obu razach |
| remis, liczba spoza 0–999, tylko jedna strona | odrzucają istniejące ograniczenia bazy                   |

**Baza** (szkic, nie gotowa migracja):

```sql
create function change_result(p_tournament_id, p_match_id,
  p_expected_first, p_expected_second, p_first, p_second) returns void
  -- security definer: omija RLS, więc sama sprawdza właściciela, jak start_tournament
  update matches set first_score = p_first, second_score = p_second
    where <mecz tego turnieju i tego właściciela>
      and (first_score, second_score) is not distinct from (p_expected_first, p_expected_second);
  if found then return;
  <odczytaj obecny wynik>
  brak meczu              -> raise 'match_not_found'
  obecny = chciany        -> return
  w pozostałych sytuacjach -> raise 'result_changed'
```

Warunek i zapis są jednym poleceniem w jednej transakcji. Funkcja blokuje tylko ten jeden mecz, jak dzisiejszy zapis, więc nie zmienia kolejności blokad przy usuwaniu turnieju.

**Serwis:** jedna funkcja `changeResult(expected, wanted)`, gdzie `null` znaczy „brak wyniku”. Tłumaczy błędy bazy na obecne kody odpowiedzi. Projekt zwraca kody błędów zamiast rzucać wyjątki i tak zostaje. Trasa API, komunikaty i ekran się nie zmieniają.

**Typ:** para a : b dostaje jedną nazwę, `Score`, w jednym pliku. Zamyka to D-01.

## 4. Przed i po

| Miejsce                                                                  | Dziś                                       | Po zmianie                      |
| ------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------- |
| `src/lib/services/results.ts:82`, `src/lib/services/results.ts:118`      | dwa zapisy z osobnymi warunkami            | jedno wywołanie `change_result` |
| `src/lib/services/results.ts:145`                                        | sprawdzanie liczby zmienionych wierszy     | nazwany błąd z bazy             |
| `supabase/migrations/20261226095507_match_results.sql:23`                | właściciel może zmienić wynik bezpośrednio | tylko przez funkcję             |
| `src/lib/services/results.ts:18`, `src/lib/services/result-drafts.ts:13` | dwie nazwy tej samej pary                  | jeden typ `Score`               |

## 5. Plan faz

| Faza | Co powstaje                                                                        | Tryb | Pierwszy czerwony test                                                               |
| ---- | ---------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------ |
| 1    | nowa migracja z funkcją `change_result`; stary sposób nadal działa                 | TDD  | `scripts/rls.mjs`: zmiana z nieaktualnym poprzednim wynikiem zwraca `result_changed` |
| 2    | serwis używa funkcji, jeden typ `Score`, jedna funkcja zamiast dwóch               | TDD  | `scripts/results.test.mjs`: pierwszy zapis i korekta idą przez `change_result`       |
| 3    | **osobny PR po wdrożeniu fazy 2:** odebranie prawa do bezpośredniego zapisu wyniku | TDD  | `scripts/rls.mjs`: bezpośrednia zmiana wyniku przez właściciela jest odrzucona       |

**Dlaczego faza 3 musi być osobno:** CI nakłada migracje przed wdrożeniem aplikacji (`.github/workflows/ci.yml:133`). Gdyby odebrać prawo w tym samym PR-ze, działająca jeszcze stara wersja przez chwilę nie mogłaby zapisywać wyników.

**Wycofanie:** fazy 1 i 2 cofa zwykły revert kodu, a nieużywana funkcja może zostać w bazie. Fazę 3 cofa nowa migracja, która oddaje prawo zapisu.

### Przypadki testowe

| Poprzednio widziany | W bazie | Chciany | Oczekiwany skutek      |
| ------------------- | ------- | ------- | ---------------------- |
| brak                | brak    | 11 : 7  | zapisany 11 : 7        |
| 11 : 7              | 11 : 7  | 7 : 11  | zapisany 7 : 11        |
| 11 : 7              | 11 : 7  | brak    | mecz nierozegrany      |
| 11 : 7              | 7 : 11  | 7 : 11  | sukces, bez zmiany     |
| brak                | 11 : 7  | 7 : 11  | odmowa, zostaje 11 : 7 |
| 11 : 7              | 11 : 9  | 7 : 11  | odmowa, zostaje 11 : 9 |
| 11 : 7              | brak    | 7 : 11  | odmowa, nadal brak     |
| 11 : 7              | 11 : 9  | brak    | odmowa, zostaje 11 : 9 |
| 11 : 7              | 11 : 7  | 8 : 8   | odrzucony remis        |

Do tego: cudzy i nieistniejący mecz dają tę samą odpowiedź, niezalogowana osoba nie może wywołać funkcji, a z pięciu jednoczesnych zmian udaje się jedna.

**Nowe nazwy, na których będzie polegał kod:** `change_result`, `result_changed`, `match_not_found`, `Score`.

## 6. Czy warto to robić teraz

**Przemawia za:** reguły nie da się wtedy pominąć, znika powtórzony kod, a nowa ścieżka zapisu, np. dogrywka albo drabinka, dostaje ochronę od razu.

**Przemawia przeciw:** dziś jest jedno miejsce zapisu, poprawne i przetestowane. Zmiana dotyka najważniejszej operacji i wymaga dwóch wdrożeń.

**Propozycja agenta:** zrobić to jako pierwszy krok następnego etapu, przed drugą ścieżką zapisu wyniku, a nie teraz.

**Decyzja właściciela (2026-12-31):** dopiero przed dogrywką lub drabinką. „Jest to ważny punkt, ale nie wpływający na MVP”.

## Czego nie sprawdzono

- Szkic SQL nie był uruchomiony.
- Dzisiejsze testy bazy zapisują wyniki bezpośrednio, więc faza 3 wymaga przepisania części `scripts/rls.mjs`. Rozmiaru tej pracy nie oszacowano.
