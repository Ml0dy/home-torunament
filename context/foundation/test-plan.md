# Test Plan

> Phased test rollout for this project. Strategy is frozen at the top
> (§1–§5); cookbook patterns at the bottom (§6) fill in as phases ship.
> Read before writing any new test.
>
> Refresh: re-run `/10x-test-plan --refresh` when stale (see §8).
>
> Last updated: 2026-12-26

## 1. Strategy

Testy w tym projekcie trzymają się trzech zasad:

1. **Koszt × sygnał.** Wygrywa najtańszy test, który daje prawdziwy sygnał dla ryzyka. Test w przeglądarce powstaje tylko tam, gdzie tańszy test nie zobaczy awarii.
2. **Obawy użytkownika są dowodem.** Ryzyko wskazane w rozmowie waży tyle samo co zapis w PRD lub częste zmiany w kodzie.
3. **Ryzyka to scenariusze, a nie miejsca w kodzie.** Plan mówi, co może zawieść i dlaczego tak sądzimy, na podstawie dokumentów, rozmowy i sygnałów z repozytorium. Nie twierdzi, który wiersz kodu odpowiada za awarię. To ustala badanie na początku każdego etapu, a gdy plan i badanie się różnią, rację ma badanie.

Oczekiwane wyniki bierzemy z zasad PRD i przykładów policzonych ręcznie, nigdy z tego, co zwraca kod.

Zakres użyty do oceny częstości zmian: `src/`, `scripts/`, `supabase/migrations/`.

## 2. Risk Map

| #   | Risk (failure scenario)                                                                                     | Impact | Likelihood | Source (evidence — not anchor)                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------- | ------ | ---------- | ------------------------------------------------------------------------------------------------------------------------ |
| 1   | Tabela pokazuje złą kolejność w trakcie wieczoru, np. przy równej liczbie punktów                           | High   | High       | interview Q1; roadmap S-04 „Risk”; PRD „Business Logic”                                                                  |
| 2   | Po korekcie lub wyczyszczeniu wyniku w tabeli zostaje ślad starego wyniku                                   | High   | High       | interview Q2; PRD US-01 i „Guardrails”; roadmap S-05 „Risk”                                                              |
| 3   | Na telefonie lub przy wolnej sieci ekran gubi wpisany tekst albo zapisuje co innego, niż widać              | High   | High       | interview Q3 i Q4; przeglądy S-02 i S-03 w `context/archive/`; hot-spot dir `src/components/tournaments/` (12 zmian/30d) |
| 4   | Dwa urządzenia naraz: potwierdzony zapis po cichu znika albo ekran pokazuje stan, którego już nie ma        | High   | Medium     | interview Q4; PRD „Non-Functional Requirements” (trwałość potwierdzonego zapisu)                                         |
| 5   | Produkcyjna baza ma inny stan, niż zakłada wdrożony kod                                                     | High   | Medium     | interview Q2; przeglądy S-01 w `context/archive/`                                                                        |
| 6   | Obce konto lub niezalogowana osoba czyta albo zmienia cudzy turniej, skład, terminarz lub wynik (nadużycie) | High   | Medium     | PRD FR-002 i „Access Control”; ryzyko wraca z każdą nową tabelą                                                          |
| 7   | Usunięcie turnieju lub konta zostawia resztki albo kasuje dane, których nie powinno                         | High   | Medium     | PRD FR-006; roadmap S-06 „Risk”; przegląd S-03 w `context/archive/`                                                      |

### Risk Response Guidance

