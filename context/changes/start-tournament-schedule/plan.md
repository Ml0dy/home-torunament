# Start turnieju i terminarz (S-03) — plan implementacji

## Overview

Organizator klika „Rozpocznij turniej” i potwierdza start. Aplikacja losuje rozstawienie i zapisuje kompletny terminarz każdy z każdym, podzielony na kolejki. Od tej chwili skład i terminarz są zablokowane. Realizuje FR-008 i FR-009 oraz FR-002 dla meczów.

## Current State Analysis

- `tournaments` nie ma stanu, a klient może tylko czytać i dodawać (`supabase/migrations/20261223150434_create_tournaments.sql:25-27`).
- `participants` można zmieniać zawsze. Migracja wprost zostawia blokadę na S-03 (`supabase/migrations/20261224084623_create_participants.sql:1-2`), a jej wyzwalacz limitu bierze już blokadę transakcji dla turnieju (`:23`).
- Strona turnieju pokazuje tylko edytor składu (`src/pages/tournaments/[id].astro:62-66`).
- `useParticipants` odświeża stronę po 404, ale nie zna odpowiedzi „turniej już trwa” (`src/components/hooks/useParticipants.ts:33`).
- Nie ma testów czystej logiki, są tylko `scripts/rls.mjs` i `scripts/smoke.mjs`.

## Desired End State

Po starcie strona turnieju pokazuje podsumowanie i wszystkie kolejki z meczami, a przy nieparzystej liczbie graczy także z pauzą. Terminarz jest taki sam po odświeżeniu, po „Wstecz” i na innym urządzeniu. Składu nie da się zmienić ani terminarza wylosować ponownie, także wprost w bazie. Lista „Moje turnieje” oznacza turniej etykietą „W trakcie”. Potwierdzają to `npm run test:schedule`, `npm run test:rls`, `npm run smoke` i ręczne sprawdzenie na telefonie.

### Key Discoveries:

- Próbne obliczenie metodą kołową dało dla każdego n od 3 do 16 właściwą liczbę niepowtarzających się par. Od 5 graczy samą kolejnością meczów da się uniknąć gry dwa razy z rzędu; przy 3 i 4 graczach jest to niemożliwe.
- Node 26 (`.nvmrc` i CI) uruchamia pliki TypeScript bezpośrednio, więc test generatora nie wymaga nowych zależności. Importowany plik nie może wtedy używać aliasu `@/` dla wartości, tylko dla typów.
- Trasy danych biorą klienta z `context.locals.supabase` (`context/foundation/lessons.md`).
- Strona ma już odświeżanie po „Wstecz” (`src/pages/tournaments/[id].astro:80-85`).

## What We're NOT Doing

- Wyniki, tabela i wyróżnienie najbliższego meczu (S-04).
- Usuwanie turnieju (S-06), cofnięcie startu, ponowne losowanie i ręczne układanie meczów.
- Poprawianie imion po starcie: PRD pozwala na edycję tylko przed startem.
- Osobna lista składu po starcie, zwijanie kolejek i przełączanie ich pojedynczo.
- Gwarancja przerwy między meczami przy 3 i 4 graczach.
- Vitest, Playwright i inne nowe zależności.

## Implementation Approach

Terminarz układa czysta funkcja w TypeScript, bo tak najłatwiej sprawdzić ją dla każdej liczby graczy. Zapisuje go jedna funkcja w bazie, która w tej samej transakcji sprawdza skład, wstawia mecze i ustawia datę startu. Klient nie dostaje prawa zapisu do meczów ani do daty startu, więc nie obejdzie blokady. Start przyjmuje listę uczestników widoczną na ekranie, dzięki czemu organizator nie rozpocznie turnieju z innym składem, niż potwierdził. Całość trafia na `master` jednym PR-em.

## Critical Implementation Details

