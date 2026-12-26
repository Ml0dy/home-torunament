# Usuwanie turnieju (S-06) i etap 4 planu testów — Implementation Plan

## Overview

Organizator usuwa własny turniej razem ze składem, terminarzem i wynikami: przed startem po zwykłym potwierdzeniu, po starcie po wpisaniu nazwy (FR-006). Razem z tym powstaje etap 4 z `context/foundation/test-plan.md`: testy izolacji i kompletności usuwania (ryzyka 6 i 7) oraz kontrola przy wdrożeniu, czy produkcyjna baza zgadza się z migracjami (ryzyko 5).

## Current State Analysis

- Klienci nie mają prawa `DELETE` do `tournaments` (`supabase/migrations/20261223150434_create_tournaments.sql`), więc dziś turnieju nie da się usunąć.
- Kaskady już istnieją: konto → turnieje → uczestnicy i mecze. Wyzwalacz `participants_freeze` przepuszcza usunięcie, gdy turnieju już nie ma (`supabase/migrations/20261224133500_start_tournament.sql`). Nie ma testu, który to potwierdza.
- `scripts/rls.mjs` działa tylko z kluczem `ANON_KEY`. Po usunięciu turnieju RLS ukrywa ewentualne resztki, więc bez `SERVICE_ROLE_KEY` test ich nie zobaczy i nie usunie konta.
- `scripts/check-migrations.mjs` porównuje pliki migracji między commitami. Nikt nie sprawdza samej produkcyjnej bazy: ręczna zmiana w panelu Supabase przechodzi niezauważona.

## Desired End State

Na samym dole strony turnieju jest „Usuń turniej”. Po potwierdzeniu organizator trafia na listę z jednorazowym komunikatem „Turniej został usunięty.”, a w bazie nie ma po turnieju żadnych wierszy. Obce konto dostaje odpowiedź identyczną jak dla nieistniejącego turnieju. Wdrożenie zatrzymuje się, gdy schemat produkcyjnej bazy różni się od migracji.

Sprawdzenie: `npm run test:rls`, `npm run test:unit`, `npm run smoke`, ręczny przebieg na telefonie i zielony job `deploy` z krokiem kontroli schematu.

### Key Discoveries:

- **Samo prawo `DELETE` z kaskadą się zakleszcza.** Odtworzone 2026-12-26 na lokalnej bazie. Dodawanie uczestnika trzyma blokadę `pg_advisory_xact_lock` i czeka na wiersz turnieju (klucz obcy), a usuwanie trzyma wiersz i czeka na tę blokadę. Wynik: `deadlock detected`. Z kolejnością blokad ze `start_tournament` obie operacje kończą się poprawnie.
- Porównanie `lower(normalize(btrim(…), NFC))` w lokalnej bazie poprawnie traktuje polskie litery (`Ż` = `ż`).
- Dodanie uczestnika, które czekało na usunięcie, kończy się kodem `23503`; API już zamienia go na „nie znaleziono” (`src/lib/services/participants.ts`, `toParticipantError`).
- `supabase db dump --schema public` na lokalnej bazie trwa ok. 1,5 s i obejmuje tabele, ograniczenia, indeksy, polityki, prawa, funkcje i wyzwalacze. `supabase db diff` trwał prawie minutę i wymaga pobierania pakietów w kontenerze, więc go nie używamy.
- Z `--linked` i podanym hasłem `db dump` może wymagać tokenu z odczytem poolera. `SUPABASE_ACCESS_TOKEN` w GitHubie ma to prawo według README.

## What We're NOT Doing

- Nie zmieniamy terminarza, tabeli, wyników ani edytora składu. Strona turnieju dostaje tylko nowy komponent na dole.
- Nie zmieniamy istniejących migracji ani funkcji `start_tournament`.
- Bez kosza, cofania usunięcia, usuwania z listy i usuwania wielu turniejów naraz.
- Bez usuwania konta w aplikacji. Test usuwa konto przez lokalne API administratora.
- Turniej z kompletem wyników nie ma łagodniejszego potwierdzenia: po starcie nazwa jest wymagana zawsze.
- Nie zabezpieczamy usunięcia konta w panelu Supabase przed zbiegiem z dodawaniem uczestnika. Dane pozostają wtedy spójne, a operację można powtórzyć.
- Kontrola schematu nie naprawia bazy, nie sprawdza danych ani schematów `auth` i `storage`.

