# Własne turnieje (S-01) — plan implementacji

## Overview

Zalogowany organizator tworzy turniej z nazwą i widzi listę wyłącznie własnych turniejów. Cudzy turniej daje „nie znaleziono”. Wycinek wprowadza pierwszą tabelę, wzorzec izolacji kont w RLS, migracje w pipeline oraz polską stronę główną i panel. Realizuje FR-002, FR-003 i FR-004.

## Current State Analysis

- Nie ma migracji, tras domenowych ani `src/types.ts`. Jest klient bazy działający w imieniu zalogowanego użytkownika (`src/lib/supabase.ts`).
- `src/middleware.ts` ustawia `Astro.locals.user` i chroni tylko `/dashboard`.
- Panel (`src/pages/dashboard.astro`) to anglojęzyczna strona startera. Logowanie kończy się przekierowaniem na `/` (`src/pages/api/auth/signin.ts:19`).
- `scripts/smoke.mjs` obsługuje jedno konto i sprawdza tylko status oraz `Location`.
- Job `deploy` w `.github/workflows/ci.yml` nie nakłada migracji.

## Desired End State

Organizator loguje się i trafia do panelu, wpisuje nazwę, ląduje na stronie nowego turnieju i widzi go na liście także po ponownym zalogowaniu. Drugie konto nie widzi go na liście, a pod jego adresem dostaje 404 takie samo jak dla nieistniejącego turnieju. Potwierdzają to `npm run test:rls` i `npm run smoke`, lokalnie i w CI. Merge do `master` najpierw nakłada migracje, a potem wdraża aplikację.

### Key Discoveries:

- Nowe tabele w Supabase wymagają jawnych `GRANT`-ów oprócz RLS, inaczej zwracają `42501` (`context/deployment/deploy-plan.md`).
- W GitHubie są już sekrety `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD` i `SUPABASE_PROJECT_ID`.
- Zod jest dostępny jako `astro/zod`, bez nowej zależności.
- `supabase start` w jobie `smoke` sam nakłada migracje z repo.

## What We're NOT Doing

- Uczestnicy (S-02), usuwanie turnieju (S-06), edycja nazwy (FR-005, odłożone).
- Rejestracja z natychmiastowym zalogowaniem i tłumaczenie ekranów logowania oraz rejestracji (S-07).
- Unikalność nazw turniejów: nazwy mogą się powtarzać.
- Status turnieju w bazie; dodaje go wycinek, który go potrzebuje.
- Nowy wygląd, stronicowanie listy i runner testów jednostkowych.

## Implementation Approach

Izolację wymusza baza. Zapytania aplikacji celowo nie filtrują po właścicielu, więc smoke test z drugim kontem sprawdza samo RLS. Strony renderuje serwer, a formularz to zwykły `POST` z przekierowaniem, jak w istniejących trasach `src/pages/api/auth/`; wyspa React nie jest potrzebna. Pipeline zmieniamy na końcu, ale wszystko trafia do `master` jednym PR-em.

## Critical Implementation Details

- **Uprawnienia:** migracja najpierw odbiera `anon` i `authenticated` wszystkie prawa do tabeli, a potem nadaje minimalne. `INSERT` dotyczy wyłącznie kolumny `name`, więc klient nie może podać właściciela ani daty.
- **Lokalna baza:** nowe migracje nakłada `npx supabase migration up`. Nie używać `db reset`, bo kasuje lokalne dane.
- **Kolejność w `deploy`:** build, potem migracje, potem `wrangler deploy`. Nieudany build nie może zostawić zmienionej bazy.

## Phase 1: Baza i izolacja kont

### Overview

Tabela turniejów z regułami dostępu oraz test, który sprawdza je bez udziału aplikacji.

### Changes Required:

#### 1. Migracja tabeli

**File**: `supabase/migrations/YYYYMMDDHHmmss_create_tournaments.sql`

**Intent**: Utworzyć tabelę `tournaments` i ustalić wzorzec izolacji, który powielą kolejne wycinki.