| Risk | What would prove protection                                                                                                                              | Must challenge                                                    | Context `/10x-research` must ground                                                             | Likely cheapest layer                                  | Anti-pattern to avoid                                            |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------- |
| #1   | Dla przykładów policzonych ręcznie kolejność jest zgodna z każdym z sześciu kryteriów PRD, także przy 3+ graczach z równą liczbą punktów i cyklu A>B>C>A | „Sortowanie po punktach i bilansie wystarczy”                     | Kolejność kryteriów, pomijanie mini-tabeli bez rozegranych meczów, sortowanie polskich imion    | unit                                                   | Oczekiwana kolejność skopiowana z wyniku funkcji                 |
| #2   | Po dowolnym ciągu zapisów, korekt i czyszczeń tabela jest taka sama, jak policzona od zera z końcowych wyników                                           | „Skoro zapis działa, korekta też działa”                          | Gdzie powstaje tabela, co jest zapisane na stałe, co widzi strona po odświeżeniu i po „Wstecz”  | unit + integration                                     | Sprawdzanie tylko pierwszego zapisu                              |
| #3   | Organizator na szerokości telefonu, przy opóźnionej i zerwanej sieci, kończy cały przepływ, a ekran nigdy nie pomija wpisanego tekstu bez komunikatu     | „Działa na szybkim łączu, więc działa”                            | Ekrany z danymi wpisywanymi przez organizatora, stany oczekiwania, ponowienia i powrót „Wstecz” | e2e (kilka ścieżek)                                    | Dziesiątki testów klikania; stałe pauzy zamiast czekania na stan |
| #4   | Przy równoczesnych zapisach wynik jest jednym z wysłanych, drugi ekran pokazuje stan z bazy, a tabela zgadza się z wynikami                              | „Jednocześnie nikt nie zapisze”                                   | Zasada rozstrzygania dwóch zapisów tego samego meczu, blokady w bazie                           | integration (baza), jedna ścieżka e2e z dwoma ekranami | Dwa zapisy jeden po drugim udające równoczesne                   |
| #5   | Rozbieżność między migracjami w repozytorium a bazą zatrzymuje wdrożenie lub jest od razu widoczna                                                       | „Zielone CI na czystej bazie znaczy, że produkcja jest taka sama” | Kolejność migracji i wdrożenia, istniejące kontrole historii, co smoke test mówi o produkcji    | gate przy wdrożeniu + smoke                            | Kontrola, która sama zmienia produkcyjną bazę                    |
| #6   | Dla każdej tabeli i trasy drugie konto dostaje odpowiedź identyczną z „nie istnieje” i niczego nie zmienia                                               | „Użytkownik jest zalogowany, więc może”                           | Prawa i polityki nowej tabeli, funkcje w bazie działające z pełnymi prawami                     | integration (baza), smoke                              | Sprawdzanie tylko widoku właściciela                             |
| #7   | Po usunięciu nie ma turnieju, składu, meczów ani wyników, a inne turnieje tego i drugiego konta są nietknięte                                            | „Kaskada na pewno zadziała, także po starcie”                     | Zależności między tabelami, blokada składu po starcie, równoczesny start i usunięcie            | integration (baza)                                     | Sprawdzanie tylko, że turniej zniknął z listy                    |

## 3. Phased Rollout

Etapy 1, 3 i 4 powstają w ramach wycinków roadmapy, w ich własnych folderach zmian. Osobną zmianą jest tylko etap 2.

| #   | Phase name                        | Goal (one line)                                                                                     | Risks covered | Test types          | Status   | Change folder                        |
| --- | --------------------------------- | --------------------------------------------------------------------------------------------------- | ------------- | ------------------- | -------- | ------------------------------------ |
| 1   | Poprawna tabela (z S-04)          | Udowodnić, że kolejność w tabeli wynika z zasad PRD, a obce konto nie widzi ani nie zmienia wyników | #1, #6        | unit + integration  | complete | first-result-live-standings          |
| 2   | Aplikacja w przeglądarce          | Udowodnić, że cały wieczór da się poprowadzić na ekranie telefonu, także przy wolnej sieci          | #3, #4        | e2e                 | complete | bez osobnego folderu, przez /10x-e2e |
| 3   | Korekty i dwa urządzenia (z S-05) | Udowodnić, że po dowolnych poprawkach tabela jest taka, jakby liczono ją od zera                    | #2, #4, #6    | unit + integration  | complete | correct-and-clear-results            |
| 4   | Baza i usuwanie (z S-06)          | Udowodnić, że baza pasuje do kodu, a usuwanie kasuje dokładnie to, co trzeba                        | #5, #6, #7    | integration + gates | complete | delete-tournament                    |

Słownictwo statusów: `not started` → `change opened` → `researched` → `planned` → `implementing` → `complete`.

## 4. Stack

Stan obecny: mało testów, ale w ważnych miejscach (terminarz, izolacja kont, ścieżki HTTP). Wszystkie działają w CI.

| Layer              | Tool                    | Version | Notes                                                                                                    |
| ------------------ | ----------------------- | ------- | -------------------------------------------------------------------------------------------------------- |
| unit               | wbudowany `node --test` | Node 26 | Czysta logika z `src/lib/services/`; bez dodatkowych zależności                                          |
| integration (baza) | `scripts/rls.mjs`       | —       | Izolacja kont i reguły wprost na lokalnej bazie; rozszerzany z każdą nową tabelą                         |
| smoke (HTTP)       | `scripts/smoke.mjs`     | —       | Zbudowana aplikacja, dwa konta; także na produkcji po wdrożeniu                                          |
| e2e                | `@playwright/test`      | 1.66    | Zbudowana aplikacja na ekranie Pixela 7, lokalna baza; konfiguracja w `context/foundation/test-stack.md` |
| API mocking        | none                    | —       | Niepotrzebne: jedyną zewnętrzną usługą jest Supabase, a testy używają jej lokalnej wersji                |