## Implementation Approach

Reguły są w jednym miejscu, w funkcji `delete_tournament`: właściciel, wymagana nazwa i kolejność blokad. API tłumaczy jej błędy, a komponent tylko prowadzi organizatora. Dzięki temu start na jednym urządzeniu i usunięcie na drugim nie skasują rozpoczętego turnieju bez podania nazwy.

Faza 1 trafia na `master` osobnym PR-em, bo czeka na nią migracja S-04. Fazy 2–5 idą drugim PR-em z brancha `feat/delete-tournament`.

## Critical Implementation Details

- **Kolejność blokad:** (1) wiersz turnieju `for no key update` razem ze sprawdzeniem właściciela, (2) uczestnicy `order by id for update`, (3) `pg_advisory_xact_lock` z tym samym kluczem co w `start_tournament`, (4) odczyt `started_at` i nazwy w osobnym poleceniu, (5) `delete`. Odczyt przed blokadami widziałby stan sprzed równoczesnego startu.
- **Zasada dla S-04 i S-05:** zapis, który zmienia jeden wiersz `matches` i nie bierze innych blokad, nie zakleszcza się z usuwaniem (sprawdzone na lokalnej bazie w obu kolejnościach). Wiersz turnieju trzeba zablokować najpierw dopiero wtedy, gdy zapis zmienia kilka wierszy, używa blokady turnieju albo wyzwalacza, który blokuje inne tabele. Nowa tabela z wynikami musi mieć kaskadę od turnieju lub meczu.
- **Dwa PR-y z jednej historii:** PR fazy 1 wychodzi z osobnego brancha `feat/delete-tournament-db` utworzonego na commicie tej fazy, żeby dalsze commity nie trafiły do niego. Po jego merge'u `feat/delete-tournament` dołącza `origin/master`.
- **Lokalna baza jest wspólna dla obu torów:** migrację nakłada `npx supabase migration up`, bez `db reset` i `stop`. Poprawki funkcji przed merge'em wymagają podmiany jej ręcznie w lokalnej bazie, bo plik jest już zapisany jako nałożony.

## Phase 1: Funkcja usuwania w bazie

**Tryb: TDD** (`/10x-tdd delete-tournament phase 1`)

**Pierwszy czerwony test:** A usuwa własny turniej przed startem bez podania nazwy, a klucz serwisowy nie znajduje potem ani turnieju, ani uczestników; dziś test nie przechodzi, bo funkcji `delete_tournament` nie ma.

### Overview

Baza pozwala właścicielowi usunąć własny turniej jedyną drogą, funkcją `delete_tournament`. Testy obejmują ryzyka 6 i 7.

### Changes Required:

#### 1. Migracja

**File**: `supabase/migrations/<YYYYMMDDHHmmss>_delete_tournament.sql`

**Intent**: Dodać usuwanie własnego turnieju bez nadawania klientom prawa `DELETE`, które omijałoby nazwę i kolejność blokad. Migracja tylko dodaje funkcję, więc działająca wersja aplikacji się nie zmienia.

**Contract**: `public.delete_tournament(p_tournament_id uuid, p_name text default null) returns void`, `security definer`, `search_path = ''`, właściciel sprawdzany przez `auth.uid()`. Prawo wykonania ma tylko `authenticated`; `public` i `anon` je tracą. Błędy z kodem `P0001`:

- `tournament_not_found`: turniej nie istnieje albo należy do kogoś innego.
- `tournament_name_mismatch`: turniej jest rozpoczęty, a nazwy brakuje lub się nie zgadza. Porównanie pomija wielkość liter, spacje na brzegach, niewidoczne znaki i różnice zapisu Unicode, a ciąg spacji w środku liczy jako jedną (dodane po przeglądzie fazy 1, F1).

Przed startem nazwa nie jest sprawdzana. Kolejność blokad jak w „Critical Implementation Details”.

#### 2. Testy bazy

**File**: `scripts/rls.mjs`

**Intent**: Nowa sekcja „Deletion” udowadnia, że usuwanie kasuje dokładnie to, co trzeba, i działa przy równoczesnych operacjach. Skrypt dostaje trzecią zmienną, `SUPABASE_SERVICE_ROLE_KEY`, używaną do liczenia resztek i usunięcia konta; nadal działa tylko z lokalnym adresem.

