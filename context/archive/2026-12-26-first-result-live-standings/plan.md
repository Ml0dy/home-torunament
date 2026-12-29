# Pierwszy wynik i tabela na bieżąco (S-04) — plan implementacji

## Overview

Organizator zapisuje wynik meczu i od razu widzi przeliczoną tabelę oraz wyróżniony najbliższy nierozegrany mecz. Wynik równy jest odrzucany z komunikatem. Plan realizuje FR-010, FR-013, FR-014 i FR-002 dla wyników oraz etap 1 z `context/foundation/test-plan.md` (ryzyka 1 i 6).

## Current State Analysis

- `matches` przechowuje pary i kolejność, bez wyniku. Klient może ją tylko czytać (`supabase/migrations/20261224133500_start_tournament.sql`).
- Terminarz renderuje serwer (`src/components/tournaments/Schedule.astro`), a strona pobiera skład i mecze (`src/pages/tournaments/[id].astro`).
- Trasy danych mają wspólny kształt: `locals.supabase`, walidacja, serwis i odpowiedź `{ error, message }` (`src/pages/api/tournaments/[id]/start.ts`, `src/lib/services/participants.ts`).
- Czystą logikę sprawdza `node --test` (`scripts/schedule.test.mjs`), bazę `scripts/rls.mjs`, a trasy `scripts/smoke.mjs`.
- Równolegle powstaje S-06 (`feat/delete-tournament`). Jego migracja wchodzi na `master` pierwsza.

## Desired End State

Strona rozpoczętego turnieju pokazuje kolejno: najbliższy mecz z polami wyniku, tabelę i terminarz z wynikami. Po zapisie wszystkie trzy części odpowiadają stanowi z bazy, także po odświeżeniu, po „Wstecz” i na innym urządzeniu. Drugie konto i niezalogowana osoba nie przeczytają ani nie zapiszą wyniku. Potwierdzają to `npm run test:unit`, `npm run test:rls`, `npm run smoke` i ręczne sprawdzenie na telefonie.

### Key Discoveries:

- `Intl.Collator("pl")` działa w workerd tak samo jak w Node (sprawdzone 2026-12-26): Cyryl, Ćma, Łukasz, Ola, Źrebak, Żaneta.
- Pominięcie kryteriów 2–3 przy braku meczów w grupie nie wymaga osobnej reguły: wszyscy mają wtedy w mini-tabeli zero punktów i zerowy bilans.
- Zmiana samych kolumn wyniku nie dotyka kluczy obcych, więc blokuje tylko wiersz meczu. Nie zmienia to kolejności blokad ze startu i z usuwania w S-06.
- Test „A cannot change matches” w `scripts/rls.mjs` zmienia `round`, więc ma nadal przechodzić po dodaniu prawa do kolumn wyniku.
- Serwis może importować `@/` jako wartości, ale plik testowany przez Node tylko jako typy (`CLAUDE.md`, „Testing”).

## What We're NOT Doing

- Poprawianie i czyszczenie wyniku (S-05). Do tego czasu błędnego wyniku nie da się poprawić w aplikacji.
- Usuwanie turnieju (S-06). Nie zmieniamy jego plików, w tym komponentu, trasy, migracji i sekcji testów.
- Ponowne liczenie mini-tabeli dla części grupy, która nadal jest równa. Mini-tabelę liczymy raz dla całej grupy z równą liczbą punktów.
- Dogrywka (FR-015), historia zmian, automatyczne odświeżanie drugiego ekranu i ogłaszanie zwycięzcy turnieju.
- Testy w przeglądarce (etap 2 planu testów) i nowe zależności.
- Tabela zapisana w bazie: zawsze liczymy ją z meczów.

## Implementation Approach

Tabelę liczy czysta funkcja, zawsze od zera z listy meczów. Tej samej funkcji używają serwer przy wczytaniu strony i przeglądarka po zapisie. Wynik jest w dwóch kolumnach w `matches`. Właściciel może zmienić tylko te kolumny, a serwis zapisuje je jednym poleceniem z warunkiem „mecz nie ma jeszcze wyniku”. API odsyła aktualną listę meczów, więc ekran nigdy nie dolicza niczego sam. Całość trafia na `master` jednym PR-em, po migracji S-06.

