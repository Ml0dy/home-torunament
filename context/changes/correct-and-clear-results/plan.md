# Korekta i czyszczenie wyniku (S-05) — plan implementacji

## Overview

Organizator poprawia zapisany wynik albo czyści go po potwierdzeniu, a tabela i najbliższy mecz od razu odpowiadają nowemu stanowi. Plan realizuje FR-011, FR-012, FR-013 i FR-002 dla korekt oraz etap 3 z `context/foundation/test-plan.md` (ryzyka 2, 4 i 6) bez testu w przeglądarce.

## Current State Analysis

- Baza jest gotowa: właściciel może zmienić `first_score` i `second_score`, także na puste. Ograniczenia odrzucają remis, liczby spoza 0–999 i wynik z jedną stroną (`supabase/migrations/20261226095507_match_results.sql`).
- `saveResult` zapisuje tylko mecz bez wyniku i odsyła wszystkie mecze (`src/lib/services/results.ts`). Trasa ma tylko `POST` (`src/pages/api/tournaments/[id]/matches/[matchId]/result.ts`).
- Ekran trzyma wpisane liczby według id meczu, a po każdej odpowiedzi usuwa wersje robocze wszystkich rozegranych meczów (`src/components/tournaments/TournamentProgress.tsx`, `findUnsaved` i `submit`).
- Tabela zawsze liczy się od zera z listy meczów (`src/lib/services/standings.ts`), więc nie ma gdzie zostać ślad starego wyniku.

## Desired End State

Przy każdym rozegranym meczu w terminarzu jest „Popraw”. Otwiera formularz z obecnym wynikiem, w którym można zapisać inny wynik albo go wyczyścić po pytaniu. Po zmianie tabela, najbliższy mecz i terminarz odpowiadają bazie, także po odświeżeniu i po „Wstecz”. Gdy inne urządzenie zmieniło wynik w międzyczasie, zmiana jest odrzucona z komunikatem, a ekran pokazuje wynik z bazy. Potwierdzają to `npm run test:unit`, `npm run test:rls`, `npm run smoke` i ręczne sprawdzenie na telefonie.

### Key Discoveries:

- Migracja nie jest potrzebna, więc wdrożenie nie zmienia produkcyjnej bazy.
- `saveResult` zakłada, że mecz, którego nie udało się zapisać, ma wynik. Po dodaniu czyszczenia to nieprawda i komunikat pokazałby „null : null” (`context/changes/first-result-live-standings/follow-ups/review-fixes.md`).
- Wzorzec potwierdzania z ochroną przed podwójnym stuknięciem: `src/components/tournaments/DeleteTournament.tsx`.
- Serwis z klientem Supabase da się przetestować w Node przez podstawiony klient: `scripts/results.test.mjs`.
- `sendRequest` przyjmuje dowolną metodę i limit czasu (`src/lib/send-request.ts`).

## What We're NOT Doing

- Testy w przeglądarce i Playwright. Scenariusz z dwoma ekranami przechodzi do etapu 2 planu testów.
- Zmiany w bazie i nowe zależności.
- Historia zmian wyniku i cofanie ostatniej zmiany (Non-Goals w PRD).
- Dogrywka (FR-015) i blokada korekt po jej starcie.
- Automatyczne odświeżanie drugiego ekranu: o zmianie dowiaduje się on przy swoim następnym zapisie albo odświeżeniu.
- Zmiany w usuwaniu turnieju i w składzie, także zastąpienie ich lokalnych kopii komunikatu o błędzie.

## Implementation Approach

Poprawka i czyszczenie trafiają pod ten sam adres co pierwszy wynik, jako `PUT` i `DELETE`. Przeglądarka wysyła też wynik, który organizator widział przy otwarciu formularza. Serwis zmienia mecz jednym poleceniem z warunkiem, że w bazie jest nadal ten wynik, więc z dwóch równoczesnych zmian udaje się jedna. Każda odpowiedź niesie pełną listę meczów, a tabelę i najbliższy mecz liczą z niej istniejące funkcje.