**Contract**: Sprawdzane przypadki:

- **Izolacja:** B dostaje dla turnieju A tę samą odpowiedź co dla nieistniejącego, także po starcie i z poprawną nazwą. Niezalogowany dostaje `42501`. Bezpośredni `DELETE` na tabeli nadal jest odrzucany, także dla właściciela.
- **Nazwa po starcie:** brak, pusta i błędna są odrzucane i niczego nie usuwają. Inna wielkość polskich liter i spacje na brzegach są przyjmowane. Nazwa wpisana bez polskich znaków („Zolw” zamiast „Żółw”) jest odrzucana.
- **Kompletność:** po usunięciu rozpoczętego turnieju klucz serwisowy nie znajduje turnieju, uczestników ani meczów. Inny rozpoczęty turniej A i turniej B mają te same wiersze co wcześniej.
- **Ponowienie:** drugie usunięcie daje `tournament_not_found`.
- **Konto:** usunięcie osobnego konta z rozpoczętym turniejem kasuje wszystkie jego wiersze i nie rusza kont A i B.
- **Start i usunięcie bez nazwy naraz:** albo turniej znika, a start dostaje `tournament_not_found`, albo turniej trwa z kompletem meczów, a usunięcie dostaje `tournament_name_mismatch`.
- **Dodawanie i usuwanie naraz:** paczki po 9 osób, w wielu powtórzeniach. Usunięcie zawsze się udaje, dodawanie kończy się sukcesem, `23503` albo odmową RLS, nigdy `40P01`, i nie zostają żadne wiersze.

#### 3. Klucz serwisowy w CI i dokumentacji

**File**: `.github/workflows/ci.yml`, `README.md`, `CLAUDE.md`

**Intent**: Uruchomić rozszerzony test w CI i opisać nową zmienną. To klucz lokalnej bazy z `supabase status`, nie sekret produkcyjny. W `CLAUDE.md` zmiana tylko poza blokiem `10x-cli`.

**Contract**: Krok testu w jobie `smoke` dostaje `SERVICE_ROLE_KEY` jako `SUPABASE_SERVICE_ROLE_KEY`. Klucz nie trafia do `.env` ani `.dev.vars`. Przykład w README działa po skopiowaniu.

### Success Criteria:

#### Automated Verification:

- Migracja nakłada się na lokalną bazę: `npx supabase migration up`
- Test bazy przechodzi: `npm run test:rls`
- Test dodawania i usuwania naraz wykrywa `deadlock detected` po tymczasowym usunięciu blokady turnieju z lokalnej funkcji
- Historia migracji jest poprawna: `npm run check:migrations -- origin/master`
- Lint, typy i testy jednostkowe przechodzą: `npm run lint`, `npx astro check`, `npm run test:unit`

#### Manual Verification:

- Użytkownik zatwierdza PR fazy 1 i jego merge do `master`
- Job `deploy` nałożył migrację, a produkcja odpowiada
- Tor A wie, że migracja jest na `master`, i zna zasadę blokad dla S-04

**Implementation Note**: Po zielonych kontrolach utwórz `feat/delete-tournament-db` i za zgodą użytkownika otwórz PR. Fazy 2–4 mogą powstawać lokalnie, zanim PR trafi na `master`.

---

## Phase 2: API usuwania

**Tryb: TDD** (`/10x-tdd delete-tournament phase 2`)

**Pierwszy czerwony test:** krok smoke „właściciel usuwa turniej przed startem bez podania nazwy” oczekuje 204, a dostaje 404, bo trasy nie ma.

### Overview

Trasa usuwania z tymi samymi odpowiedziami co reszta API turnieju.

### Changes Required:

#### 1. Trasa

**File**: `src/pages/api/tournaments/[id]/index.ts`

**Intent**: Przyjąć usunięcie turnieju według wzoru `[id]/start.ts`, z klientem z `locals.supabase`.

**Contract**: `DELETE /api/tournaments/[id]`, treść JSON `{ name?: string }`, `prerender = false`.