## Critical Implementation Details

- **Ograniczenie z pustymi wartościami:** w Postgresie `check` przechodzi, gdy warunek daje `NULL`. Zakres i zakaz remisu nie wykryją więc wyniku z jedną pustą stroną. Potrzebne jest osobne ograniczenie liczące puste wartości, np. `num_nulls(first_score, second_score) in (0, 2)`.
- **Kolejność migracji:** znacznik czasu nowej migracji nadajemy dopiero po dołączeniu `origin/master` z migracją S-06. Lokalna baza jest wspólna, więc migrację nakłada `npx supabase migration up`, bez `db reset`.
- **Wpisany tekst przy zmianie układu:** wersje robocze trzymamy według id meczu w komponencie nadrzędnym. Mecz otwarty w terminarzu może po innym zapisie przejść na górę strony i nie może zgubić wpisanych liczb. Pola kolejnego meczu zaczynają się puste.
- **Teksty dla smoke testu:** React wstawia komentarze HTML między sąsiednie fragmenty tekstu. Podsumowanie „Uczestnicy: … · Mecze: … · Kolejki: …” i „Pauzuje: …” muszą być pojedynczymi napisami, a mecze jedynymi elementami `<li>` w sekcji terminarza.

## Phase 1: Logika tabeli

**Tryb:** TDD (`/10x-tdd`)

**Pierwszy czerwony test:** po meczach Ania–Bartek 1 : 0 i Bartek–Celina 9 : 0 kolejność to Ania, Bartek, Celina, mimo że Bartek ma lepszy bilans.

### Overview

Czyste funkcje liczące tabelę i wskazujące najbliższy mecz, sprawdzone na przykładach policzonych ręcznie. Bez bazy i bez zmian na ekranie.

### Changes Required:

#### 1. Tabela i najbliższy mecz

**File**: `src/lib/services/standings.ts`

**Intent**: Policzyć tabelę według PRD „Business Logic” i wskazać pierwszy nierozegrany mecz.

**Contract**: `calculateStandings(participants, matches)` zwraca uporządkowane wiersze: uczestnik, punkty, rozegrane, wygrane, porażki, małe punkty zdobyte, stracone i bilans. `findNextMatch(matches)` zwraca mecz z najniższą kolejką, potem pozycją, albo `null`. Wejściem jest własny, minimalny typ meczu z `firstScore` i `secondScore` typu `number | null`; typ `Match` zmienia dopiero faza 3. Funkcje nie zmieniają danych wejściowych, a wynik nie zależy od ich kolejności. Plik nie importuje Astro, Supabase ani wartości przez `@/`.

Kolejność: (1) punkty; (2) punkty w mini-tabeli całej grupy z równą liczbą punktów; (3) bilans w mini-tabeli; (4) bilans ogólny; (5) małe punkty zdobyte ogółem; (6) imię według polskiego alfabetu, bez względu na wielkość liter.

#### 2. Przykłady policzone ręcznie

**File**: `scripts/standings.test.mjs`

**Intent**: Udowodnić każde kryterium osobno, tak żeby pominięcie lub zamiana kryteriów dawały czerwony test.

**Contract**: Każdy przykład podaje uczestników w innej kolejności niż oczekiwana. Oczekiwane wartości pochodzą z tej tabeli, nie z wyniku funkcji.

