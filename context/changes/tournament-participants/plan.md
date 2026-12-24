# Skład turnieju (S-02) — plan implementacji

## Overview

Na stronie własnego turnieju organizator dodaje, poprawia i usuwa uczestników (maksymalnie 16). Duplikat imienia jest odrzucany z komunikatem, a cudzy skład daje „nie znaleziono”. Realizuje FR-007 oraz FR-002 dla uczestników.

## Current State Analysis

- Tabela `tournaments` ma RLS i prawa tylko do odczytu i dodawania (`supabase/migrations/20261223150434_create_tournaments.sql:13-27`). Nie ma tabeli uczestników ani statusu turnieju.
- `src/pages/tournaments/[id].astro` pokazuje nazwę, datę i jednakowe 404 dla cudzych, nieistniejących i błędnych ID.
- Jedyna trasa z danymi, `src/pages/api/tournaments/index.ts`, przyjmuje formularz i przekierowuje. Tras JSON jeszcze nie ma.
- `scripts/rls.mjs` i `scripts/smoke.mjs` mają po dwa konta; smoke wysyła tylko formularze.
- Ekran turnieju ma stary, granatowo-fioletowy styl. Nowe kolory, czcionki i wspólne komponenty dostarcza S-08 według `context/foundation/design.md`.

## Desired End State

Organizator otwiera swój turniej, wpisuje imiona jedno po drugim i widzi ponumerowaną listę z licznikiem „5 z 16”. Poprawia imię w wierszu listy i usuwa osobę jednym kliknięciem. Skład jest taki sam po odświeżeniu, po „Wstecz” i po zalogowaniu na innym urządzeniu. Drugie konto nie odczyta ani nie zmieni składu w aplikacji i wprost w bazie. Potwierdzają to `npm run test:rls`, `npm run smoke` i ręczne sprawdzenie na telefonie.

### Key Discoveries:

- `lower()` w bazie poprawnie obsługuje polskie litery („ŁUKASZ” = „łukasz”), więc unikalności może pilnować indeks. Z porównaniem `collate "C"` to nie działa.
- `btrim()` w Postgresie usuwa tylko zwykłe spacje, a `trim()` w JavaScripcie także twarde. „Ż” bywa zapisane jednym znakiem albo dwoma. Dlatego imię normalizuje aplikacja, a baza to wymusza.
- Trasy danych biorą klienta z `context.locals.supabase` (`context/foundation/lessons.md`, `src/env.d.ts:5`).
- Komentarz w `scripts/rls.mjs:79-80` wymaga tu sprawdzenia treści błędu, bo klient podaje `tournament_id` sam i dopiero polityka RLS odrzuca cudzy turniej.

## What We're NOT Doing

- Start turnieju, terminarz i blokada składu po starcie (S-03). S-03 musi zablokować dodawanie, zmianę i usuwanie uczestników także w bazie.
- Wymaganie minimum 3 osób: ekran tylko podpowiada, a pilnuje tego start w S-03.
- Wklejanie listy imion, zmiana kolejności, potwierdzenie usunięcia i cofanie.
- Usuwanie i zmiana nazwy turnieju, Playwright i runner testów jednostkowych.
- Traktowanie „Zoe” i „Zoé” jako duplikatu: to różne imiona.

## Implementation Approach

Limitu, unikalności i izolacji pilnuje baza, a aplikacja zamienia jej błędy na polskie komunikaty. Dzięki temu dwa zapisy w tej samej chwili nie obejdą żadnej reguły. Zapytania nadal nie filtrują po właścicielu. Trasy zwracają JSON, bo ekran działa bez przeładowania. Fazy 1 i 2 nie dotykają widoków, więc idą równolegle z S-08; faza 3 czeka na jego merge. Całość trafia na `master` jednym PR-em.

## Critical Implementation Details

- **Limit 16:** wyzwalacz `BEFORE INSERT` najpierw bierze blokadę transakcji dla danego turnieju (`pg_advisory_xact_lock`), a dopiero potem w osobnym poleceniu liczy uczestników. Odwrotna kolejność przepuści 17. osobę przy równoległych zapisach. `SELECT … FOR UPDATE` na turnieju nie zadziała, bo klient nie ma prawa `UPDATE` do tej tabeli.
- **Zależność od S-08:** fazy 3 nie zaczynać, dopóki S-08 nie jest na `master`.
- **Lokalna baza:** wspólna dla obu torów. Migrację nakłada `npx supabase migration up`, bez `db reset`.