| Sytuacja                                                 | Odpowiedź                                        |
| -------------------------------------------------------- | ------------------------------------------------ |
| Usunięto                                                 | 204                                              |
| Treść nie jest obiektem JSON lub `name` nie jest tekstem | 400 `invalid-request`                            |
| Niezalogowany                                            | 401 `unauthorized`                               |
| Cudzy, nieistniejący lub błędny adres                    | 404 `not-found`, treść jak w pozostałych trasach |
| Po starcie brak nazwy lub nazwa się nie zgadza           | 409 `name-mismatch`                              |
| Błąd bazy                                                | 500 `save-failed`                                |

#### 2. Logika

**File**: `src/lib/services/tournaments.ts`, `src/lib/services/participants.ts`

**Intent**: Odczytać treść żądania, wywołać funkcję z bazy i zamienić jej błędy na kody API. Wspólna tabela błędów w `participants.ts` dostaje jeden wpis, `name-mismatch`.

**Contract**: `readConfirmedName(request)` i `deleteTournament(supabase, id, name)`, która zwraca `null` po sukcesie albo kod błędu. Reguła porównania nazw zostaje w bazie. Nazwa ze znakami, których baza nie przyjmie (znak NUL, uszkodzony Unicode), daje `name-mismatch`, a nie 500.

#### 3. Smoke test

**File**: `scripts/smoke.mjs`

**Intent**: Sprawdzić cały przebieg przez serwer (ryzyko 6 i 7). Kroki usuwania stoją przed `signout`, po wszystkich krokach korzystających z tych turniejów.

**Contract**: Obce konto, nieistniejący i błędny adres dostają identyczne 404, a niezalogowany 401. Po starcie brak nazwy i zła nazwa dają 409, a turniej nadal się otwiera. Poprawna nazwa inną wielkością liter daje 204, a strona turnieju daje 404 jak dla nieistniejącego. Turniej przed startem usuwa się bez nazwy. Zepsuta treść daje 400. Pierwszy turniej zostaje, bo sprawdza go końcowy krok „tournament is still there”. Opis turniejów zostających po smoke teście w `README.md` i `CLAUDE.md` odpowiada nowej liczbie.

### Success Criteria:

#### Automated Verification:

- Smoke test przechodzi na zbudowanej aplikacji: `npm run build`, `npm run preview`, `npm run smoke`
- Test bazy nadal przechodzi: `npm run test:rls`
- Lint i typy przechodzą: `npm run lint`, `npx astro check`

---

## Phase 3: Komponent na stronie turnieju

**Tryb: implement** (`/10x-implement delete-tournament phase 3`)

### Overview

Organizator usuwa turniej z dołu jego strony i widzi potwierdzenie na liście.

### Changes Required:

#### 1. Komponent i hook

**File**: `src/components/tournaments/DeleteTournament.tsx`, `src/components/hooks/useDeleteTournament.ts`

**Intent**: Dodać przycisk „Usuń turniej” i pytanie w tym samym miejscu, według wzoru `StartTournament.tsx`. Hook ma własne wysyłanie, bo `useParticipants.ts` należy do toru A.

**Contract**: Właściwości: `tournamentId`, `name`, `started`, oraz podgląd stanu dla `/dev/ui` jak w `AuthForm`.

- **Przed startem:** pytanie z nazwą turnieju i informacją, że składu nie da się odzyskać; przyciski „Usuń” (czerwony) i „Anuluj”.
- **Po starcie:** informacja, że znikną skład, terminarz i wyniki, oraz pole na nazwę. Pusta nazwa daje komunikat pod polem bez wysyłania żądania.
- **Turniej ruszył na innym urządzeniu:** po `name-mismatch` w wersji sprzed startu komponent przechodzi na wersję z nazwą i wyjaśnia, dlaczego. Strona się nie przeładowuje.
- **Zła nazwa lub brak sieci:** komunikat przy polu albo pod przyciskami, a wpisany tekst zostaje.
- **Zachowanie jak przy starcie:** fokus na pytaniu, Escape anuluje, drugie stuknięcie w ciągu 500 ms się nie liczy, w trakcie wysyłania przyciski są zablokowane.
- **Po sukcesie:** `location.replace` na `/dashboard?notice=tournament-deleted`, żeby „Wstecz” nie prowadziło do usuniętego turnieju. 404 prowadzi na `/dashboard` bez komunikatu, 401 na logowanie.

#### 2. Strona turnieju

**File**: `src/pages/tournaments/[id].astro`