| #   | Co sprawdza                                     | Mecze                                                | Oczekiwana kolejność i powód                                                                                        |
| --- | ----------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1   | Dwie osoby: bezpośredni mecz przed bilansem     | A–B 1:0, B–C 9:0                                     | A, B, C. A i B mają po 1 pkt, A wygrał bezpośrednio. Bilans ogólny: A +1, B +8.                                     |
| 2   | Trzy osoby: punkty mini-tabeli przed bilansem   | A–B 1:0, A–C 1:0, B–C 9:0, B–D 9:0, C–D 1:0, C–E 1:0 | A, B, C, E, D. Mini-tabela: A 2 pkt (+2), B 1 pkt (+8), C 0 pkt (−10). E ma bilans −1, D −10.                       |
| 3   | Cykl A>B>C>A: bilans mini-tabeli liczonej raz   | A–B 3:0, B–C 2:0, C–A 1:0, A–D 1:0, B–D 1:0, C–D 5:0 | A, C, B, D. Mini-tabela: po 1 pkt, bilans A +2, B −1, C −1. Dalej bilans ogólny: C +4, B 0, choć B wygrał z C.      |
| 4   | Cykl równy w mini-tabeli: bilans, potem zdobyte | A–B 1:0, B–C 1:0, C–A 1:0, A–D 5:0, B–D 7:2, C–D 6:0 | C, B, A, D. Mini-tabela równa (po 1 pkt, bilans 0). Bilans ogólny: C +6, A i B po +5. Zdobyte: B 8, A 6.            |
| 5   | Grupa bez rozegranego meczu między sobą         | A–B 3:1, C–D 9:0                                     | C, A, B, D. A i C (po 1 pkt): bilans C +9, A +2. B i D (po 0 pkt): bilans B −2, D −9.                               |
| 6   | Grupa z częścią rozegranych meczów              | A–B 2:0, B–D 9:0, C–D 1:0                            | A, C, B, D. Mini-tabela: A 1 pkt, C 0 pkt (bilans 0), B 0 pkt (bilans −2). Bilans ogólny B +7 nie ma już znaczenia. |
| 7   | Pełny remis w cyklu: polski alfabet             | Żaneta–Ćma 1:0, Ćma–cyryl 1:0, cyryl–Żaneta 1:0      | cyryl, Ćma, Żaneta. Wszystkie wcześniejsze kryteria są równe.                                                       |
| 8   | Brak wyników                                    | wszystkie mecze bez wyniku                           | Same zera i polski alfabet.                                                                                         |

Do tego:

- pełny wiersz A z przykładu 3: 2 pkt, 3 rozegrane, 2 wygrane, 1 porażka, małe punkty 4 : 1, bilans +3;
- przykład 3 z odwróconą kolejnością uczestników i meczów oraz z zamienionymi stronami w meczach daje tę samą tabelę;
- po usunięciu jednego wyniku tabela jest taka sama jak bez tego meczu;
- najbliższy mecz: najniższa kolejka przed pozycją, przeskakuje rozegrane poza kolejnością, a po ostatnim zwraca `null`.

### Success Criteria:

#### Automated Verification:

- Testy tabeli i najbliższego meczu przechodzą: `npm run test:unit`
- Test wykrywa celowe pominięcie każdego z kryteriów 2–6 oraz ponowne liczenie mini-tabeli, po czym kod jest przywrócony
- Lint i typy przechodzą: `npm run lint`, `npx astro check`

**Implementation Note**: Po zielonych kontrolach zatrzymaj się i poczekaj na zgodę użytkownika. Checkboxy są tylko w sekcji `## Progress`.

---

## Phase 2: Baza i izolacja wyników

**Tryb:** TDD (`/10x-tdd`)

**Pierwszy czerwony test:** właściciel zapisuje wprost w bazie wynik 11 : 7 własnego meczu i odczytuje dokładnie ten wynik.

### Overview

Wynik w bazie z regułami, których nie da się obejść z pominięciem aplikacji. Faza zaczyna się dopiero wtedy, gdy migracja S-06 jest na `master`.

### Changes Required:

#### 1. Dołączenie mastera

**File**: branch `feat/first-result-live-standings`

**Intent**: Oprzeć migrację na końcowym stanie bazy z S-06.

**Contract**: `git fetch`, potem `git merge origin/master`. Jeśli na `master` nie ma jeszcze migracji S-06, zatrzymaj się i powiedz o tym użytkownikowi. Po dołączeniu powtórz `test:unit` i `test:rls`, zanim powstanie nowy test.

#### 2. Test reguł i izolacji

**File**: `scripts/rls.mjs`

**Intent**: Udowodnić w bazie ochronę przed ryzykiem 6 i poprawność zapisanego wyniku.

**Contract**: Nowa sekcja „Results”, bez zmian w sekcjach S-06:

- właściciel zapisuje i odczytuje wynik; przyjęte są też 1 : 0 i 999 : 998;
- odrzucone są: remis (także 0 : 0), liczba ujemna, 1000, 1.5 i tylko jedna strona wyniku;
- drugie konto nie widzi wyniku, a jego zmiana nie obejmuje żadnego wiersza, tak samo jak dla nieistniejącego meczu; wynik właściciela zostaje bez zmian;
- niezalogowany nie czyta i nie zapisuje;
- właściciel nadal nie zmieni kolejki, pozycji, graczy ani turnieju meczu, także razem z wynikiem w jednym żądaniu;
- z kilku równoczesnych zapisów różnych wyników z warunkiem „brak wyniku” udaje się dokładnie jeden i to on zostaje w bazie.

#### 3. Migracja wyniku

**File**: `supabase/migrations/YYYYMMDDHHmmss_match_results.sql`

**Intent**: Dodać wynik do meczu i najwęższe prawo jego zapisu.

**Contract**: `matches.first_score` i `matches.second_score`, `smallint`, puste do rozegrania. Ograniczenia: obie strony puste albo obie podane, każda od 0 do 999, strony różne. Polityka `UPDATE` dla `authenticated` z warunkiem właściciela turnieju w `using` i `with check`, na wzór `participants`. `grant update (first_score, second_score)` tylko dla `authenticated`. Migracja jest wyłącznie addytywna.

### Success Criteria:

#### Automated Verification:

- `origin/master` z migracją S-06 jest dołączony, a nowa migracja ma późniejszy znacznik: `npm run check:migrations -- origin/master`
- Migracja nakłada się na lokalną bazę: `npx supabase migration up`
- Test bazy przechodzi razem z testami S-06: `npm run test:rls`
- Test bazy wykrywa celowo osłabioną politykę, zbyt szerokie prawo i brak każdego ograniczenia, po czym reguły są przywrócone
- Dotychczasowe `npm run test:unit` i `npm run smoke` przechodzą

**Implementation Note**: Osłabianie reguł wykonuj w lokalnej bazie i zawsze przywracaj, bo korzysta z niej też drugi terminal. Po zielonych kontrolach zatrzymaj się i poczekaj na zgodę użytkownika.

---

## Phase 3: API zapisu wyniku

**Tryb:** TDD (`/10x-tdd`)

**Pierwszy czerwony test:** wynik 11 : 11 jest rozpoznany jako remis i odrzucony, a 11 : 7 przyjęty.

### Overview

Trasa, która zapisuje pierwszy wynik meczu i odsyła aktualny stan terminarza.

### Changes Required:

#### 1. Reguły wyniku

**File**: `src/lib/result-rules.ts`, `scripts/result-rules.test.mjs`

**Intent**: Mieć jedną regułę poprawnego wyniku dla przeglądarki i serwera, bez wysyłania biblioteki walidacji do przeglądarki.

**Contract**: Największy wynik 999 i funkcja, która dla dwóch wartości zwraca `null` albo kod `score-invalid` lub `score-draw`. Testy: 11 : 7, 7 : 11, 1 : 0 i 999 : 998 przechodzą; 0 : 0 i 11 : 11 to remis; −1, 1.5, 1000, `NaN` i brak wartości są nieprawidłowe. Osobna funkcja zamienia tekst z pola na liczbę: „011” to 11, a puste pole, „1,5”, „1e2” i „-1” nie są liczbą.

#### 2. Serwis i typ meczu

**File**: `src/lib/services/results.ts`, `src/lib/services/matches.ts`, `src/types.ts`, `src/dev/ui.astro`

**Intent**: Zapisać wynik bez nadpisywania istniejącego i czytać wyniki razem z meczami.

**Contract**: `Match` dostaje `firstScore` i `secondScore` typu `number | null`, a `listMatches` je pobiera. Przykłady w `/dev/ui` uzupełniamy, żeby typy się zgadzały. Zapis to jeden `UPDATE` z warunkami: id turnieju, id meczu i brak wyniku. Gdy nie zmienił żadnego wiersza, serwis odczytuje mecz:

- nie ma go: `not-found`;
- ma ten sam wynik: sukces, bo to ponowienie po utraconej odpowiedzi;
- ma inny wynik: `result-exists`.

Własne kody i komunikaty wyniku są w `results.ts`; `participants.ts` zostaje bez zmian. Logi nie zawierają imion ani wyniku.