**Stack grounding tools (current session):**

- Docs: Context7 not available in current session — sprawdzone rejestr npm i dokumentacja CI Playwrighta; strona Astro o testach nie dała potwierdzenia, więc sprawdza ją badanie etapu 2; checked: 2026-12-26
- Search: wyszukiwarka dostępna — not used, wystarczyły źródła pierwotne; checked: 2026-12-26
- Runtime/browser: Playwright MCP not available in current session; checked: 2026-12-26
- Provider/platform: GitHub przez `gh` — stan CI i ochrona `master`; Supabase CLI — lokalna baza; checked: 2026-12-26

## 5. Quality Gates

| Gate                                      | Where                | Required?                 | Catches                                      |
| ----------------------------------------- | -------------------- | ------------------------- | -------------------------------------------- |
| lint + typecheck                          | local + CI           | required                  | błędy składni i typów, kolory spoza systemu  |
| test logiki (`test:unit`)                 | local + CI           | required                  | błędny terminarz                             |
| test logiki tabeli                        | local + CI           | required after §3 Phase 1 | błędna kolejność w tabeli                    |
| test bazy (`test:rls`)                    | local + CI           | required                  | dostęp obcego konta, złamane reguły bazy     |
| smoke na zbudowanej aplikacji             | local + CI           | required                  | zepsute ścieżki przez serwer                 |
| e2e na kluczowych ścieżkach               | CI on PR             | required after §3 Phase 2 | utrata tekstu, zepsuty przepływ na telefonie |
| kontrola historii migracji                | CI                   | required                  | zmieniona lub źle uporządkowana migracja     |
| zgodność produkcyjnej bazy z repozytorium | przy wdrożeniu       | required                  | baza rozjechana z kodem                      |
| smoke na produkcji                        | ręcznie po wdrożeniu | recommended               | awarie zależne od środowiska                 |

## 6. Cookbook Patterns

### 6.1 Test czystej logiki

- **Location**: `scripts/<temat>.test.mjs`; logika w `src/lib/services/`.
- **Reference test**: `scripts/schedule.test.mjs`.
- **Run locally**: `npm run test:unit`.
- **Wzorzec dla kolejności w tabeli**: `scripts/standings.test.mjs`. Każde kryterium z PRD ma własny przykład, w którym to ono rozstrzyga, a następne dałoby inną kolejność. Oczekiwaną kolejność policz ręcznie i zapisz obliczenia w komentarzu. Uczestników podaj w innej kolejności niż oczekiwana.
- **Sprawdzenie testu**: usuń na chwilę każde kryterium z kodu; test ma być czerwony.

### 6.2 Test reguł i izolacji w bazie

- **Location**: nowa sekcja w `scripts/rls.mjs`; obowiązkowa dla każdej nowej tabeli.
- **Pattern**: właściciel może, drugie konto i niezalogowany nie mogą, a odpowiedź dla cudzego i nieistniejącego jest taka sama.
- **Wzorzec dla wyniku**: sekcja „Results” w `scripts/rls.mjs`. Prawo zapisu obejmuje tylko kolumny wyniku, więc sprawdź też, że właściciel nie zmieni reszty wiersza, także razem z wynikiem. Każde ograniczenie ma odrzuconą wartość, a wartości graniczne są przyjęte. Z kilku równoczesnych zapisów udaje się dokładnie jeden.
- **Resztki po usunięciu**: licz wiersze kluczem serwisowym (`SUPABASE_SERVICE_ROLE_KEY` lokalnej bazy). RLS ukrywa wiersze bez turnieju, więc zwykłe konto zobaczy zero także wtedy, gdy coś zostało. Sprawdź też, że inne turnieje mają te same wiersze co wcześniej.
- **Równoczesne operacje**: wyślij je naprawdę naraz, w wielu powtórzeniach, i dopuść tylko wyniki zgodne z zasadami; `40P01` (zakleszczenie) to zawsze błąd. Potem usuń na chwilę blokadę z lokalnej funkcji i sprawdź, że test robi się czerwony.
- **Run locally**: `npm run test:rls` (zmienne środowiskowe w README).

### 6.3 Test nowej trasy lub strony

- **Location**: nowe kroki w `scripts/smoke.mjs`.
- **Run locally**: `npm run smoke` przy uruchomionej aplikacji.

### 6.4 Test w przeglądarce