**Intent**: Wstawić komponent jako ostatni element `<main>`. Pozostałej treści strony nie zmieniać.

**Contract**: Jeden import i jeden element, widoczny zawsze, gdy turniej się wczytał, także gdy nie wczytał się skład lub terminarz.

#### 3. Komunikat na liście

**File**: `src/pages/dashboard.astro`, `src/lib/services/tournaments.ts`

**Intent**: Pokazać „Turniej został usunięty.” nad listą. Kod z adresu jest zamieniany na znany tekst, jak przy `getFormErrorMessage`, więc tekst z adresu nigdy nie trafia na stronę.

**Contract**: Element z `role="status"`. Skrypt usuwa parametr z adresu po wyświetleniu, więc odświeżenie nie powtarza komunikatu. Nieznany kod niczego nie pokazuje; smoke test sprawdza oba przypadki.

#### 4. Podgląd stanów

**File**: `src/dev/ui.astro`

**Intent**: Pokazać stany komponentu bez uruchamiania całego przepływu.

**Contract**: Sekcja „Usuwanie turnieju”: przycisk, pytanie przed startem, pytanie po starcie z długą nazwą (80 znaków), zła nazwa, trwa usuwanie.

### Success Criteria:

#### Automated Verification:

- Lint, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build`
- Smoke test z krokami komunikatu na liście przechodzi: `npm run smoke`
- Zmiana w `src/pages/tournaments/[id].astro` obejmuje tylko import i jeden element

#### Manual Verification:

- Na szerokości 375 px usunięcie przed startem i po starcie działa bez poziomego przewijania, także z nazwą na 80 znaków
- „Wstecz” po usunięciu nie pokazuje usuniętego turnieju ani na jego stronie, ani na liście
- Dwa okna: start w jednym i usunięcie w drugim prowadzi do prośby o nazwę
- Przy wyłączonej sieci pojawia się komunikat, a wpisana nazwa zostaje
- Klawiatura: fokus na pytaniu, Escape anuluje, fokus wraca na przycisk

---

## Phase 4: Porównanie schematów

**Tryb: TDD** (`/10x-tdd delete-tournament phase 4`)

**Pierwszy czerwony test:** dwa zrzuty różniące się jednym prawem (`GRANT UPDATE` dla `authenticated` na `tournaments`) mają dać różnicę; dziś test nie przechodzi, bo porównania nie ma.

### Overview

Skrypt porównuje dwa zrzuty schematu i wypisuje różnice. Nie łączy się z żadną bazą.

### Changes Required:

#### 1. Skrypt i testy

**File**: `scripts/check-schema.mjs`, `scripts/check-schema.test.mjs`

**Intent**: Odróżnić prawdziwą rozbieżność od stałych różnic między lokalną a hostowaną bazą Supabase. Nazwa testu sprawia, że hooki i CI uruchamiają go same.

**Contract**: `node scripts/check-schema.mjs <oczekiwany.sql> <rzeczywisty.sql>`. Kod 0 oznacza zgodność, kod 1 różnicę wypisaną z oznaczeniem, czego brakuje w produkcji, a co jest w niej nadmiarowe. Import modułu w teście nie uruchamia porównania.

- **Pomijane:** puste wiersze, ustawienia sesji (`SET`, `set_config`), `ALTER DEFAULT PRIVILEGES`, prawa `service_role` (aplikacja go nie używa) oraz właściciel i komentarz schematu `public`.
- **Porównywane:** wszystko inne, w tym całe treści funkcji razem z komentarzami i prawa `anon` oraz `authenticated`.
- **Błąd zamiast zgodności:** plik pusty albo bez tabeli `tournaments`, żeby nieudany zrzut nie przeszedł jako „bez różnic”.

Testy: zgodność, zmieniona polityka, dodane i brakujące prawo, zmieniona treść funkcji, dodatkowa tabela, każda pomijana różnica, pusty plik.

### Success Criteria:

#### Automated Verification:

- Testy porównania przechodzą: `npm run test:unit`
- Dwa zrzuty lokalnej bazy są zgodne, a zrzut z ręcznie zmienionym prawem w pliku daje kod 1
- Lint przechodzi: `npm run lint`

---

## Phase 5: Bramka przy wdrożeniu i dokumentacja

**Tryb: implement** (`/10x-implement delete-tournament phase 5`)

### Overview

Wdrożenie zatrzymuje się, gdy produkcyjna baza nie zgadza się z migracjami. Etap 4 planu testów zostaje opisany i zamknięty.

### Changes Required:

#### 1. Pipeline

**File**: `.github/workflows/ci.yml`

**Intent**: Porównać produkcję z bazą, na której przeszły testy tego samego commita. Produkcja jest tylko czytana.

**Contract**: Job `smoke` zapisuje zrzut `supabase db dump --local --schema public` jako artefakt. Job `deploy` po „Apply database migrations”, a przed „Deploy to Cloudflare Workers”, pobiera artefakt, robi taki sam zrzut z `--linked` i uruchamia `check-schema.mjs`. Różnica lub nieudany zrzut zatrzymuje wdrożenie. Krok używa istniejących sekretów. Zrzut zawiera sam schemat, bez danych organizatorów.

#### 2. Dokumentacja

**File**: `README.md`, `context/deployment/deploy-plan.md`

**Intent**: Opisać, co zrobić, gdy bramka zgłosi różnicę: ręczną zmianę na produkcji odtworzyć w nowej migracji albo cofnąć (robi to użytkownik), a stałą różnicę środowisk dodać do pomijanych razem z testem.

**Contract**: README „Deployment” i „CI”, deploy-plan „If something goes wrong”.

#### 3. Plan testów

**File**: `context/foundation/test-plan.md`

**Intent**: Zapisać wzorce z tego etapu i zamknąć go.

**Contract**: §3 wiersz 4 (status i folder), §5 (bramka zgodności bazy), §6.2 (liczenie resztek kluczem serwisowym, test równoczesnych operacji), §6.6 (notatka o zakleszczeniu). Wierszy pozostałych etapów nie zmieniać.

### Success Criteria:

#### Automated Verification:

- Wszystkie kontrole przechodzą lokalnie: `npm run lint`, `npx astro check`, `npm run test:unit`, `npm run test:rls`, `npm run build`, `npm run smoke`
- Joby `ci` i `smoke` są zielone na PR-ze, a artefakt ze schematem istnieje

#### Manual Verification:

- Użytkownik zatwierdza drugi PR i jego merge, uzgodniony z torem A
- Job `deploy` na `master` pokazuje zgodność schematów i wdraża aplikację
- Smoke test na produkcji przechodzi, a użytkownik dostaje listę kont testowych do usunięcia

---

## Testing Strategy

### Unit Tests:

- Porównanie schematów na małych zrzutach napisanych ręcznie (faza 4).

### Integration Tests:

- **Baza (`scripts/rls.mjs`):** izolacja, nazwa po starcie, brak resztek, nietknięte dane innych, usunięcie konta, dwa wyścigi.
- **HTTP (`scripts/smoke.mjs`):** kody odpowiedzi, identyczne 404, komunikat na liście.

### Manual Testing Steps:

1. Na szerokości 375 px usuń turniej przed startem, potem sprawdź „Wstecz” i odświeżenie listy.
2. Usuń rozpoczęty turniej: najpierw z pustą i złą nazwą, potem z poprawną pisaną małymi literami.
3. Otwórz turniej w dwóch oknach, rozpocznij w jednym i usuń w drugim.
4. Wyłącz sieć w trakcie usuwania, włącz ją i ponów.

## Performance Considerations

Najwięcej wierszy ma turniej na 16 osób: 16 uczestników i 120 meczów. Usunięcie nie wymaga optymalizacji. Zrzut schematu dodaje do wdrożenia niewiele czasu.

## Migration Notes

Migracja tylko dodaje funkcję. Cofnięcie wersji aplikacji jej nie usuwa i niczego nie psuje. Migracja S-04 musi mieć późniejszy znacznik czasu, więc tor A dołącza `origin/master` po merge'u fazy 1. Jeśli przed tą migracją na `master` trafi nowsza, zmień znacznik tej.

Od merge'u fazy 1 `npm run test:rls` wymaga trzeciej zmiennej także w torze A.

## References

- Wymagania: `context/foundation/prd.md` (FR-002, FR-006, Access Control)
- Plan testów: `context/foundation/test-plan.md` (ryzyka 5, 6 i 7, etap 4)
- Kolejność blokad: `supabase/migrations/20261224133500_start_tournament.sql`, przegląd `context/archive/2026-12-24-start-tournament-schedule/reviews/impl-review.md` (F3)
- Wzór pytania: `src/components/tournaments/StartTournament.tsx`
- Wzór trasy: `src/pages/api/tournaments/[id]/start.ts`
- Zasady pracy na dwóch torach: `context/foundation/git-workflow.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Funkcja usuwania w bazie