- **Blokada składu to wyzwalacz, nie tylko RLS.** Polityka RLS widzi stan z początku polecenia, więc zapis zbiegający się ze startem mógłby przejść. Wyzwalacz `BEFORE INSERT OR UPDATE OR DELETE` najpierw bierze blokadę `pg_advisory_xact_lock` dla turnieju, tę samą co limit 16, a dopiero w osobnym poleceniu czyta datę startu.
- **Kolejność blokad w `start_tournament`:** najpierw wiersz turnieju (`for no key update`, tak jak przy usuwaniu turnieju lub konta), potem `select … for update` na uczestnikach, dalej blokada `pg_advisory_xact_lock`, na końcu ponowny odczyt składu. Zmiana i usunięcie uczestnika też trzymają najpierw wiersz, a potem czekają na blokadę turnieju; odwrotna kolejność w starcie grozi zakleszczeniem.
- **Usuwanie kaskadowe musi działać po starcie.** Usunięcie konta lub turnieju usuwa uczestników, więc wyzwalacz przepuszcza operację, gdy turnieju już nie ma. Bez tego nie dałoby się usunąć konta z rozpoczętym turniejem.
- **`security definer`:** funkcja omija RLS, dlatego sama porównuje właściciela z `(select auth.uid())`, ma pusty `search_path`, a prawo wykonania ma tylko `authenticated`. Cudzy i nieistniejący turniej dają ten sam błąd.
- **Lokalna baza** jest wspólna dla obu torów. Migrację nakłada `npx supabase migration up`, bez `db reset`.

## Phase 1: Generator terminarza

### Overview

Czysta funkcja układająca terminarz i test, który sprawdza ją dla każdej dozwolonej liczby graczy.

### Changes Required:

#### 1. Generator

**File**: `src/lib/services/schedule.ts`

**Intent**: Ułożyć z listy graczy wylosowany terminarz każdy z każdym, z kolejnością meczów wygodną przy jednym stole.

**Contract**: Funkcja przyjmuje 3–16 różnych identyfikatorów i opcjonalne źródło losowości (domyślnie kryptograficzne), a zwraca kolejki z uporządkowanymi parami. Poza zakresem lub przy powtórzonym identyfikatorze zgłasza błąd. Od 5 graczy ostatni mecz kolejki i pierwszy mecz następnej nie mają wspólnego gracza. Druga czysta funkcja wskazuje, kto pauzuje w kolejce. Plik nie importuje Astro, Supabase ani wartości przez `@/`.

#### 2. Test generatora

**File**: `scripts/schedule.test.mjs`, `package.json`, `.github/workflows/ci.yml`

**Intent**: Udowodnić poprawność terminarza, zanim powstaną na nim wyniki, i pilnować jej w CI.

**Contract**: `npm run test:schedule` uruchamia wbudowany `node --test`. Dla każdego n od 3 do 16 i wielu losowań: n(n−1)/2 meczów, każda para dokładnie raz, nikt dwa razy w kolejce, przy nieparzystym n jedna pauza na kolejkę i na gracza, przy parzystym brak pauz, od n = 5 brak gry z rzędu. Do tego: różne losowania dają różne rozstawienia, a wejście spoza zakresu jest odrzucane. Krok trafia do zadania `ci`.

#### 3. Dokumentacja poleceń

**File**: `CLAUDE.md` (poza blokiem 10x-cli), `README.md`

**Intent**: Opisać nowe polecenie i to, że czysta logika ma już test.

**Contract**: Sekcje „Commands” i „Testing” wymieniają `npm run test:schedule`.

### Success Criteria:

#### Automated Verification:

- Test terminarza przechodzi dla każdego n od 3 do 16: `npm run test:schedule`
- Test terminarza wykrywa celowo zepsuty generator, po czym kod jest przywrócony
- Lint, typy i build przechodzą

---

## Phase 2: Baza i izolacja kont

### Overview

Start jako jedna operacja w bazie, tabela meczów i blokada składu, sprawdzone bez udziału aplikacji.

### Changes Required:

#### 1. Migracja startu

**File**: `supabase/migrations/YYYYMMDDHHmmss_start_tournament.sql`

**Intent**: Dodać stan turnieju, mecze i jedyną drogę ich zapisu oraz zamknąć zmiany składu po starcie.

**Contract**:

- `tournaments.started_at timestamptz` bez wartości domyślnej i bez prawa zapisu dla klienta.
- `matches`: `id uuid`, `tournament_id`, `round` i `position` (od 1), `first_participant_id`, `second_participant_id`. Usuwane razem z turniejem. Klucze obce obejmują parę (turniej, uczestnik), więc mecz nie wskaże gracza z innego turnieju. Unikalne: miejsce w kolejce oraz para graczy w turnieju bez względu na kolejność. Gracze w meczu są różni.
- RLS na `matches` z jedną polityką `SELECT` dla właściciela turnieju; prawo `select` tylko dla `authenticated`.
- `start_tournament(p_tournament_id uuid, p_matches jsonb)`: elementy `{ round, position, first, second }`. Błędy `P0001`: `tournament_not_found`, `tournament_already_started`, `participants_too_few`, `roster_changed` (gracze w meczach nie są dokładnie składem) i `schedule_invalid` (zła liczba meczów, powtórzona para, gracz dwa razy w kolejce lub błędne dane).
- Wyzwalacz na `participants` zgłasza `P0001` `tournament_already_started` przy każdej zmianie po starcie. Obowiązuje opis z „Critical Implementation Details”.

#### 2. Test izolacji

**File**: `scripts/rls.mjs`

**Intent**: Udowodnić start, blokadę i izolację wprost na REST API.

**Contract**: A startuje własny turniej i czyta mecze. B i niezalogowany nie startują turnieju A i nie widzą jego meczów, a błąd dla B jest taki sam jak dla nieistniejącego turnieju. Nikt nie zapisuje wprost do `matches` ani `started_at`. Odrzucane są: 2 osoby, niepełny terminarz, powtórzona para, gracz dwa razy w kolejce, gracz z innego turnieju, skład inny niż w bazie i drugi start. Po starcie dodanie, zmiana i usunięcie uczestnika kończą się błędem. Z dwóch równoczesnych startów udaje się jeden. Przy starcie równoczesnym ze zmianą składu mecze zawsze odpowiadają końcowemu składowi.

### Success Criteria:

#### Automated Verification:

- Migracja nakłada się na lokalną bazę: `npx supabase migration up`
- Kontrola historii migracji przechodzi: `npm run check:migrations -- origin/master`
- Test izolacji przechodzi: `npm run test:rls`
- Test izolacji wykrywa celowo osłabione polityki, sprawdzenie właściciela i blokadę składu, po czym reguły są przywrócone
- W lokalnej bazie da się usunąć konto z rozpoczętym turniejem, a razem z nim znikają uczestnicy i mecze
- Lint, typy, build, test terminarza i dotychczasowy smoke test przechodzą

---

## Phase 3: API i ekran

### Overview

Organizator rozpoczyna turniej na stronie i od razu widzi terminarz.

### Changes Required:

#### 1. Logika startu i odczyt terminarza

**File**: `src/types.ts`, `src/lib/services/tournaments.ts`, `src/lib/services/matches.ts`, `src/lib/services/participants.ts`

**Intent**: Połączyć generator z bazą i zamienić jej błędy na polskie komunikaty.

**Contract**: `Tournament` dostaje `startedAt: string | null`, a nowy typ `Match` kolejkę, miejsce i obu graczy. Start generuje terminarz z podanych identyfikatorów i woła `start_tournament`. Odczyt meczów idzie w kolejności kolejki i miejsca. Zmiana składu po starcie daje 409 `tournament-started`. Błędy bazy trafiają do logów bez imion.

#### 2. Trasa startu

**File**: `src/pages/api/tournaments/[id]/start.ts`