- **Location**: `tests/e2e/<temat>.spec.ts`; wspólne kroki w `fixtures.ts` i `results-screen.ts`.
- **Run locally**: `npx playwright test`, jeden plik: `npx playwright test tests/e2e/<temat>.spec.ts`.
- **Dane**: `organizer.createTournament()` zakłada turniej przez API i usuwa go po teście, także czerwonym. Turniej założony na ekranie zgłoś przez `organizer.track()`.
- **Dwa urządzenia** (`two-devices.spec.ts`): dwie karty; żadna nie wie, co zrobiła druga.
- **Słaba sieć** (`weak-connection.spec.ts`): `context.setOffline()`, wstrzymane żądanie (`stall`) albo odpowiedź, która nie dociera (`loseNextAnswer`). Bez stałych pauz.
- **Podwójne stuknięcie** (`taps-and-typing.spec.ts`): `page.clock.install()` przed otwarciem strony, potem `freezeTime()` i stuknięcie wprost w przycisk potwierdzenia. `dblclick()` nie wystarcza: drugi klik trafia w puste miejsce i test jest zielony także bez ochrony.
- **Sprawdzenie testu**: zepsuj na chwilę chronione zachowanie przy wolnym porcie z `E2E_PORT`, żeby aplikacja zbudowała się od nowa. Test ma być czerwony na właściwej asercji.

### 6.5 Test korekty i równoczesnego zapisu

- **Tabela po zmianach**: `scripts/smoke.mjs` porównuje cały tekst tabeli: po wyczyszczeniu ma być taka jak przed pierwszym wynikiem, a po ciągu zmian taka jak po samym końcowym wyniku.
- **Odmowa i ponowienie**: `scripts/results.test.mjs` używa klienta z jednym meczem w pamięci, który stosuje warunki `UPDATE` tak jak baza. Zmiana wykonana przez inne urządzenie w trakcie to `afterUpdate`.
- **Otwarte formularze**: `scripts/result-drafts.test.mjs`, po jednym przykładzie na każdy wiersz reguły „zostaje, znika, znika z komunikatem”.
- **Równoczesne poprawki**: sekcja „Results” w `scripts/rls.mjs`; wygrywa dokładnie jedna i to ona zostaje w bazie.
- **Sprawdzenie testu**: usuń na chwilę warunek na oczekiwany wynik w `src/lib/services/results.ts`; testy odmów mają być czerwone.

### 6.6 Notatki z etapów

- **Etap 1 (S-04):** tabela nie jest zapisywana w bazie, serwer i przeglądarka liczą ją tą samą funkcją z listy meczów. Dlatego kolejność sprawdza test logiki, a smoke tylko to, że strona pokazuje wynik i zwycięzcę na pierwszym miejscu.
- **Etap 2:** test z dwiema kartami nie zastępuje testu równoczesnego zapisu, bo zapisy idą po kolei; równoczesność sprawdza `scripts/rls.mjs`. Rejestracji nowego konta przeglądarka nie sprawdza, bo aplikacja nie umie usunąć konta; robi to `scripts/smoke.mjs`.
- **Etap 3 (S-05):** samo osłabienie polityki `UPDATE` w lokalnej bazie nie robi testów czerwonych, bo wiersze ukrywa jeszcze polityka `SELECT`. Czułość testów drugiego konta sprawdzaj, osłabiając obie naraz. Scenariusz z dwoma ekranami w przeglądarce przeszedł do etapu 2.
- **Etap 4 (S-06):** samo prawo `DELETE` z kaskadą zakleszczało się z dodawaniem uczestnika, bo obie operacje brały te same blokady w odwrotnej kolejności. Dlatego usuwa tylko funkcja `delete_tournament`: najpierw wiersz turnieju, potem uczestnicy, potem blokada turnieju, jak w `start_tournament`. Nowa operacja, która zmienia kilka wierszy turnieju, musi zachować tę kolejność i mieć test równoczesnych operacji.
- **Etap 4, zgodność bazy:** job `smoke` zapisuje schemat z migracji, a job `deploy` porównuje z nim produkcję (`scripts/check-schema.mjs`). Wyjątki dopisuj tylko razem z testem.

## 7. What We Deliberately Don't Test

- **`/dev/ui`** — podgląd komponentów widoczny tylko dla programisty. Re-evaluate if podgląd trafi do użytkowników. (Source: Phase 2 interview Q5.)

## 8. Freshness Ledger

- Strategy (§1–§5) last reviewed: 2026-12-26
- Stack versions last verified: 2026-12-26
- AI-native tool references last verified: 2026-12-26 (żadnych nie używamy: nie dają sygnału, którego nie ma z tańszych testów)

Refresh (`/10x-test-plan --refresh`) when:

- a new top-3 risk surfaces from the roadmap or archive,
- a recommended tool's `checked:` date is older than three months,
- the project's tech stack changes (new framework, new test runner),
- §7 negative-space no longer matches what the team believes.