#### Automated

- [x] 1.1 Migracja nakłada się na lokalną bazę: `npx supabase migration up` — 85c5b11
- [x] 1.2 Test bazy przechodzi: `npm run test:rls` — 85c5b11
- [x] 1.3 Test dodawania i usuwania naraz wykrywa `deadlock detected` po tymczasowym usunięciu blokady turnieju z lokalnej funkcji — 85c5b11
- [x] 1.4 Historia migracji jest poprawna: `npm run check:migrations -- origin/master` — 85c5b11
- [x] 1.5 Lint, typy i testy jednostkowe przechodzą: `npm run lint`, `npx astro check`, `npm run test:unit` — 85c5b11

#### Manual

- [x] 1.6 Użytkownik zatwierdza PR fazy 1 i jego merge do `master` — 5b5857e
- [x] 1.7 Job `deploy` nałożył migrację, a produkcja odpowiada — 5b5857e
- [x] 1.8 Tor A wie, że migracja jest na `master`, i zna zasadę blokad dla S-04 — 5b5857e

### Phase 2: API usuwania

#### Automated

- [x] 2.1 Smoke test przechodzi na zbudowanej aplikacji: `npm run build`, `npm run preview`, `npm run smoke` — 4b8bdaf
- [x] 2.2 Test bazy nadal przechodzi: `npm run test:rls` — 4b8bdaf
- [x] 2.3 Lint i typy przechodzą: `npm run lint`, `npx astro check` — 4b8bdaf