## Phase 1: Baza i izolacja kont

### Overview

Tabela uczestników, która sama pilnuje wszystkich reguł, oraz test sprawdzający je bez udziału aplikacji.

### Changes Required:

#### 1. Migracja tabeli

**File**: `supabase/migrations/YYYYMMDDHHmmss_create_participants.sql`

**Intent**: Utworzyć `participants` według wzorca izolacji z S-01, rozszerzonego o zmianę i usuwanie.

**Contract**: Kolumny: `id uuid` (klucz, domyślnie losowy), `tournament_id uuid not null` z kluczem obcym do `tournaments` i `on delete cascade`, `name text not null`, `created_at timestamptz not null default now()`. Ograniczenie imienia: bez spacji na brzegach, w postaci NFC, 1–30 znaków. Unikalny indeks `(tournament_id, lower(name))`. Wyzwalacz limitu zgłasza `P0001` z treścią `participants_limit_reached`; funkcja działa z prawami wywołującego i pustym `search_path`. RLS włączone, z osobnymi politykami `SELECT`, `INSERT`, `UPDATE` (`using` i `with check`) i `DELETE` dla `authenticated`; każda wymaga, by turniej należał do `(select auth.uid())`. Prawa: `select`, `delete`, `insert (tournament_id, name)`, `update (name)`; żadnych dla `anon`.

#### 2. Test izolacji

**File**: `scripts/rls.mjs`

**Intent**: Udowodnić reguły uczestników wprost na REST API, zanim skorzysta z nich aplikacja.

**Contract**: A dodaje, czyta, zmienia i usuwa u siebie. B nie widzi uczestników A; jego zmiana i usunięcie obejmują zero wierszy, a dane A pozostają bez zmian; dodanie do turnieju A daje `42501` z treścią o polityce RLS. A nie może zmienić `tournament_id`. Niezalogowany nie ma dostępu do żadnej operacji. Duplikaty „łukasz” i „ŁUKASZ” dają `23505`, także przy zmianie imienia; to samo imię w drugim turnieju jest dozwolone. Imię puste, 31-znakowe, ze spacją na brzegu i nie-NFC jest odrzucone, a 30-znakowe przyjęte. Przy 15 osobach z kilku równoległych zapisów udaje się dokładnie jeden, a po usunięciu osoby można dodać następną.

### Success Criteria:

#### Automated Verification:

- Migracja nakłada się na lokalną bazę: `npx supabase migration up`
- Kontrola historii migracji przechodzi: `npm run check:migrations -- origin/master`
- Test izolacji przechodzi: `npm run test:rls`
- Test izolacji wykrywa celowo osłabione polityki i limit w lokalnej bazie, po czym reguły są przywrócone
- Lint, typy, build i dotychczasowy smoke test przechodzą

---

## Phase 2: Logika i API

### Overview

Kompletny zapis składu przez API, sprawdzony na działającej aplikacji z dwoma kontami.

### Changes Required:

#### 1. Typ i logika uczestników

**File**: `src/types.ts`, `src/lib/services/participants.ts`

**Intent**: Zebrać typ, walidację, dostęp do danych i komunikaty w jednym miejscu, jak w `src/lib/services/tournaments.ts`.

**Contract**: Typ `Participant` (`id`, `name`). Stałe: 30 znaków, 3 i 16 osób. Walidacja imienia: normalizacja NFC, obcięcie spacji na brzegach, 1–30 znaków. Funkcje: lista (kolejność dodania, przy tym samym czasie po `id`), dodanie, zmiana i usunięcie. Zmiana i usunięcie szukają po `id` oraz `tournament_id`. Wynik rozróżnia: sukces, duplikat (`23505`), limit (`participants_limit_reached`), nie znaleziono (`42501` przy dodaniu lub zero wierszy) i błąd bazy, który trafia do logów bez imienia uczestnika.