**Contract**: Kolumny: `id uuid` (klucz, domyślnie losowy), `owner_id uuid not null default auth.uid()` z kluczem obcym do `auth.users` i `on delete cascade`, `name text not null`, `created_at timestamptz not null default now()`. Ograniczenie: nazwa bez spacji na brzegach, długość 1–80. Indeks `(owner_id, created_at desc)`. RLS włączone; osobne polityki `SELECT` i `INSERT` dla `authenticated` z warunkiem `owner_id = (select auth.uid())`. Prawa: `select` i `insert (name)` dla `authenticated`, żadnych dla `anon`. Bez polityk i praw `UPDATE`/`DELETE`.

#### 2. Test izolacji

**File**: `scripts/rls.mjs`, `package.json`

**Intent**: Udowodnić izolację wprost na REST API Supabase, żeby błąd w RLS nie ukrył się za kodem aplikacji.

**Contract**: `npm run test:rls`, bez zależności, w stylu `scripts/smoke.mjs`; czyta `SUPABASE_URL` i `SUPABASE_KEY` ze środowiska i odmawia pracy, gdy adres nie jest lokalny. Tworzy konta A i B. Sprawdza, że A tworzy i czyta swój turniej; B go nie czyta, nie zmienia i nie usuwa, a turniej A pozostaje bez zmian; próba podania `owner_id` jest odrzucona; niezalogowany nie czyta ani nie dodaje; baza odrzuca nazwę pustą i 81-znakową. Kod wyjścia 1 przy dowolnym błędzie.

### Success Criteria:

#### Automated Verification:

- Migracja nakłada się na lokalną bazę: `npx supabase migration up`
- Test izolacji przechodzi: `npm run test:rls`
- Lint i typy przechodzą: `npm run lint` i `npx astro check`
- Build i dotychczasowy smoke test przechodzą

---

## Phase 2: Tworzenie, lista i strona turnieju

### Overview

Pełny przepływ od logowania po stronę turnieju, sprawdzony także z drugiego konta.

### Changes Required:

#### 1. Typ i logika turniejów

**File**: `src/types.ts`, `src/lib/services/tournaments.ts`

**Intent**: Zebrać typ, walidację i dostęp do danych w jednym miejscu, poza stronami.

**Contract**: Typ `Tournament` (`id`, `name`, `createdAt`). Schemat nazwy z `astro/zod`: obcina spacje na brzegach, 1–80 znaków. Funkcje: utworzenie, lista (najnowsze pierwsze) i odczyt po ID, które rozróżniają „brak wiersza” od błędu bazy. ID niebędące UUID oznacza brak wiersza i nie trafia do bazy.

#### 2. Zapis turnieju

**File**: `src/pages/api/tournaments/index.ts`

**Intent**: Przyjąć formularz i utworzyć turniej.

**Contract**: `POST /api/tournaments`, pole `name`, `prerender = false`. Sukces: przekierowanie na `/tournaments/<id>`. Błąd: `/dashboard?error=<kod>`, gdzie kod to nazwa pusta, za długa albo nieudany zapis; panel zamienia kod na polski komunikat i ignoruje nieznane kody. Niezalogowany: `/auth/signin`.

#### 3. Panel

**File**: `src/pages/dashboard.astro`

**Intent**: Zastąpić stronę startera polskim panelem z formularzem i listą.

**Contract**: Pole nazwy z `required` i `maxlength="80"`, przycisk blokowany po wysłaniu, żeby podwójne dotknięcie nie utworzyło dwóch turniejów. Lista linków z nazwą oraz datą i godziną w strefie `Europe/Warsaw`; stan pusty z zachętą. Błąd odczytu pokazuje komunikat zamiast pustej listy. Długie nazwy zawijają się bez poziomego przewijania.

#### 4. Strona turnieju

**File**: `src/pages/tournaments/[id].astro`

**Intent**: Dać miejsce docelowe po utworzeniu, które S-02 rozbuduje o skład.

**Contract**: Nazwa, data i link do panelu. Cudze, nieistniejące i błędne ID: status 404 i identyczna treść „Nie znaleziono turnieju”. Błąd bazy: status 500 z osobnym komunikatem.

#### 5. Ochrona tras i cel logowania

**File**: `src/middleware.ts`, `src/pages/api/auth/signin.ts`

**Intent**: Chronić nową stronę i skrócić drogę do turnieju.