### Phase 3: Komponent na stronie turnieju

#### Automated

- [x] 3.1 Lint, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build` — 29b8e78
- [x] 3.2 Smoke test z krokami komunikatu na liście przechodzi: `npm run smoke` — 29b8e78
- [x] 3.3 Zmiana w `src/pages/tournaments/[id].astro` obejmuje tylko import i jeden element — 29b8e78

#### Manual

- [x] 3.4 Na szerokości 375 px usunięcie przed startem i po starcie działa bez poziomego przewijania, także z nazwą na 80 znaków — 29b8e78
- [x] 3.5 „Wstecz” po usunięciu nie pokazuje usuniętego turnieju ani na jego stronie, ani na liście — 29b8e78
- [x] 3.6 Dwa okna: start w jednym i usunięcie w drugim prowadzi do prośby o nazwę — 29b8e78
- [x] 3.7 Przy wyłączonej sieci pojawia się komunikat, a wpisana nazwa zostaje — 29b8e78
- [x] 3.8 Klawiatura: fokus na pytaniu, Escape anuluje, fokus wraca na przycisk — 29b8e78

### Phase 4: Porównanie schematów

#### Automated

- [x] 4.1 Testy porównania przechodzą: `npm run test:unit` — 7d0e9ac
- [x] 4.2 Dwa zrzuty lokalnej bazy są zgodne, a zrzut z ręcznie zmienionym prawem w pliku daje kod 1 — 7d0e9ac
- [x] 4.3 Lint przechodzi: `npm run lint` — 7d0e9ac

### Phase 5: Bramka przy wdrożeniu i dokumentacja

#### Automated

- [x] 5.1 Wszystkie kontrole przechodzą lokalnie: `npm run lint`, `npx astro check`, `npm run test:unit`, `npm run test:rls`, `npm run build`, `npm run smoke` — 4cb95ac
- [x] 5.2 Joby `ci` i `smoke` są zielone na PR-ze, a artefakt ze schematem istnieje — 48db0f7

#### Manual

- [x] 5.3 Użytkownik zatwierdza drugi PR i jego merge, uzgodniony z torem A — 48db0f7
- [x] 5.4 Job `deploy` na `master` pokazuje zgodność schematów i wdraża aplikację — 48db0f7
- [x] 5.5 Smoke test na produkcji przechodzi, a użytkownik dostaje listę kont testowych do usunięcia — 48db0f7