#### 3. Trasa

**File**: `src/pages/api/tournaments/[id]/matches/[matchId]/result.ts`

**Intent**: Udostępnić zapis pierwszego wyniku; S-05 doda w tym samym miejscu poprawianie i czyszczenie.

**Contract**: `POST` z `{ firstScore, secondScore }` w kolejności graczy z terminarza, `prerender = false`, Zod i klient z `locals.supabase`.

| Sytuacja                                                   | Odpowiedź                                                                                                   |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Zapisano albo ten sam wynik już jest                       | 200 `{ matches }`, wszystkie mecze turnieju z bazy                                                          |
| Nieprawidłowe liczby lub treść żądania                     | 400 `score-invalid`: „Podaj dwie liczby całkowite od 0 do 999.”                                             |
| Remis                                                      | 400 `score-draw`: „Wynik nie może być równy. Ktoś musi wygrać.”                                             |
| Brak sesji                                                 | 401 `unauthorized`                                                                                          |
| Mecz cudzy, nieistniejący, z innego turnieju lub zły adres | 404 `not-found`, zawsze ta sama treść                                                                       |
| Mecz ma inny wynik                                         | 409 `result-exists` z `{ matches }` i komunikatem, np. „Ten mecz ma już wynik 11 : 7. Nie zapisano 11 : 9.” |
| Błąd bazy                                                  | 500 `save-failed`                                                                                           |

#### 4. Test trasy

**File**: `scripts/smoke.mjs`

**Intent**: Udowodnić zachowanie trasy w działającej aplikacji, także dla drugiego konta.

**Contract**: Każdy wiersz powyższej tabeli poza błędem bazy ma krok. Odpowiedzi 404 są porównywane co do znaku. Po próbach drugiego konta i po odmowie nadpisania właściciel nadal ma pierwszy wynik. Mecz z innego turnieju tego samego właściciela też daje 404. Id meczów pochodzi z odpowiedzi API albo ze strony właściciela.

### Success Criteria:

#### Automated Verification:

- Testy reguł wyniku przechodzą: `npm run test:unit`
- Smoke test z nowymi krokami przechodzi na uruchomionej aplikacji: `npm run smoke`
- Test bazy, lint, typy i build przechodzą

**Implementation Note**: Po zielonych kontrolach zatrzymaj się i poczekaj na zgodę użytkownika.

---

## Phase 4: Ekran turnieju

**Tryb:** implement (`/10x-implement`)

### Overview

Organizator wpisuje wynik na telefonie i bez przeładowania widzi nową tabelę i następny mecz.

### Changes Required:

#### 1. Stan i zapis w przeglądarce

**File**: `src/components/hooks/useResults.ts`, wspólna funkcja żądań z `src/components/hooks/useParticipants.ts`

**Intent**: Trzymać mecze w stanie potwierdzonym przez serwer.

**Contract**: Hook przechowuje mecze i zastępuje je w całości listą z odpowiedzi 200 lub 409. Jednocześnie trwa tylko jeden zapis, więc starsza odpowiedź nie cofnie tabeli. Funkcję wysyłającą żądania wydzielamy do wspólnego pliku bez zmiany działania składu; jeśli S-06 zrobił to wcześniej, używamy jego wersji. 401 prowadzi do logowania, 404 odświeża stronę, a brak połączenia zostawia wpisane liczby i pokazuje komunikat.

#### 2. Najbliższy mecz, tabela i terminarz

**File**: `src/components/tournaments/TournamentProgress.tsx`, `MatchResultForm.tsx`, `Standings.tsx`, `Schedule.tsx` (zastępuje `Schedule.astro`) w tym samym folderze

**Intent**: Pokazać kolejno najbliższy mecz, tabelę i terminarz, wszystkie z tego samego stanu.

**Contract**:

- **Najbliższy mecz:** karta z zielonym wyróżnieniem, numerem kolejki i formularzem. Po ostatnim meczu zamiast niej jest „Wszystkie mecze rozegrane.”.
- **Formularz:** dwa pola podpisane imionami, klawiatura numeryczna i „Zapisz wynik”. Błąd remisu lub liczby pojawia się pod polami bez wysyłania żądania, a tekst zostaje.
- **Tabela:** miejsce, gracz, punkty, mecze, wygrane, porażki, małe punkty (zdobyte : stracone) i bilans. Miejsca są kolejne od 1, bo kryterium alfabetu zawsze rozstrzyga. Skróty mają pełne nazwy dla czytników ekranu.
- **Terminarz:** wynik przy rozegranym meczu z wyróżnionym zwycięzcą, tekstowe oznaczenie najbliższego meczu i „Wpisz wynik” przy pozostałych nierozegranych. Najbliższy mecz ma formularz tylko na górze.
- **Po zapisie:** komunikat dla czytników ekranu z zapisanym wynikiem. Fokus przechodzi na nagłówek najbliższego meczu, bez przewijania i bez otwierania klawiatury. Drugie stuknięcie tuż po zapisie nie wysyła ani nie pokazuje błędu w polach następnego meczu.
- **Wynik z innego urządzenia:** komunikat o niezapisanym wyniku zostaje widoczny, choć formularz tego meczu znika. Dotyczy to też wpisanych liczb w innym otwartym formularzu, jeśli jego mecz okaże się rozegrany.

#### 3. Strona turnieju

**File**: `src/pages/tournaments/[id].astro`

**Intent**: Podłączyć nowy widok w miejscu dotychczasowego terminarza.

**Contract**: Jedna wyspa `client:load` z początkowymi uczestnikami i meczami; pierwszy widok renderuje serwer. Komponent usuwania z S-06 na dole i obsługa „Wstecz” zostają bez zmian.

#### 4. Podgląd, smoke i dokumentacja

**File**: `src/dev/ui.astro`, `scripts/smoke.mjs`, `CLAUDE.md` (poza blokiem 10x-cli), `README.md`, `context/foundation/test-plan.md`

**Intent**: Pokazać wszystkie stany komponentów, sprawdzić stronę po zapisie i zapisać wzorce testów.

**Contract**:

- `/dev/ui`: brak wyników, część wyników, komplet, błąd pola, trwa zapis, 16 graczy z najdłuższymi imionami i trzycyfrowymi wynikami.
- Smoke: po zapisie strona właściciela i drugiego urządzenia pokazuje wynik oraz tabelę ze zwycięzcą na pierwszym miejscu; drugie konto nadal dostaje to samo 404.
- `CLAUDE.md` i `README.md`: testy tabeli i reguł wyniku w opisie `test:unit`.
- `test-plan.md`: status etapu 1 i folder zmiany w §3 (tylko ten wiersz), wzorzec tabeli w §6.1, wzorzec wyniku w §6.2 i krótka notatka w §6.6.

### Success Criteria:

#### Automated Verification:

- `npm run lint`, `npx astro check`, `npm run test:unit` i `npm run build` przechodzą
- `npm run test:rls` i `npm run smoke` z nowymi krokami przechodzą

#### Manual Verification:

- Na telefonie: nowy turniej z 5 osobami i pierwszy wynik zajmują mniej niż 2 minuty, a tabela zmienia się od razu
- Przy szerokości 320 px strona nie przewija się w poziomie, także dla 16 graczy i trzycyfrowych wyników
- Remis, puste pole i brak internetu pokazują komunikat i zostawiają wpisane liczby
- Zapis innego meczu nie kasuje liczb wpisanych w otwartym formularzu
- Dwa urządzenia: drugi, inny wynik tego samego meczu jest odrzucony z komunikatem, a ekran pokazuje wynik z bazy
- Po odświeżeniu i po „Wstecz” wynik, tabela i najbliższy mecz są aktualne

**Implementation Note**: Przed PR-em dołącz ponownie `origin/master` i powtórz kontrole. Merge tylko na wyraźne polecenie użytkownika.

---

## Testing Strategy

### Unit Tests:

- Tabela: osiem przykładów z fazy 1, niezależność od kolejności danych i najbliższy mecz.
- Reguły wyniku: granice 0 i 999, remis i odczyt tekstu z pola.

### Integration Tests:

- Baza (`scripts/rls.mjs`): prawa, polityka, ograniczenia i równoczesny zapis.
- Aplikacja (`scripts/smoke.mjs`): trasa, dwa konta, drugie urządzenie i strona po zapisie.