**Intent**: Udostępnić start ekranowi składu.

**Contract**: `POST` z `{ participantIds }` zwraca 204 bez treści, bo terminarz pokazuje strona. Błąd to `{ error, message }`: 400 dla złego żądania, 401 bez logowania, identyczne 404 dla cudzego, nieistniejącego i błędnego ID, 409 dla `too-few`, `roster-changed` i `tournament-started`, 500 dla pozostałych. `prerender = false`.

#### 3. Start na ekranie składu

**File**: `src/components/tournaments/ParticipantsEditor.tsx`, `src/components/hooks/useParticipants.ts`

**Intent**: Pozwolić rozpocząć turniej świadomie, dokładnie z tym składem, który widać.

**Contract**: Przycisk „Rozpocznij turniej” jest pod listą i jest nieaktywny poniżej 3 osób oraz podczas zapisywania zmian w składzie. Zamienia się w pytanie „Rozpocząć z 5 uczestnikami? Składu nie będzie można zmienić.” z przyciskami „Rozpocznij” i „Anuluj”; Escape anuluje, a fokus wraca na przycisk. Gdy pytanie jest otwarte, składu nie da się zmienić. Sukces, `roster-changed` i `tournament-started` odświeżają stronę, także przy zmianie składu na nieodświeżonym urządzeniu. Urwane połączenie zostawia możliwość ponowienia.

#### 4. Terminarz i lista turniejów

**File**: `src/components/tournaments/Schedule.astro`, `src/pages/tournaments/[id].astro`, `src/components/tournaments/TournamentList.astro`, `src/dev/ui.astro`

**Intent**: Pokazać cały wieczór na jednej stronie i oznaczyć trwające turnieje.

**Contract**: Po starcie `Schedule.astro` zastępuje edytor. Nad kolejkami stoi „Uczestnicy: 5 · Mecze: 10 · Kolejki: 5”. Każda kolejka ma nagłówek, listę meczów „Tomek – Ania” i przy nieparzystej liczbie graczy „Pauzuje: …”. Długie imiona się zawijają. Błąd odczytu daje komunikat zamiast pustego terminarza. Lista pokazuje „W trakcie” przy rozpoczętym turnieju. Kolory tylko przez role z `design.md`. `/dev/ui` pokazuje terminarz dla parzystej i nieparzystej liczby graczy oraz listę z etykietą.

#### 5. Smoke test

**File**: `scripts/smoke.mjs`

**Intent**: Sprawdzić start i blokadę na zbudowanej aplikacji, także z drugiego konta.

**Contract**: Osobny turniej z 5 graczami: start z 2 osobami i z nieaktualnym składem odrzucony, start udany, strona z 10 meczami i 5 pauzami, drugi start odrzucony, dodanie, zmiana i usunięcie uczestnika odrzucone, etykieta na liście, ten sam terminarz w nowej sesji. Drugie konto dostaje identyczne 404 dla strony i startu, a niezalogowany 401.

### Success Criteria:

#### Automated Verification:

- Lint, typy, build i test terminarza przechodzą
- Test izolacji i rozszerzony smoke test przechodzą
- W zmienionych widokach nie ma klas palety ani wartości hex

#### Manual Verification:

- Na telefonie da się rozpocząć turniej z 5 osobami i przejrzeć cały terminarz bez poziomego przewijania, także z imieniem o długości 30 znaków
- Pytanie przed startem jest zrozumiałe, a „Anuluj” zostawia skład bez zmian
- Terminarz jest taki sam po odświeżeniu, po „Wstecz” i po zalogowaniu na innym urządzeniu
- Etykieta „W trakcie” na liście i wygląd terminarza pasują do reszty aplikacji

---

## Testing Strategy

### Unit Tests:

- `scripts/schedule.test.mjs`: zasady terminarza dla każdego n od 3 do 16 i wielu losowań.

### Integration Tests:

- `scripts/rls.mjs`: start, blokada i izolacja w bazie, w tym równoczesne operacje.
- `scripts/smoke.mjs`: API i strony na produkcyjnym buildzie, z dwoma kontami.

### Manual Testing Steps:

1. Na telefonie utwórz turniej i dodaj 2 osoby; sprawdź, że startu nie da się kliknąć.
2. Dodaj kolejne 3 osoby, w tym jedną z 30-znakowym imieniem, kliknij start i anuluj.
3. Otwórz turniej na drugim urządzeniu, a na pierwszym potwierdź start.
4. Na drugim, nieodświeżonym urządzeniu spróbuj usunąć osobę; powinien pojawić się terminarz.
5. Przejdź do panelu, sprawdź etykietę i wróć przyciskiem „Wstecz”.

## Migration Notes

Migracja tylko dodaje kolumnę, tabelę, funkcje i wyzwalacz, więc obecna wersja aplikacji działa z nią bez zmian. Istniejące turnieje pozostają nierozpoczęte. Merge do `master` nakłada ją na produkcyjną bazę przed wdrożeniem, a cofnięcie wersji aplikacji jej nie usuwa. Po wdrożeniu uruchomić smoke test na produkcji według `CLAUDE.md` i podać użytkownikowi konta testowe do usunięcia. Jeśli przed merge na `master` trafi migracja o późniejszej dacie, trzeba zmienić znacznik czasu tej.

## References

- Issue: #7 (`[S-03] Start turnieju i terminarz każdy z każdym`)
- Wzorzec z S-02: `context/archive/2026-12-24-tournament-participants/plan.md`
- Wygląd: `context/foundation/design.md`
- Blokada transakcji: `supabase/migrations/20261224084623_create_participants.sql:16-35`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Generator terminarza

#### Automated

- [x] 1.1 Test terminarza przechodzi dla każdego n od 3 do 16: `npm run test:schedule` — 5000d39
- [x] 1.2 Test terminarza wykrywa celowo zepsuty generator, po czym kod jest przywrócony — 5000d39
- [x] 1.3 Lint, typy i build przechodzą — 5000d39

### Phase 2: Baza i izolacja kont

#### Automated

- [x] 2.1 Migracja nakłada się na lokalną bazę: `npx supabase migration up` — db6ab7c
- [x] 2.2 Kontrola historii migracji przechodzi: `npm run check:migrations -- origin/master` — db6ab7c
- [x] 2.3 Test izolacji przechodzi: `npm run test:rls` — db6ab7c
- [x] 2.4 Test izolacji wykrywa celowo osłabione polityki, sprawdzenie właściciela i blokadę składu, po czym reguły są przywrócone — db6ab7c
- [x] 2.5 W lokalnej bazie da się usunąć konto z rozpoczętym turniejem, a razem z nim znikają uczestnicy i mecze — db6ab7c
- [x] 2.6 Lint, typy, build, test terminarza i dotychczasowy smoke test przechodzą — db6ab7c

### Phase 3: API i ekran

#### Automated

- [x] 3.1 Lint, typy, build i test terminarza przechodzą — 5c888ac
- [x] 3.2 Test izolacji i rozszerzony smoke test przechodzą — 5c888ac
- [x] 3.3 W zmienionych widokach nie ma klas palety ani wartości hex — 5c888ac

#### Manual

- [x] 3.4 Na telefonie da się rozpocząć turniej z 5 osobami i przejrzeć cały terminarz bez poziomego przewijania, także z imieniem o długości 30 znaków — 5c888ac
- [x] 3.5 Pytanie przed startem jest zrozumiałe, a „Anuluj” zostawia skład bez zmian — 5c888ac
- [x] 3.6 Terminarz jest taki sam po odświeżeniu, po „Wstecz” i po zalogowaniu na innym urządzeniu — 5c888ac
- [x] 3.7 Etykieta „W trakcie” na liście i wygląd terminarza pasują do reszty aplikacji — 5c888ac
