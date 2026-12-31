---
project: "Domowy Turniej (Liga)"
version: 1
status: draft
created: 2026-12-23
updated: 2026-12-31
prd_version: 1
main_goal: speed
top_blocker: time
milestone_id: first-tournament-evening
milestone_seq: 1
milestone_status: open
---

# Roadmap: Domowy Turniej (Liga)

> Źródła: `context/foundation/prd.md` (v1) oraz automatycznie zbadany stan kodu.
> Dokument edytujemy w miejscu; następny kamień milowy kontynuuje ten plik. Archiwizacja tylko wtedy, gdy zastępuje go niezależna roadmapa.
> Wycinki są ułożone w kolejności zależności. Tabela „At a glance” jest indeksem.

## Milestone

**M-1: Pierwszy wieczorny turniej w aplikacji** — Status: open

- **Intent:** Organizator prowadzi cały turniej ze znajomymi w jednej aplikacji, od składu po aktualną tabelę, bez Excela i bez osobnego generatora terminarza.
- **Source materials:** `context/foundation/prd.md` (v1)
- **Done when:** każdy F-NN i S-NN poniżej ma status `done`.
- **Scope anchors:** US-01; FR-001–FR-004, FR-006–FR-014 (wszystkie konieczne wymagania PRD).

## Vision recap

Organizacja małego turnieju wymaga dziś dwóch narzędzi: generatora terminarza, w którym nie da się wygodnie wpisywać wyników, oraz ręcznej tabeli w Excelu. Wartością produktu jest połączenie terminarza i wyników w jednym miejscu. Korekty zdarzają się często, więc poprawienie lub wyczyszczenie wyniku musi od razu dawać poprawną tabelę.

## North star

**S-04: Organizator może zapisać wynik meczu i od razu zobaczyć przeliczoną tabelę** — ten wycinek domyka główne kryterium sukcesu z PRD (turniej, terminarz i pierwszy wynik bez otwierania Excela), a przy celu `speed` prowadzi do niego najkrótsza ścieżka S-01 → S-02 → S-03 → S-04.

> Gwiazda przewodnia (north star) to najmniejszy pełny przepływ, którego dostarczenie dowodzi, że produkt działa. Stoi tak wcześnie, jak pozwalają zależności, bo reszta ma znaczenie tylko wtedy, gdy ten przepływ się sprawdzi.

## At a glance

| ID   | Change ID                   | Outcome (organizator może …)                                   | Prerequisites | PRD refs                              | Status |
| ---- | --------------------------- | -------------------------------------------------------------- | ------------- | ------------------------------------- | ------ |
| S-01 | own-tournaments             | utworzyć turniej i zobaczyć listę wyłącznie własnych turniejów | —             | FR-002, FR-003, FR-004                | done   |
| S-02 | tournament-participants     | ułożyć skład turnieju przed startem                            | S-01          | US-01, FR-002, FR-007                 | done   |
| S-03 | start-tournament-schedule   | rozpocząć turniej i przeglądać kompletny terminarz             | S-02          | US-01, FR-002, FR-008, FR-009         | done   |
| S-04 | first-result-live-standings | zapisać wynik meczu i od razu zobaczyć przeliczoną tabelę      | S-03          | US-01, FR-002, FR-010, FR-013, FR-014 | done   |
| S-05 | correct-and-clear-results   | poprawić lub wyczyścić wynik i nadal widzieć poprawną tabelę   | S-04          | US-01, FR-002, FR-011, FR-012, FR-013 | done   |
| S-06 | delete-tournament           | usunąć własny turniej z potwierdzeniem zależnym od jego stanu  | S-03          | FR-002, FR-006                        | done   |
| S-07 | instant-signup              | założyć konto i od razu pracować jako zalogowany               | —             | FR-001                                | done   |
| S-08 | gray-green-theme            | korzystać z panelu w szaro-zielonym, sportowym wyglądzie       | S-01          | — (decyzja użytkownika)               | done   |

## Streams

Pomoc nawigacyjna: grupuje elementy o wspólnym łańcuchu zależności. Kanoniczna kolejność wynika z pól Prerequisites; tabela pokazuje proponowaną kolejność czytania równoległych ścieżek.