## Critical Implementation Details

- **Wynik widziany, a nie bieżący:** wynik do porównania zapamiętujemy przy otwarciu formularza, w jego wersji roboczej. Gdyby brać go z aktualnej listy meczów, odpowiedź na zapis innego meczu po cichu odświeżyłaby go i poprawka nadpisałaby zmianę, której organizator nie widział.
- **Ponowienie po utraconej odpowiedzi:** jeśli warunek nie pasuje, ale w bazie jest już dokładnie to, co miało powstać, odpowiedzią jest sukces. Bez tego ponowienie po przekroczeniu limitu 15 s pokazałoby fałszywy konflikt.
- **Fokus:** po poprawce lub wyczyszczeniu fokus wraca na przycisk w wierszu tego meczu. Wyczyszczony mecz może jednak zostać najbliższym i nie mieć tam przycisku; wtedy fokus przechodzi na nagłówek najbliższego meczu. Zawsze bez przewijania i bez otwierania klawiatury.

## Phase 1: API poprawiania i czyszczenia

**Tryb:** TDD (`/10x-tdd`)

**Pierwszy czerwony test:** poprawienie wyniku 11 : 7 na 7 : 11, gdy w bazie jest już 11 : 9, kończy się odmową z aktualną listą meczów.

### Overview

Serwis i trasa, które zmieniają lub czyszczą wynik tylko wtedy, gdy organizator widział ten, który jest w bazie.

### Changes Required:

#### 1. Serwis wyników

**File**: `src/lib/services/results.ts`, `scripts/results.test.mjs`

**Intent**: Dodać poprawianie i czyszczenie bez cichego nadpisywania cudzej zmiany oraz naprawić komunikat „null : null”.

**Contract**: Poprawka i czyszczenie przyjmują wynik oczekiwany (`expected: { firstScore, secondScore }`), a każda z nich to jeden `UPDATE` z warunkami: id turnieju, id meczu i oba oczekiwane wyniki. Gdy nie zmienił żadnego wiersza, serwis czyta mecze i rozstrzyga:

- meczu nie ma: `not-found`;
- jest już stan docelowy (nowy wynik albo brak wyniku przy czyszczeniu): sukces;
- jest inny stan: `result-changed` z aktualnymi meczami.

Pierwszy zapis, który nie zmienił wiersza, a mecz nie ma wyniku, zwraca `save-failed` zamiast konfliktu. Logi nadal nie zawierają imion ani wyniku. Każda z tych gałęzi ma test w `scripts/results.test.mjs`.

#### 2. Trasa

**File**: `src/pages/api/tournaments/[id]/matches/[matchId]/result.ts`

**Intent**: Udostępnić obie zmiany pod adresem wyniku. `POST` zachowuje obecne działanie, bo mogą go używać strony otwarte przed wdrożeniem.

**Contract**: `PUT` z `{ firstScore, secondScore, expected }` i `DELETE` z `{ expected }`; Zod, `locals.supabase` i te same reguły wyniku co przy zapisie.

| Sytuacja                                                   | Odpowiedź                                                                                    |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Zmieniono albo stan docelowy już jest                      | 200 `{ matches }`, wszystkie mecze turnieju z bazy                                           |
| Nieprawidłowe liczby, brak lub zły `expected`, zła treść   | 400 `score-invalid`                                                                          |
| Remis w nowym wyniku                                       | 400 `score-draw`                                                                             |
| Brak sesji                                                 | 401 `unauthorized`                                                                           |
| Mecz cudzy, nieistniejący, z innego turnieju lub zły adres | 404 `not-found`, zawsze ta sama treść co przy pierwszym zapisie                              |
| Poprawka, a mecz ma inny wynik niż oczekiwany              | 409 `result-changed` z `{ matches }`: „Ten mecz ma teraz wynik 11 : 9. Nie zapisano 7 : 11.” |
| Poprawka, a wynik został wyczyszczony                      | 409 `result-changed` z `{ matches }`: „Ten mecz nie ma już wyniku. Nie zapisano 7 : 11.”     |
| Czyszczenie, a mecz ma inny wynik niż oczekiwany           | 409 `result-changed` z `{ matches }`: „Ten mecz ma teraz wynik 11 : 9. Nie wyczyszczono go.” |
| Błąd bazy                                                  | 500 `save-failed`                                                                            |