### Manual Testing Steps:

1. Utwórz turniej z 5 osobami, rozpocznij go i zapisz wynik najbliższego meczu.
2. Wpisz wynik meczu z późniejszej kolejki; najbliższy mecz ma się nie zmienić.
3. Otwórz turniej na drugim urządzeniu i zapisz inny wynik już rozegranego meczu ze starego ekranu.
4. Wyłącz internet, zapisz wynik, włącz internet i zapisz ponownie.

## Performance Considerations

Turniej ma najwyżej 120 meczów i 16 graczy, więc tabelę można liczyć od zera przy każdej zmianie.

## Migration Notes

Migracja dodaje puste kolumny, więc trwające turnieje działają dalej, a ich mecze są nierozegrane. Starsza wersja aplikacji nie używa nowych kolumn. Cofnięcie wersji aplikacji nie cofa migracji.

## References

- Wymagania: `context/foundation/prd.md` („Business Logic”, FR-010, FR-013, FR-014)
- Ryzyka 1 i 6: `context/foundation/test-plan.md`
- Wzorzec polityk i praw do kolumn: `supabase/migrations/20261224084623_create_participants.sql`
- Wzorzec trasy: `src/pages/api/tournaments/[id]/start.ts`
- Plan S-03: `context/archive/2026-12-24-start-tournament-schedule/plan.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Logika tabeli

#### Automated

- [x] 1.1 Testy tabeli i najbliższego meczu przechodzą: `npm run test:unit` — cfbf3e4
- [x] 1.2 Test wykrywa celowe pominięcie każdego z kryteriów 2–6 oraz ponowne liczenie mini-tabeli, po czym kod jest przywrócony — cfbf3e4
- [x] 1.3 Lint i typy przechodzą: `npm run lint`, `npx astro check` — cfbf3e4

### Phase 2: Baza i izolacja wyników

#### Automated

- [x] 2.1 `origin/master` z migracją S-06 jest dołączony, a nowa migracja ma późniejszy znacznik: `npm run check:migrations -- origin/master` — 1456663
- [x] 2.2 Migracja nakłada się na lokalną bazę: `npx supabase migration up` — 1456663
- [x] 2.3 Test bazy przechodzi razem z testami S-06: `npm run test:rls` — 1456663
- [x] 2.4 Test bazy wykrywa celowo osłabioną politykę, zbyt szerokie prawo i brak każdego ograniczenia, po czym reguły są przywrócone — 1456663
- [x] 2.5 Dotychczasowe `npm run test:unit` i `npm run smoke` przechodzą — 1456663

### Phase 3: API zapisu wyniku

#### Automated

- [x] 3.1 Testy reguł wyniku przechodzą: `npm run test:unit` — e25f44c
- [x] 3.2 Smoke test z nowymi krokami przechodzi na uruchomionej aplikacji: `npm run smoke` — e25f44c
- [x] 3.3 Test bazy, lint, typy i build przechodzą — e25f44c

### Phase 4: Ekran turnieju

#### Automated

- [x] 4.1 `npm run lint`, `npx astro check`, `npm run test:unit` i `npm run build` przechodzą — ed1c22e
- [x] 4.2 `npm run test:rls` i `npm run smoke` z nowymi krokami przechodzą — ed1c22e

#### Manual

- [x] 4.3 Na telefonie: nowy turniej z 5 osobami i pierwszy wynik zajmują mniej niż 2 minuty, a tabela zmienia się od razu — ed1c22e
- [x] 4.4 Przy szerokości 320 px strona nie przewija się w poziomie, także dla 16 graczy i trzycyfrowych wyników — ed1c22e
- [x] 4.5 Remis, puste pole i brak internetu pokazują komunikat i zostawiają wpisane liczby — ed1c22e
- [x] 4.6 Zapis innego meczu nie kasuje liczb wpisanych w otwartym formularzu — ed1c22e
- [x] 4.7 Dwa urządzenia: drugi, inny wynik tego samego meczu jest odrzucony z komunikatem, a ekran pokazuje wynik z bazy — ed1c22e
- [x] 4.8 Po odświeżeniu i po „Wstecz” wynik, tabela i najbliższy mecz są aktualne — ed1c22e