| Stream | Theme             | Chain                                      | Note                                                                           |
| ------ | ----------------- | ------------------------------------------ | ------------------------------------------------------------------------------ |
| A      | Przebieg turnieju | `S-01` → `S-02` → `S-03` → `S-04` → `S-05` | Najkrótsza droga do działającego wieczoru; przy celu `speed` ma pierwszeństwo. |
| B      | Usuwanie turnieju | `S-06`                                     | Odgałęzia się od strumienia A po `S-03`.                                       |
| C      | Rejestracja       | `S-07`                                     | Samodzielny; można go wykonać w dowolnym momencie.                             |
| D      | Wygląd            | `S-08`                                     | Osobny tor obok S-02; po nim ten sam tor bierze S-07 i stronę główną.          |

## Baseline

Stan kodu na `2026-12-23` (zbadany automatycznie, potwierdzony przez użytkownika).
Elementy oznaczone jako present nie są budowane ponownie. To punkt wyjścia sprzed S-01; obecny stan opisuje akapit pod listą.

- **Frontend:** present — strony i wyspy interaktywne ze startera (`src/pages/`, `src/components/`); teksty po angielsku, brak ekranów turnieju.
- **Backend / API:** partial — tylko trasy logowania i rejestracji (`src/pages/api/auth/`), brak tras domenowych.
- **Data:** absent — jest klient bazy (`src/lib/supabase.ts`), brak tabel, migracji i reguł izolacji.
- **Auth:** partial — logowanie, wylogowanie i ochrona panelu działają (`src/middleware.ts`); rejestracja kończy się stroną „sprawdź e-mail” (`src/pages/api/auth/signup.ts`).
- **Deploy / infra:** present — wdrożenie produkcyjne, CI ze smoke testem i automatyczny deploy z `master` (`.github/workflows/ci.yml`); deploy nie nakłada migracji bazy.
- **Observability:** partial — logi platformy włączone (`wrangler.jsonc`), brak śledzenia błędów.

**Stan na `2026-12-29`:** wszystkie wycinki S-01–S-08 są na produkcji. Działają rejestracja z natychmiastowym logowaniem, turnieje, skład, terminarz, wyniki z korektą i czyszczeniem, tabela oraz usuwanie turnieju. Dane chroni RLS, a deploy nakłada migracje i porównuje schemat bazy. Najważniejsze ścieżki sprawdzają testy w przeglądarce (`tests/e2e/`), a czerwony test zatrzymuje wdrożenie. Nadal nie ma śledzenia błędów.

## Foundations

Brak. Każdą lukę z Baseline domyka pierwszy wycinek, który jej potrzebuje: dane i izolację kont S-01, a rejestrację S-07. Osobny fundament opóźniałby pierwszy efekt widoczny dla użytkownika. PRD nie wymaga śledzenia błędów, więc wystarczają istniejące logi.

## Slices

### S-01: Własne turnieje

- **Outcome:** organizator może utworzyć turniej z nazwą i zobaczyć listę wyłącznie własnych turniejów; cudzy turniej daje odpowiedź „nie znaleziono”. Strona główna i panel są po polsku.
- **Change ID:** own-tournaments
- **PRD refs:** FR-002, FR-003, FR-004
- **Prerequisites:** —
- **Parallel with:** S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Pierwszy zapis danych ustala wzorzec izolacji kont dla całej reszty; błąd tutaj powieliłby się w składzie, terminarzu i wynikach, dlatego dostęp z drugiego konta sprawdzamy już w tym wycinku.
- **Status:** done

### S-02: Skład turnieju

- **Outcome:** organizator może przed startem dodawać, edytować i usuwać uczestników (maksymalnie 16), a duplikat imienia jest odrzucany z komunikatem.
- **Change ID:** tournament-participants
- **PRD refs:** US-01, FR-002, FR-007
- **Prerequisites:** S-01
- **Parallel with:** S-07, S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Unikalność imion (bez względu na wielkość liter i spacje na brzegach) jest potrzebna przed terminarzem, bo późniejsza tabela rozstrzyga remisy punktowe także alfabetycznie.
- **Status:** done

### S-03: Start turnieju i terminarz