#### 3. Test bazy

**File**: `scripts/rls.mjs`

**Intent**: Udowodnić, że istniejące reguły chronią też poprawianie i czyszczenie. Baza się nie zmienia, więc te testy mają od razu przejść; ich czułość pokazuje osłabienie reguł.

**Contract**: W sekcji „Results”:

- właściciel poprawia wynik i czyści obie strony, a wyczyszczenie tylko jednej jest odrzucone;
- drugie konto i niezalogowany nie poprawią ani nie wyczyszczą wyniku, a odpowiedź drugiego konta jest taka jak dla nieistniejącego meczu;
- z pięciu równoczesnych poprawek tego samego wyniku z warunkiem na oczekiwany wynik udaje się dokładnie jedna i to ona zostaje w bazie;
- z równoczesnej poprawki i czyszczenia udaje się dokładnie jedno; powtórzone dla wszystkich meczów turnieju z 5 graczami.

#### 4. Smoke test

**File**: `scripts/smoke.mjs`

**Intent**: Udowodnić w działającej aplikacji, że tabela po ciągu zmian jest taka, jakby liczono ją od zera.

**Contract**: Kroki przed usuwaniem turnieju. Każdy wiersz powyższej tabeli poza błędem bazy ma krok. Ciąg na stronie właściciela, z porównaniem tekstu całej tabeli:

1. przed pierwszym wynikiem zapamiętana jest tabela pusta, a po zapisie 11 : 7 tabela z tym wynikiem;
2. poprawka na 7 : 11 stawia na pierwszym miejscu drugiego gracza (1 pkt, 11 : 7, +4);
3. wyczyszczenie daje tabelę identyczną z pustą, a mecz znów jest najbliższy;
4. ponowny zapis 11 : 7 daje tabelę identyczną z zapamiętaną w kroku 1.

Drugie urządzenie widzi to samo co właściciel. Po odmowach i próbach drugiego konta wynik właściciela jest bez zmian.

### Success Criteria:

#### Automated Verification:

- Testy serwisu przechodzą: `npm run test:unit`
- Test bazy z nowymi przypadkami przechodzi: `npm run test:rls`
- Test bazy wykrywa celowo osłabioną politykę i brak warunku na oczekiwany wynik, po czym reguły są przywrócone
- Smoke test z nowymi krokami przechodzi na uruchomionej aplikacji: `npm run smoke`
- Lint, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build`

**Implementation Note**: Osłabianie polityki wykonuj w lokalnej bazie i zawsze przywracaj, bo korzysta z niej też drugi terminal. Po zielonych kontrolach zatrzymaj się i poczekaj na zgodę użytkownika. Checkboxy są tylko w sekcji `## Progress`.

---

## Phase 2: Logika otwartych formularzy

**Tryb:** TDD (`/10x-tdd`)

**Pierwszy czerwony test:** otwarta poprawka meczu 11 : 7 z wpisanym 11 : 9 zostaje, gdy odpowiedź serwera zmieniła tylko inny mecz.

### Overview

Jedna czysta reguła mówi, co dzieje się z wpisanymi liczbami po każdej odpowiedzi serwera. Zastępuje obecne zamykanie formularzy wszystkich rozegranych meczów.

### Changes Required:

#### 1. Uzgadnianie wersji roboczych

**File**: `src/lib/services/result-drafts.ts`, `scripts/result-drafts.test.mjs`