#### 2. Trasy API

**File**: `src/pages/api/tournaments/[id]/participants/index.ts`, `src/pages/api/tournaments/[id]/participants/[participantId].ts`

**Intent**: Udostępnić dodawanie, zmianę i usuwanie ekranowi działającemu bez przeładowania.

**Contract**: `POST` z `{ name }` zwraca 201 i uczestnika; `PATCH` z `{ name }` zwraca 200 i uczestnika; `DELETE` zwraca 204. Błąd to `{ error, message }` z polskim komunikatem: 400 dla złego imienia lub treści żądania, 401 bez logowania, 404 z identyczną treścią dla cudzego, nieistniejącego i błędnego ID, 409 dla duplikatu i limitu, 500 dla błędu bazy. `prerender = false`.

#### 3. Smoke test

**File**: `scripts/smoke.mjs`

**Intent**: Sprawdzić skład na zbudowanej aplikacji, także z drugiego konta.

**Contract**: Pomocnik `request` obsługuje JSON i wszystkie metody. Kroki: dodanie, duplikat różniący się wielkością liter i spacjami, puste i 31-znakowe imię, zmiana, zmiana na zajęte imię, usunięcie, 17. osoba, brak logowania oraz jednakowe 404 dla drugiego konta i nieistniejącego ID przy każdej metodzie.

### Success Criteria:

#### Automated Verification:

- Lint, typy i build przechodzą
- Test izolacji przechodzi: `npm run test:rls`
- Rozszerzony smoke test przechodzi na podglądzie produkcyjnego buildu: `npm run smoke`

---

## Phase 3: Ekran składu

### Overview

Organizator zarządza składem na stronie turnieju w nowym wyglądzie. Zaczyna się po merge S-08.

### Changes Required:

#### 1. Nowy wygląd z `master`

**File**: branch `feat/tournament-participants`

**Intent**: Dołączyć kolory, czcionki i wspólne komponenty z S-08, żeby ekran powstał od razu w docelowym stylu.

**Contract**: Merge `origin/master` do brancha, bez przepisywania historii. Jeśli S-08 zmieniło nazwy ról lub komponentów, obowiązuje stan kodu i `design.md`.

#### 2. Komponent składu

**File**: `src/components/tournaments/ParticipantsEditor.tsx`, `src/components/hooks/useParticipants.ts`

**Intent**: Umożliwić szybkie wpisywanie imion i poprawki w miejscu, bez przeładowania strony.

**Contract**: Komponent dostaje ID turnieju i początkową listę; hook wywołuje API i trzyma stan. Enter lub przycisk dodaje osobę na koniec, czyści pole i zostawia w nim kursor. „Edytuj” zamienia wiersz w pole z „Zapisz” i „Anuluj”; Escape anuluje, a fokus wraca do wiersza. „Usuń” działa od razu, a jego nazwa dla czytnika ekranu zawiera imię. W trakcie zapisu dana akcja jest zablokowana. Nieudany zapis zostawia wpisany tekst i pokazuje komunikat przy polu z `role="alert"`. Licznik „5 z 16”; poniżej 3 osób informacja, ilu brakuje; przy 16 zamiast pola komunikat o pełnym składzie. Odpowiedź 404 odświeża stronę, a 401 prowadzi do logowania.

#### 3. Strona turnieju

**File**: `src/pages/tournaments/[id].astro`

**Intent**: Pokazać skład od razu w HTML z serwera i przenieść stronę na nowy wygląd.

**Contract**: Strona czyta skład tylko dla znalezionego turnieju i przekazuje go komponentowi (`client:load`). Błąd odczytu składu daje komunikat zamiast pustej listy. Strona 404 pozostaje identyczna dla każdego przypadku. Po powrocie z pamięci przeglądarki (`pageshow` z `persisted`) strona się odświeża. Kolory tylko przez role z `design.md`.

#### 4. Smoke test strony

**File**: `scripts/smoke.mjs`

**Intent**: Potwierdzić, że skład jest w HTML strony po ponownym zalogowaniu.

**Contract**: Nowa sesja tego samego konta widzi dodane imiona na stronie turnieju, a drugie konto nadal dostaje 404 bez imion.