**Contract**: `/tournaments` w `PROTECTED_ROUTES`; udane logowanie przekierowuje na `/dashboard`.

#### 6. Smoke test

**File**: `scripts/smoke.mjs`

**Intent**: Objąć nowy przepływ i izolację w działającej aplikacji.

**Contract**: Osobne ciasteczka i e-mail dla drugiego konta oraz sprawdzanie treści strony. Nowe kroki: logowanie prowadzi na `/dashboard`; niezalogowany nie wejdzie na `/tournaments/<id>`; pusta nazwa odrzucona; utworzenie, strona i lista właściciela; drugie konto ma pustą listę; dla niego cudze, nieistniejące i błędne ID dają 404 o tej samej treści. Test nadal działa na produkcji.

### Success Criteria:

#### Automated Verification:

- Lint, typy i build przechodzą
- Test izolacji przechodzi: `npm run test:rls`
- Rozszerzony smoke test przechodzi na podglądzie produkcyjnego buildu: `npm run smoke`

#### Manual Verification:

- Na telefonie logowanie, utworzenie turnieju i powrót do listy działają bez poziomego przewijania, także z nazwą o długości 80 znaków
- Komunikaty o błędnej nazwie i stan pusty są zrozumiałe

**Implementation Note**: Po automatycznej weryfikacji zatrzymaj się i poczekaj na ręczne potwierdzenie, zanim zaczniesz następną fazę.

---

## Phase 3: Polska strona główna i panel

### Overview

Zastąpienie treści startera opisem aplikacji po polsku.

### Changes Required:

#### 1. Strona główna

**File**: `src/components/Welcome.astro`

**Intent**: Pokazać, czym jest aplikacja i jak zacząć.

**Contract**: Nazwa „Domowy Turniej”, krótki opis i karty zgodne z PRD, bez obiecywania niegotowych funkcji jako działających. Niezalogowany widzi „Zaloguj się” i „Załóż konto”, zalogowany „Moje turnieje”. Obecny wygląd zostaje.

#### 2. Pasek i układ

**File**: `src/components/Topbar.astro`, `src/layouts/Layout.astro`

**Intent**: Przetłumaczyć elementy wspólne.

**Contract**: Polskie etykiety, w tym „Moje turnieje” i „Wyloguj się”; długi e-mail nie rozpycha paska na telefonie. `lang="pl"` i domyślny tytuł „Domowy Turniej”.

### Success Criteria:

#### Automated Verification:

- Lint, typy i build przechodzą
- Smoke test przechodzi i potwierdza polską treść strony głównej

#### Manual Verification:

- Strona główna i panel są po polsku i wyglądają poprawnie na telefonie oraz laptopie

**Implementation Note**: Po automatycznej weryfikacji zatrzymaj się i poczekaj na ręczne potwierdzenie, zanim zaczniesz następną fazę.

---

## Phase 4: Migracje w pipeline

### Overview

Produkcyjna baza dostaje migracje przed nową wersją aplikacji, a CI pilnuje izolacji kont.

### Changes Required:

#### 1. Pipeline

**File**: `.github/workflows/ci.yml`

**Intent**: Uruchamiać test izolacji w CI i nakładać migracje przed deployem.

**Contract**: `smoke` uruchamia `npm run test:rls` na lokalnym Supabase. `deploy` po buildzie instaluje Supabase CLI w tej samej wersji co `smoke`, łączy się z projektem (`supabase link`) i nakłada migracje (`supabase db push`) bez pytań, korzystając z trzech istniejących sekretów. Sekrety są widoczne tylko w tych krokach. Błąd zatrzymuje job przed `wrangler deploy`.

#### 2. Dokumentacja

**File**: `README.md`, `context/deployment/deploy-plan.md`, `CLAUDE.md`

**Intent**: Opisać nowy przebieg wdrożenia i testów.

**Contract**: Migracje przed deployem, wymagane sekrety, zmiany tylko addytywne i brak cofania migracji przez `wrangler rollback`; `npm run test:rls`; smoke na produkcji zostawia dwa konta i turniej, a usunięcie konta usuwa też turniej. W `CLAUDE.md` tylko poza blokiem 10x-cli.

### Success Criteria:

#### Automated Verification:

- CI na PR-ze przechodzi razem z testem izolacji
- Po merge job `deploy` nakłada migrację i kończy się sukcesem
- Smoke test przechodzi na produkcji

#### Manual Verification:

- Przed merge potwierdzone, że sekrety Supabase w GitHubie dotyczą produkcyjnego projektu aplikacji
- Użytkownik zatwierdza i merguje PR
- Turniej utworzony na produkcji jest widoczny po ponownym zalogowaniu na innym urządzeniu

---

## Testing Strategy

### Unit Tests:

- Brak runnera; walidację nazwy sprawdzają `test:rls` (baza) i `smoke` (aplikacja).

### Integration Tests:

- `scripts/rls.mjs`: reguły bazy z pominięciem aplikacji.
- `scripts/smoke.mjs`: przepływ i izolacja przez aplikację.

### Manual Testing Steps:

1. Zaloguj się na telefonie, utwórz turniej i wróć do listy.
2. Utwórz drugi turniej o tej samej nazwie; oba są na liście, nowszy wyżej.
3. Otwórz adres turnieju z innego konta; widzisz „Nie znaleziono turnieju”.

## Performance Considerations

Darmowy plan Workers ma limit 10 ms CPU na żądanie, a część dotychczasowych żądań go przekraczała. Strony wykonują jedno zapytanie domenowe i nie ładują React.

## Migration Notes

Migracja tylko dodaje tabelę, więc poprzednia wersja aplikacji działa z nową bazą. `wrangler rollback` nie cofa migracji; błąd w bazie naprawia kolejna migracja.

## References

- Roadmapa: `context/foundation/roadmap.md` (S-01)
- Wymagania: `context/foundation/prd.md` (FR-002, FR-003, FR-004, Access Control)
- Wdrożenie: `context/deployment/deploy-plan.md`
- Wzorzec trasy z formularzem: `src/pages/api/auth/signin.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Baza i izolacja kont

#### Automated

- [x] 1.1 Migracja nakłada się na lokalną bazę: `npx supabase migration up` — d5c94fe
- [x] 1.2 Test izolacji przechodzi: `npm run test:rls` — d5c94fe
- [x] 1.3 Lint i typy przechodzą: `npm run lint` i `npx astro check` — d5c94fe
- [x] 1.4 Build i dotychczasowy smoke test przechodzą — d5c94fe

### Phase 2: Tworzenie, lista i strona turnieju

#### Automated

- [x] 2.1 Lint, typy i build przechodzą — 293cc09
- [x] 2.2 Test izolacji przechodzi: `npm run test:rls` — 293cc09
- [x] 2.3 Rozszerzony smoke test przechodzi na podglądzie produkcyjnego buildu: `npm run smoke` — 293cc09

#### Manual

- [x] 2.4 Na telefonie logowanie, utworzenie turnieju i powrót do listy działają bez poziomego przewijania, także z nazwą o długości 80 znaków — 293cc09
- [x] 2.5 Komunikaty o błędnej nazwie i stan pusty są zrozumiałe — 293cc09

### Phase 3: Polska strona główna i panel

#### Automated

- [x] 3.1 Lint, typy i build przechodzą — d2e8dd9
- [x] 3.2 Smoke test przechodzi i potwierdza polską treść strony głównej — d2e8dd9

#### Manual

- [x] 3.3 Strona główna i panel są po polsku i wyglądają poprawnie na telefonie oraz laptopie — d2e8dd9

### Phase 4: Migracje w pipeline

#### Automated

- [x] 4.1 CI na PR-ze przechodzi razem z testem izolacji — 8ef4ef6
- [x] 4.2 Po merge job `deploy` nakłada migrację i kończy się sukcesem — 8ef4ef6
- [x] 4.3 Smoke test przechodzi na produkcji — 8ef4ef6

#### Manual

- [x] 4.4 Przed merge potwierdzone, że sekrety Supabase w GitHubie dotyczą produkcyjnego projektu aplikacji — 8ef4ef6
- [x] 4.5 Użytkownik zatwierdza i merguje PR — 8ef4ef6
- [x] 4.6 Turniej utworzony na produkcji jest widoczny po ponownym zalogowaniu na innym urządzeniu — 8ef4ef6