**Intent**: Zachować wpisane liczby, dopóki wynik, od którego zaczął organizator, jest nadal aktualny, a w innym razie powiedzieć, czego nie zapisano.

**Contract**: Funkcja przyjmuje wersje robocze według id meczu i aktualne mecze, a zwraca wersje, które zostają, oraz listę niezapisanych (id meczu, wpisany tekst, aktualny wynik albo jego brak). Każda wersja robocza pamięta oczekiwany wynik: `null` dla nierozegranego meczu, a dla poprawki wynik z chwili otwarcia. Funkcja nie zmienia danych wejściowych i nie importuje wartości przez `@/`.

| Oczekiwany | Wpisane   | Aktualny w bazie | Skutek                                       |
| ---------- | --------- | ---------------- | -------------------------------------------- |
| brak       | 8 i puste | brak             | zostaje                                      |
| 11 : 7     | 11 : 9    | 11 : 7           | zostaje                                      |
| brak       | 11 : 7    | 11 : 7           | znika bez komunikatu (to jest zapisane)      |
| brak       | 8 : 6     | 3 : 1            | znika, niezapisane 8 : 6 przy wyniku 3 : 1   |
| 11 : 7     | 7 : 11    | 11 : 9           | znika, niezapisane 7 : 11 przy wyniku 11 : 9 |
| 11 : 7     | 7 : 11    | brak             | znika, niezapisane 7 : 11 przy braku wyniku  |
| 11 : 7     | 11 : 7    | 11 : 9           | znika bez komunikatu (niczego nie zmieniono) |
| brak       | oba puste | 3 : 1            | znika bez komunikatu                         |

Wersja robocza meczu, którego nie ma na liście, znika bez komunikatu.

#### 2. Użycie w obecnym ekranie

**File**: `src/components/tournaments/TournamentProgress.tsx`

**Intent**: Zastąpić `findUnsaved` i usuwanie wersji roboczych nową funkcją bez zmiany tego, co widać przy pierwszym zapisie.

**Contract**: Tekst komunikatu powstaje nadal w komponencie, z imionami graczy. Przy braku wyniku brzmi: „Mecz Ania – Bartek nie ma już wyniku. Nie zapisano 7 : 11.”

### Success Criteria:

#### Automated Verification:

- Testy uzgadniania wersji roboczych przechodzą: `npm run test:unit`
- Test wykrywa celowe zamykanie formularzy wszystkich rozegranych meczów i pominięcie porównania z oczekiwanym wynikiem, po czym kod jest przywrócony
- Lint, typy, build i smoke test przechodzą

**Implementation Note**: Po zielonych kontrolach zatrzymaj się i poczekaj na zgodę użytkownika.

---

## Phase 3: Ekran

**Tryb:** implement (`/10x-implement`)

### Overview

Organizator poprawia i czyści wynik na telefonie, bez przeładowania strony.

### Changes Required:

#### 1. Zapis zmian w przeglądarce

**File**: `src/components/hooks/useResults.ts`

**Intent**: Wysyłać pierwszy wynik, poprawkę i czyszczenie jedną drogą.

**Contract**: Nadal trwa tylko jedna zmiana naraz, z limitem 15 s, a lista z odpowiedzi 200 lub 409 zastępuje mecze w całości. Metoda wynika z oczekiwanego wyniku: jego brak to `POST`, a obecność to `PUT` lub `DELETE` z `expected`.

#### 2. Poprawianie w terminarzu

**File**: `src/components/tournaments/Schedule.tsx`, `MatchResultForm.tsx`, `TournamentProgress.tsx` w tym samym folderze

**Intent**: Dać korektę w jednym miejscu, które mieści się na telefonie i nie da się go uruchomić przypadkiem.

**Contract**:

- **„Popraw”** jest przy każdym rozegranym meczu, z imionami w nazwie dla czytników ekranu. Otwiera formularz z obecnym wynikiem i klawiaturą numeryczną.
- **Formularz poprawki** ma „Zapisz wynik”, „Wyczyść wynik” i „Anuluj”. Remis i nieprawidłowa liczba pokazują błąd pod polami bez wysyłania żądania. Zapis tych samych liczb tylko zamyka formularz.
- **Pytanie przed wyczyszczeniem** zastępuje formularz: „Wyczyścić wynik 11 : 7? Mecz wróci do nierozegranych.” z „Wyczyść” (czerwony) i „Anuluj”. Pokazuje wynik zapisany, nie wpisany. „Anuluj” i Escape wracają do formularza z wpisanymi liczbami. Fokus trafia na pytanie, a nie na przycisk, i drugie stuknięcie tuż po otwarciu nie potwierdza.
- **Po zmianie** czytnik ekranu ogłasza „Poprawiono wynik: Ania 7 : 11 Bartek.” albo „Wyczyszczono wynik: Ania – Bartek.”. Fokus według „Critical Implementation Details”.
- **Po odmowie** formularz lub pytanie znika, wiersz pokazuje wynik z bazy, a komunikat zostaje przy meczu do zamknięcia. Przy odrzuconym czyszczeniu brzmi: „Mecz Ania – Bartek ma teraz wynik 11 : 9. Nie wyczyszczono go.”
- **Bez połączenia** wpisane liczby albo otwarte pytanie zostają z komunikatem.
- Karta najbliższego meczu na górze się nie zmienia. Korekta działa też po ostatnim meczu; wyczyszczenie przywraca wtedy kartę najbliższego meczu.

#### 3. Podgląd i dokumentacja

**File**: `src/dev/ui.astro`, `CLAUDE.md` (poza blokiem 10x-cli), `README.md`, `context/foundation/test-plan.md`

**Intent**: Pokazać nowe stany i zapisać wzorce testów.

**Contract**:

- `/dev/ui`: formularz poprawki, pytanie przed wyczyszczeniem, trwa czyszczenie i komunikat po odmowie, także z najdłuższymi imionami.
- `CLAUDE.md` i `README.md`: nowe testy w opisie `test:unit`, a poprawianie i czyszczenie w opisie smoke testu.
- `test-plan.md`: w §3 status etapu 3 i folder zmiany, a scenariusz z dwoma ekranami dopisany do etapu 2; wzorzec w §6.5; krótka notatka w §6.6.

### Success Criteria:

#### Automated Verification:

- `npm run lint`, `npx astro check`, `npm run test:unit` i `npm run build` przechodzą
- `npm run test:rls` i `npm run smoke` przechodzą

#### Manual Verification:

- Na telefonie: poprawka i wyczyszczenie wyniku od razu zmieniają tabelę i najbliższy mecz
- Przy szerokości 320 px formularz poprawki i pytanie nie przewijają strony w poziomie, także przy najdłuższych imionach
- Podwójne stuknięcie „Wyczyść wynik” nie czyści wyniku, a „Anuluj” zachowuje wpisane liczby
- Zapis jednego meczu nie zamyka otwartej poprawki innego
- Dwa urządzenia: poprawka i czyszczenie ze starego ekranu są odrzucone z komunikatem, a ekran pokazuje wynik z bazy
- Brak internetu zostawia wpisane liczby, a ponowienie zapisuje poprawkę
- Po odświeżeniu i po „Wstecz” wynik, tabela i najbliższy mecz są aktualne

**Implementation Note**: Przed PR-em dołącz ponownie `origin/master` i powtórz kontrole. Merge tylko na wyraźne polecenie użytkownika.

---

## Testing Strategy

### Unit Tests:

- Serwis: konflikt, ponowienie, wyczyszczony w międzyczasie i turniej usunięty w trakcie.
- Wersje robocze: osiem przypadków z tabeli w fazie 2 i mecz spoza listy.

### Integration Tests:

- Baza (`scripts/rls.mjs`): prawa drugiego konta, równoczesne poprawki, poprawka razem z czyszczeniem.
- Aplikacja (`scripts/smoke.mjs`): ciąg zapis → poprawka → czyszczenie → zapis i porównanie całej tabeli.

### Manual Testing Steps:

1. Zapisz wyniki trzech meczów, popraw pierwszy, a potem go wyczyść. Sprawdź tabelę i najbliższy mecz po każdym kroku.
2. Otwórz poprawkę jednego meczu, wpisz liczby i zapisz wynik najbliższego meczu na górze.
3. Otwórz turniej na drugim urządzeniu, popraw wynik na pierwszym, a na drugim popraw go inaczej i osobno spróbuj wyczyścić.
4. Rozegraj wszystkie mecze i wyczyść jeden z nich.

## Performance Considerations

Bez wpływu: ta sama liczba zapytań co przy pierwszym zapisie i najwyżej 120 meczów.

## Migration Notes

Brak migracji. `POST` działa bez zmian, więc strony otwarte przed wdrożeniem nadal zapisują pierwszy wynik.

## References

- Wymagania: `context/foundation/prd.md` (US-01, FR-011, FR-012, FR-013, FR-002) i issue #9
- Ryzyka 2, 4 i 6: `context/foundation/test-plan.md`
- Plan S-04 i odłożone uwagi: `context/changes/first-result-live-standings/`
- Wzorzec potwierdzania: `src/components/tournaments/DeleteTournament.tsx`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: API poprawiania i czyszczenia

#### Automated

- [x] 1.1 Testy serwisu przechodzą: `npm run test:unit` — 25e0fbc
- [x] 1.2 Test bazy z nowymi przypadkami przechodzi: `npm run test:rls` — 25e0fbc
- [x] 1.3 Test bazy wykrywa celowo osłabioną politykę i brak warunku na oczekiwany wynik, po czym reguły są przywrócone — 25e0fbc
- [x] 1.4 Smoke test z nowymi krokami przechodzi na uruchomionej aplikacji: `npm run smoke` — 25e0fbc
- [x] 1.5 Lint, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build` — 25e0fbc

### Phase 2: Logika otwartych formularzy

#### Automated

- [x] 2.1 Testy uzgadniania wersji roboczych przechodzą: `npm run test:unit` — d5818e2
- [x] 2.2 Test wykrywa celowe zamykanie formularzy wszystkich rozegranych meczów i pominięcie porównania z oczekiwanym wynikiem, po czym kod jest przywrócony — d5818e2
- [x] 2.3 Lint, typy, build i smoke test przechodzą — d5818e2

### Phase 3: Ekran

#### Automated

- [x] 3.1 `npm run lint`, `npx astro check`, `npm run test:unit` i `npm run build` przechodzą — 6976bed
- [x] 3.2 `npm run test:rls` i `npm run smoke` przechodzą — 6976bed

#### Manual

- [x] 3.3 Na telefonie: poprawka i wyczyszczenie wyniku od razu zmieniają tabelę i najbliższy mecz — 6976bed
- [x] 3.4 Przy szerokości 320 px formularz poprawki i pytanie nie przewijają strony w poziomie, także przy najdłuższych imionach — 6976bed
- [x] 3.5 Podwójne stuknięcie „Wyczyść wynik” nie czyści wyniku, a „Anuluj” zachowuje wpisane liczby — 6976bed
- [x] 3.6 Zapis jednego meczu nie zamyka otwartej poprawki innego — 6976bed
- [x] 3.7 Dwa urządzenia: poprawka i czyszczenie ze starego ekranu są odrzucone z komunikatem, a ekran pokazuje wynik z bazy — 6976bed
- [x] 3.8 Brak internetu zostawia wpisane liczby, a ponowienie zapisuje poprawkę — 6976bed
- [x] 3.9 Po odświeżeniu i po „Wstecz” wynik, tabela i najbliższy mecz są aktualne — 6976bed