- **Outcome:** organizator może rozpocząć turniej z 3–16 uczestnikami i przeglądać wylosowany terminarz w kolejkach z informacją o pauzie; skład i terminarz są od tej chwili zablokowane.
- **Change ID:** start-tournament-schedule
- **PRD refs:** US-01, FR-002, FR-008, FR-009
- **Prerequisites:** S-02
- **Parallel with:** S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Po starcie terminarza nie da się poprawić, więc jego poprawność dla każdej liczby graczy 3–16 trzeba potwierdzić testami automatycznymi, zanim powstaną na nim wyniki.
- **Status:** done

### S-04: Pierwszy wynik i tabela

- **Outcome:** organizator może zapisać wynik meczu i od razu zobaczyć przeliczoną tabelę oraz wyróżniony najbliższy nierozegrany mecz; wynik równy jest odrzucany z komunikatem.
- **Change ID:** first-result-live-standings
- **PRD refs:** US-01, FR-002, FR-010, FR-013, FR-014
- **Prerequisites:** S-03
- **Parallel with:** S-06, S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Kolejność przy równej liczbie punktów (mini-tabela, potem bilanse) to najłatwiejsze miejsce na cichy błąd, dlatego pełne kryteria z PRD wchodzą razem z pierwszą tabelą i mają testy automatyczne.
- **Status:** done

### S-05: Korekta i czyszczenie wyniku

- **Outcome:** organizator może poprawić zapisany wynik lub wyczyścić go po potwierdzeniu, a tabela i najbliższy mecz od razu odpowiadają nowemu stanowi.
- **Change ID:** correct-and-clear-results
- **PRD refs:** US-01, FR-002, FR-011, FR-012, FR-013
- **Prerequisites:** S-04
- **Parallel with:** S-06, S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Tabela mogłaby zachować ślad starego wyniku; wycinek stoi tuż po S-04, bo bez bezpiecznych korekt organizator wróciłby do Excela.
- **Status:** done

### S-06: Usuwanie turnieju

- **Outcome:** organizator może usunąć własny turniej wraz ze składem, terminarzem i wynikami: przed startem po zwykłym potwierdzeniu, w trakcie po wpisaniu jego nazwy.
- **Change ID:** delete-tournament
- **PRD refs:** FR-002, FR-006
- **Prerequisites:** S-03
- **Parallel with:** S-04, S-05, S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Usunięcia nie da się cofnąć; wycinek czeka na S-03, bo dopiero wtedy istnieje turniej w trakcie, który wymaga mocniejszego potwierdzenia.
- **Status:** done

### S-07: Rejestracja z natychmiastowym zalogowaniem

- **Outcome:** nowy organizator może założyć konto e-mailem i hasłem i od razu trafić do aplikacji jako zalogowany, bez komunikatu o potwierdzaniu e-maila; ekrany logowania i rejestracji są po polsku.
- **Change ID:** instant-signup
- **PRD refs:** FR-001
- **Prerequisites:** —
- **Parallel with:** S-01, S-02, S-03, S-04, S-05, S-06, S-08
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Smoke test oczekuje dziś strony „sprawdź e-mail”, więc trzeba go zmienić razem z przepływem, inaczej CI zablokuje wdrożenie; wycinek nie wstrzymuje reszty, bo logowanie już działa.
- **Status:** done

### S-08: Szaro-zielony wygląd

- **Outcome:** organizator widzi panel w szaro-zielonym wyglądzie ze sportową czcionką z polskimi znakami, a kolejne ekrany korzystają z tych samych kolorów i wspólnych komponentów (przycisk, pole, karta).
- **Change ID:** gray-green-theme
- **PRD refs:** — (decyzja użytkownika 2026-12-24; zasady w `context/foundation/design.md`)
- **Prerequisites:** S-01
- **Parallel with:** S-02, S-07
- **Blockers:** —
- **Unknowns:** —
- **Risk:** Przebudowa wszystkich ekranów naraz zabrałaby czas głównej ścieżce. Wycinek obejmuje kolory, czcionki, wspólne komponenty, górny pasek i panel. Stronę turnieju zmienia S-02, ekrany logowania S-07.
- **Status:** done

## Backlog Handoff

Wszystkie wycinki są zrobione, więc żaden nie czeka na `/10x-plan`. Następne powstaną z nowego kamienia milowego. Kandydaci to drabinka pucharowa i własne zasady: opis w sekcji „Parked”, pytania do rozstrzygnięcia w „Open Roadmap Questions”.