### Success Criteria:

#### Automated Verification:

- Lint, typy i build przechodzą
- Test izolacji i rozszerzony smoke test przechodzą
- W plikach ekranu składu nie ma klas palety ani wartości hex

#### Manual Verification:

- Na telefonie da się dodać 5 osób jedna po drugiej bez ponownego dotykania pola i bez poziomego przewijania, także z imieniem o długości 30 znaków
- Edycja, usunięcie i komunikat o duplikacie są zrozumiałe
- Skład jest aktualny po odświeżeniu, po „Wstecz” i po zalogowaniu na innym urządzeniu
- Wygląd strony zgadza się z panelem po S-08

---

## Testing Strategy

### Integration Tests:

- `scripts/rls.mjs`: reguły bazy bez aplikacji, w tym równoległe zapisy.
- `scripts/smoke.mjs`: API i strona na produkcyjnym buildzie, z dwoma kontami.

### Manual Testing Steps:

1. Na telefonie utwórz turniej i wpisz 5 imion, zatwierdzając klawiaturą.
2. Dodaj „ tomek ” przy istniejącym „Tomek”; sprawdź komunikat i to, że tekst został w polu.
3. Popraw jedno imię, anuluj drugą edycję i usuń jedną osobę.
4. Przejdź do panelu, wróć przyciskiem „Wstecz”, potem zaloguj się na innym urządzeniu.
5. Wypełnij skład do 16 osób i sprawdź komunikat.

## Migration Notes

Migracja tylko dodaje tabelę, więc obecna wersja aplikacji działa z nią bez zmian. Merge do `master` nakłada ją na produkcyjną bazę przed wdrożeniem, a cofnięcie wersji aplikacji jej nie usuwa. Po wdrożeniu uruchomić smoke test na produkcji według `CLAUDE.md` i podać użytkownikowi konta testowe do usunięcia. Jeśli przed merge na `master` trafi migracja o późniejszej dacie, trzeba zmienić znacznik czasu tej.

## References

- Issue: #6 (`[S-02] Skład turnieju przed startem`)
- Wzorzec z S-01: `context/archive/2026-12-23-own-tournaments/plan.md`
- Wygląd: `context/foundation/design.md`
- Podobna logika: `src/lib/services/tournaments.ts:41-76`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Baza i izolacja kont

#### Automated

- [x] 1.1 Migracja nakłada się na lokalną bazę: `npx supabase migration up` — daf9475
- [x] 1.2 Kontrola historii migracji przechodzi: `npm run check:migrations -- origin/master` — daf9475
- [x] 1.3 Test izolacji przechodzi: `npm run test:rls` — daf9475
- [x] 1.4 Test izolacji wykrywa celowo osłabione polityki i limit w lokalnej bazie, po czym reguły są przywrócone — daf9475
- [x] 1.5 Lint, typy, build i dotychczasowy smoke test przechodzą — daf9475

### Phase 2: Logika i API

#### Automated

- [x] 2.1 Lint, typy i build przechodzą — ab7ab32
- [x] 2.2 Test izolacji przechodzi: `npm run test:rls` — ab7ab32
- [x] 2.3 Rozszerzony smoke test przechodzi na podglądzie produkcyjnego buildu: `npm run smoke` — ab7ab32

### Phase 3: Ekran składu

#### Automated

- [x] 3.1 Lint, typy i build przechodzą — 701b22a
- [x] 3.2 Test izolacji i rozszerzony smoke test przechodzą — 701b22a
- [x] 3.3 W plikach ekranu składu nie ma klas palety ani wartości hex — 701b22a

#### Manual

- [x] 3.4 Na telefonie da się dodać 5 osób jedna po drugiej bez ponownego dotykania pola i bez poziomego przewijania, także z imieniem o długości 30 znaków — 701b22a
- [x] 3.5 Edycja, usunięcie i komunikat o duplikacie są zrozumiałe — 701b22a
- [x] 3.6 Skład jest aktualny po odświeżeniu, po „Wstecz” i po zalogowaniu na innym urządzeniu — 701b22a
- [x] 3.7 Wygląd strony zgadza się z panelem po S-08 — 701b22a