| Roadmap ID | Change ID                   | Issue title                                  | Issue | Status |
| ---------- | --------------------------- | -------------------------------------------- | ----- | ------ |
| S-01       | own-tournaments             | Tworzenie i lista własnych turniejów         | #5    | done   |
| S-02       | tournament-participants     | Skład turnieju przed startem                 | #6    | done   |
| S-03       | start-tournament-schedule   | Start turnieju i terminarz każdy z każdym    | #7    | done   |
| S-04       | first-result-live-standings | Zapis wyniku i tabela przeliczana na bieżąco | #8    | done   |
| S-05       | correct-and-clear-results   | Korekta i czyszczenie wyniku                 | #9    | done   |
| S-06       | delete-tournament           | Usuwanie turnieju z potwierdzeniem           | #10   | done   |
| S-07       | instant-signup              | Rejestracja z natychmiastowym zalogowaniem   | #11   | done   |
| S-08       | gray-green-theme            | Szaro-zielony wygląd i sportowa czcionka     | —     | done   |

Wymaganie wspólne dla każdego wycinka z ekranem (PRD, Non-Functional Requirements): obsługa na telefonie bez poziomego przewijania i trwałość potwierdzonego zapisu.

## Open Roadmap Questions

Do rozstrzygnięcia przed planowaniem kandydatów na następny kamień milowy:

1. **Drabinka: co przy liczbie graczy innej niż 4, 8 lub 16?** Np. wolny los w pierwszej rundzie i kto go dostaje. — Owner: użytkownik. Block: drabinka pucharowa.
2. **Drabinka: osobny rodzaj turnieju czy faza finałowa po lidze? Czy jest mecz o 3. miejsce?** — Owner: użytkownik. Block: drabinka pucharowa.
3. **Drabinka: co z dalszymi meczami, gdy organizator poprawi lub wyczyści wynik wcześniejszej rundy?** — Owner: użytkownik. Block: drabinka pucharowa.
4. **Własne zasady: co dokładnie można ustawić?** Kandydaci: punkty za wygraną i porażkę oraz kolejność kryteriów przy równej liczbie punktów. Czy remis w meczu ma być dozwolony? PRD dziś go odrzuca. — Owner: użytkownik. Block: własne zasady.
5. **Własne zasady: czy można je zmienić po starcie turnieju?** — Owner: użytkownik. Block: własne zasady.

Rozstrzygnięte przez użytkownika 2026-12-23:

- **Migracje produkcyjnej bazy idą przez CI/CD.** Po merge do `master` pipeline nakłada nowe migracje, a dopiero potem wdraża aplikację; nieudana migracja zatrzymuje wdrożenie. Krok dodał S-01 (pierwszy wycinek z tabelami). Zmiany powinny być addytywne (nowe tabele), bo cofnięcie wersji aplikacji nie cofa migracji.
- **Interfejs jest w całości po polsku.** S-01 zastępuje stronę główną startera polską i tłumaczy panel; S-07 tłumaczy ekrany logowania i rejestracji wraz z komunikatami. Nowe ekrany od razu powstają po polsku.
- **Praca idzie dwoma torami (decyzja z 2026-12-24).** Tor A prowadzi S-02 i dalsze wycinki przebiegu turnieju, tor B zaczyna od S-08. S-08 trafia na `master` przed ekranem składu z S-02.

## Parked

Kandydaci na następny kamień milowy (decyzja użytkownika z 2026-12-30). Strona główna zapowiada oba jako „Wkrótce”:

- **Drabinka pucharowa** (`knockout-bracket`) — organizator może poprowadzić turniej, w którym przegrany odpada, a zwycięzca gra dalej aż do finału. Why parked: PRD §Non-Goals wyłącza drabinkę z MVP, więc przed planowaniem trzeba uzupełnić PRD. Przed wdrożeniem: ochrona zapisanego wyniku trafia do bazy (`context/domain/02-invariant-aggregate-refactor.md`).
- **Własne zasady** (`custom-rules`) — organizator może ustalić punktację i to, co decyduje o miejscu w tabeli przy równej liczbie punktów. Why parked: PRD opisuje jedną stałą punktację i kolejność kryteriów (§Business Logic), więc przed planowaniem trzeba je uzupełnić.

Pozostałe:

- **Edycja nazwy turnieju (FR-005)** — Why parked: nice-to-have w PRD; przy celu `speed` ustępuje wymaganiom koniecznym.
- **Dogrywka dla grupy 3+ graczy (FR-015)** — Why parked: nice-to-have w PRD; kolejność rozstrzygają kryteria ogólne. Przed wdrożeniem: ochrona zapisanego wyniku trafia do bazy (`context/domain/02-invariant-aggregate-refactor.md`).
- **Inne formaty i dyscypliny (poza drabinką powyżej)** — Why parked: PRD §Non-Goals; faza grupowa, tryb mieszany, zasady setowe i pole „dyscyplina”.
- **Konta uczestników i publiczny podgląd (link, kod QR)** — Why parked: PRD §Non-Goals; po MVP.
- **Historia zmian wyników, rankingi i statystyki** — Why parked: PRD §Non-Goals; korekta nadpisuje wynik.
- **Funkcje AI w produkcie** — Why parked: PRD §Non-Goals; wartością jest niezawodność terminarza i tabeli.
- **Natywna aplikacja mobilna** — Why parked: PRD §Non-Goals; tylko web działający na telefonie.
- **Turnieje powyżej 16 graczy** — Why parked: PRD §Non-Goals; wymagałyby faz grupowych.
- **Potwierdzanie e-maila i reset hasła** — Why parked: PRD §Non-Goals; rejestracja od razu loguje.
- **Podgląd na żywo na drugim ekranie** — Why parked: PRD §Non-Goals; przydatny przy kilku meczach naraz, poza MVP.
- **Ogłoszenie końca turnieju i zwycięzcy** — Why parked: PRD §Non-Goals; na domowy wieczór wystarcza tabela.
- **Login zamiast adresu e-mail** — Why parked: pomysł bez decyzji; PRD zakłada e-mail i hasło, a Supabase nie obsługuje logowania samą nazwą.

## Milestone History

(Pusto: to pierwszy kamień milowy.)

## Done

- **S-01: organizator może utworzyć turniej z nazwą i zobaczyć listę wyłącznie własnych turniejów; cudzy turniej daje odpowiedź „nie znaleziono”. Strona główna i panel są po polsku.** — Archived 2026-12-24 → `context/archive/2026-12-23-own-tournaments/`. Lesson: —.
- **S-08: organizator widzi panel w szaro-zielonym wyglądzie ze sportową czcionką z polskimi znakami, a kolejne ekrany korzystają z tych samych kolorów i wspólnych komponentów (przycisk, pole, karta).** — Archived 2026-12-24 → `context/archive/2026-12-24-gray-green-theme/`. Lesson: —.
- **S-02: organizator może przed startem dodawać, edytować i usuwać uczestników (maksymalnie 16), a duplikat imienia jest odrzucany z komunikatem.** — Archived 2026-12-24 → `context/archive/2026-12-24-tournament-participants/`. Lesson: —.
- **S-03: organizator może rozpocząć turniej z 3–16 uczestnikami i przeglądać wylosowany terminarz w kolejkach z informacją o pauzie; skład i terminarz są od tej chwili zablokowane.** — Archived 2026-12-26 → `context/archive/2026-12-24-start-tournament-schedule/`. Lesson: —.
- **S-07: nowy organizator może założyć konto e-mailem i hasłem i od razu trafić do aplikacji jako zalogowany, bez komunikatu o potwierdzaniu e-maila; ekrany logowania i rejestracji są po polsku.** — Archived 2026-12-26 → `context/archive/2026-12-24-instant-signup/`. Lesson: —.
- **S-06: organizator może usunąć własny turniej wraz ze składem, terminarzem i wynikami: przed startem po zwykłym potwierdzeniu, w trakcie po wpisaniu jego nazwy.** — Archived 2026-12-26 → `context/archive/2026-12-26-delete-tournament/`. Lesson: —.
- **S-04: organizator może zapisać wynik meczu i od razu zobaczyć przeliczoną tabelę oraz wyróżniony najbliższy nierozegrany mecz; wynik równy jest odrzucany z komunikatem.** — Archived 2026-12-27 → `context/archive/2026-12-26-first-result-live-standings/`. Lesson: —.
- **S-05: organizator może poprawić zapisany wynik lub wyczyścić go po potwierdzeniu, a tabela i najbliższy mecz od razu odpowiadają nowemu stanowi.** — Archived 2026-12-27 → `context/archive/2026-12-27-correct-and-clear-results/`. Lesson: —.
