# Rejestracja z natychmiastowym zalogowaniem (S-07): plan wdrożenia

## Overview

Po założeniu konta organizator trafia od razu do swojego panelu, bez strony „sprawdź e-mail” i bez ponownego logowania (FR-001). Ekrany logowania i rejestracji są po polsku i mają szaro-zielony wygląd z `context/foundation/design.md`.

## Current State Analysis

- `signUp` już dziś tworzy sesję i zapisuje jej ciasteczka, ale `src/pages/api/auth/signup.ts:19` i tak przekierowuje na `/auth/confirm-email`. Potwierdzanie e-maila jest wyłączone lokalnie (`supabase/config.toml:209`) i, według `context/deployment/deploy-plan.md:17`, na produkcji.
- Obie trasy API biorą dane z formularza bez sprawdzenia, a angielski `error.message` z Supabase wkładają do adresu (`signin.ts:16`, `signup.ts:16`). Strony pokazują ten tekst wprost, więc spreparowany link może wyświetlić dowolny komunikat.
- Formularze (`SignInForm.tsx`, `SignUpForm.tsx`) są po angielsku i w starych kolorach. Rejestracja ma trzecie pole, „Confirm password”.
- `eslint.config.js` pomija `src/components/auth/**` i `src/pages/auth/**` w regule kolorów. To ostatnie wyjątki.
- `scripts/smoke.mjs` w dwóch krokach oczekuje `/auth/confirm-email`.

Odpowiedzi lokalnego Supabase, sprawdzone 2026-12-24:

| Przypadek                                      | Wynik                                                  |
| ---------------------------------------------- | ------------------------------------------------------ |
| nowe konto                                     | sesja od razu                                          |
| zajęty e-mail, także innymi wielkościami liter | `user_already_exists`                                  |
| hasło poniżej 6 znaków                         | `weak_password`                                        |
| hasło powyżej 72 znaków                        | `validation_failed`                                    |
| zły format e-maila                             | `validation_failed`                                    |
| puste pola                                     | `anonymous_provider_disabled`, więc sprawdzamy je sami |
| złe hasło albo nieznane konto                  | `invalid_credentials`, ten sam kod w obu przypadkach   |

## Desired End State

Nowy organizator podaje e-mail i hasło i widzi swój pusty panel. Późniejsze logowanie działa. Każdy komunikat jest po polsku. W `src/` nie ma strony `confirm-email`, klasy `bg-cosmic` ani wyjątków w `designConfig`. Smoke przechodzi lokalnie i w CI.

### Key Discoveries:

- Wzorzec kodów błędów: `getFormErrorMessage` w `src/lib/services/tournaments.ts:20` zwraca `null` dla nieznanego kodu.
- Wzorzec odzyskiwania pola i czyszczenia adresu po błędzie: skrypt w `src/components/tournaments/CreateTournamentForm.astro`.
- Liczby potrzebne w przeglądarce trzymamy poza modułem z Zod (`src/lib/participant-rules.ts:1`).
- Lekcja „Sprawdzaj stronę po powrocie przyciskiem «Wstecz»” dotyczy też tych ekranów.

## What We're NOT Doing

- Bez resetu hasła i potwierdzania e-maila (PRD, Non-Goals).
- Bez zmian w bazie i ustawieniach Supabase. Minimum hasła zostaje 6 znaków.
- Bez automatycznego logowania, gdy ktoś rejestruje się na istniejące konto.
- Bez ukrywania, że adres ma już konto: rejestracja mówi to wprost.
- Bez powrotu na pierwotnie otwieraną stronę po zalogowaniu; celem jest zawsze panel.
- Bez logowania przez Google i podobne usługi.

## Implementation Approach

Formularze nadal wysyłają zwykły `POST`, a trasy API odpowiadają przekierowaniem z krótkim kodem błędu. Najpierw zmieniamy przepływ razem z testem smoke, potem wygląd. Obie fazy trafiają do jednego PR-a, więc stan pośredni nie wchodzi na produkcję.

Po usunięciu pola „Powtórz hasło” oba formularze są takie same, więc zastępuje je jeden komponent.

## Critical Implementation Details

- **Sesja może nie powstać:** gdyby ktoś włączył potwierdzanie e-maila w Supabase, `signUp` zwróci konto bez sesji i bez błędu. Wtedy kierujemy na logowanie z kodem `signed-up-not-in`, a nie do panelu, który odesłałby organizatora bez wyjaśnienia.
- **„Wstecz” po zalogowaniu:** samo przekierowanie w middleware nie wystarczy, bo przeglądarka może pokazać formularz z pamięci. Strony `/auth/*` potrzebują nagłówka `private, no-store` i ponownego wczytania przy `pageshow` z `event.persisted`, tak jak panel.
- **Limit 72 dotyczy najpewniej bajtów:** polska litera zajmuje dwa, więc długość górną licz przez `TextEncoder`, a nie `length`.

## Phase 1: Przepływ i test

### Overview

Rejestracja kończy się w panelu, a serwer sam sprawdza dane i zwraca kody błędów. Wygląd zostaje stary.

### Changes Required:

#### 1. Zasady i komunikaty

**File**: `src/lib/auth-rules.ts` (nowy, bez Zod, używany też w przeglądarce) i `src/lib/services/auth.ts` (nowy, tylko serwer)

**Intent**: Jedno miejsce na limity hasła, kody błędów i polskie teksty, wspólne dla formularza i serwera. Serwis sprawdza formularz przez Zod i tłumaczy kody Supabase na nasze.

**Contract**: `auth-rules.ts` eksportuje `PASSWORD_MIN_LENGTH = 6`, `PASSWORD_MAX_BYTES = 72`, typ `AuthError` i `getAuthErrorMessage(code: string | null)`, które dla nieznanego kodu zwraca `null`. Serwis eksportuje sprawdzanie danych osobno dla logowania i rejestracji oraz `toAuthError(error)`. E-mail jest przycinany, hasło nie. Logowanie sprawdza tylko, czy hasło nie jest puste, żeby limity rejestracji nigdy nie zablokowały istniejącego konta.

| Kod                   | Komunikat                                                 |
| --------------------- | --------------------------------------------------------- |
| `email-empty`         | Podaj adres e-mail.                                       |
| `email-invalid`       | Podaj poprawny adres e-mail, np. jan@example.com.         |
| `password-empty`      | Podaj hasło.                                              |
| `password-too-short`  | Hasło musi mieć co najmniej 6 znaków.                     |
| `password-too-long`   | Hasło jest za długie. Wybierz krótsze.                    |
| `account-exists`      | Konto z tym adresem już istnieje.                         |
| `invalid-credentials` | Nieprawidłowy e-mail lub hasło.                           |
| `too-many-attempts`   | Zbyt wiele prób. Odczekaj kilka minut i spróbuj ponownie. |
| `signed-up-not-in`    | Konto zostało założone. Zaloguj się, aby kontynuować.     |
| `not-configured`      | Logowanie jest teraz niedostępne.                         |
| `failed`              | Coś poszło nie tak. Spróbuj ponownie.                     |

#### 2. Trasy API

**File**: `src/pages/api/auth/signup.ts`, `src/pages/api/auth/signin.ts`

**Intent**: Udana rejestracja prowadzi do `/dashboard`. Błędy wracają jako kody, a nieznane błędy Supabase trafiają do logów bez e-maila i hasła.

**Contract**: `POST` → 302 na `/dashboard` albo `/auth/<signin|signup>?error=<kod>`; konto bez sesji → `/auth/signin?error=signed-up-not-in`. Obie trasy mają `export const prerender = false`.

#### 3. Zalogowany organizator na ekranach logowania

**File**: `src/middleware.ts`

**Intent**: Kto ma sesję, przechodzi z `/auth/signin` i `/auth/signup` do panelu.

**Contract**: `GET` na te dwie strony z zalogowanym użytkownikiem → 302 `/dashboard`; bez użytkownika strona dostaje `Cache-Control: private, no-store`. Trasy `/api/auth/*` bez zmian.

#### 4. Strony

**File**: `src/pages/auth/signin.astro`, `src/pages/auth/signup.astro`, `src/pages/auth/confirm-email.astro`

**Intent**: Strony pokazują tekst z `getAuthErrorMessage`, nigdy tekst z adresu. `confirm-email.astro` usuwamy, bo nic już do niej nie prowadzi.

**Contract**: `/auth/confirm-email` zwraca 404. Ponowne wczytanie przy `pageshow` z `event.persisted` jest na obu stronach.

#### 5. Smoke i dokumentacja

**File**: `scripts/smoke.mjs`, `README.md`, `context/deployment/deploy-plan.md`

**Intent**: Smoke pilnuje FR-001 i komunikatów. README traci wiersz o `confirm-email`, a wskazówka o włączonym „Confirm email” mówi, że smoke zatrzyma się teraz już na rejestracji.

**Contract**: Kroki smoke:

- rejestracja → `/dashboard`, a panel otwiera się bez logowania (oba konta),
- zalogowany na `/auth/signin` i `/auth/signup` → `/dashboard`,
- zajęty e-mail → `account-exists`; za krótkie hasło → `password-too-short`; zły e-mail → `email-invalid`,
- po wylogowaniu złe hasło → `invalid-credentials`, poprawne → `/dashboard`,
- `/auth/signin?error=<dowolny tekst>` nie pokazuje tego tekstu,
- `/auth/confirm-email` → 404.

Smoke zakłada nadal tylko dwa konta, a pozostałe próby są odrzucane, bo na produkcji każde konto trzeba potem usunąć.

### Success Criteria:

#### Automated Verification:

- Lint, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build`
- Smoke z nowymi krokami przechodzi na podglądzie produkcyjnym: `npm run smoke`
- W `src/`, `scripts/` i `README.md` nie ma odwołań do `confirm-email` poza krokiem smoke

#### Manual Verification:

- Założenie konta w przeglądarce prowadzi prosto do pustego panelu
- „Wstecz” po rejestracji nie pokazuje ponownie formularza

**Implementation Note**: Po przejściu kontroli automatycznych poczekaj na ręczne potwierdzenie przed fazą 2.

---

## Phase 2: Ekrany

### Overview

Oba ekrany dostają polskie teksty i wspólne komponenty, a stare style znikają z repozytorium.

### Changes Required:

#### 1. Wspólny formularz

**File**: `src/components/auth/AuthForm.tsx` (nowy); usunięcie `SignInForm.tsx`, `SignUpForm.tsx`, `FormField.tsx`, `PasswordToggle.tsx`, `ServerError.tsx`, `SubmitButton.tsx`

**Intent**: Jeden formularz z e-mailem i hasłem dla obu ekranów, zbudowany z `Input` i `buttonVariants`/`Button`. Sprawdza pola przed wysłaniem, używając tekstów z `auth-rules.ts`.

**Contract**: Propsy `mode: "signin" | "signup"` i `errorCode: AuthError | null`; do tego opcjonalny stan oczekiwania dla `/dev/ui`.

- **Hasło:** przycisk „Pokaż hasło” / „Ukryj hasło” ma 44 px i dostępną nazwę. Przy rejestracji pod polem stoi „Co najmniej 6 znaków”.
- **Autouzupełnianie:** `autocomplete` to `email` oraz `current-password` albo `new-password`, żeby działały menedżery haseł.
- **Wysyłanie:** przycisk jest wyłączony i pokazuje „Loguję…” albo „Zakładam konto…”, bez zmiany szerokości. Czytnik ekranu dostaje ten sam komunikat. Po „Wstecz” przycisk znów działa.
- **Błędy:** błąd konkretnego pola jest pod nim, z ikoną, `aria-invalid` i `aria-describedby`. Pozostałe są nad przyciskiem z `role="alert"`. Przy `account-exists` obok tekstu jest link „Zaloguj się”.
- **`signed-up-not-in`** to informacja, a nie błąd: bez czerwieni.

#### 2. E-mail po błędzie

**File**: `src/components/auth/AuthForm.tsx`

**Intent**: Po odrzuceniu przez serwer e-mail wraca do pola, a hasło jest puste i ma fokus. Gdy błąd dotyczy e-maila, fokus dostaje e-mail.

**Contract**: E-mail jest w `sessionStorage` tylko od wysłania do następnego wczytania ekranu logowania lub rejestracji i jest usuwany zaraz po odczytaniu albo gdy błędu nie ma. Hasła nie zapisujemy nigdy. Po odczytaniu błędu `history.replaceState` usuwa kod z adresu. Zablokowana pamięć przeglądarki nie psuje formularza. Link „Zaloguj się” przy zajętym adresie przenosi wpisany e-mail na ekran logowania tą samą drogą.

#### 3. Strony logowania i rejestracji

**File**: `src/pages/auth/signin.astro`, `src/pages/auth/signup.astro`

**Intent**: Grafitowe tło, `Card`, nagłówek i link do drugiego ekranu, po polsku. Nad kartą nazwa „Domowy Turniej” prowadzi na stronę główną.

**Contract**: Tytuły „Zaloguj się” i „Załóż konto”. Przy 320 px nic nie wychodzi poza ekran.

#### 4. Podgląd, reguła i porządki

**File**: `src/dev/ui.astro`, `eslint.config.js`, `src/styles/global.css`, `context/foundation/design.md`

**Intent**: Podgląd pokazuje formularz w każdym stanie. Znikają ostatnie wyjątki w ESLint i klasa `bg-cosmic`, a `design.md` mówi, że konwencję stosują wszystkie ekrany.

**Contract**: `designConfig` bez `ignores`. Na `/dev/ui` formularz jest w stanach: zwykły, błąd pola, błąd ogólny, zajęty e-mail, wysyłanie. Puste i ładujące się dane nie dotyczą formularza. Identyfikatory pól są unikalne, a formularze na podglądzie nie przejmują fokusu.

#### 5. Zrzuty

**File**: `context/changes/instant-signup/screenshots/`

**Intent**: Dowód wyglądu do przeglądu.

**Contract**: Logowanie i rejestracja przy 1280 i 375 px oraz stan zajętego e-maila przy 375 px.

### Success Criteria:

#### Automated Verification:

- Lint bez wyjątków dla ekranów logowania, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build`
- Smoke przechodzi na podglądzie produkcyjnym: `npm run smoke`
- W `src/` nie ma `bg-cosmic`, a w `designConfig` nie ma `ignores`
- Zrzuty obu ekranów są w `context/changes/instant-signup/screenshots/`

#### Manual Verification:

- Oba ekrany są czytelne i wygodne na laptopie i telefonie, bez poziomego przewijania
- Po złym haśle e-mail zostaje, a po zajętym adresie link prowadzi do logowania
- Klawiszem Tab da się przejść cały formularz, a fokus jest widoczny
- „Wstecz” po zalogowaniu nie pokazuje formularza ani starego błędu

**Implementation Note**: Po przejściu kontroli automatycznych poczekaj na ręczne potwierdzenie, a potem uruchom `/10x-impl-review instant-signup`.

---

## Testing Strategy

### Unit Tests:

- Repozytorium nie ma narzędzia do testów jednostkowych i ten plan go nie dodaje.

### Integration Tests:

- `scripts/smoke.mjs` sprawdza cały przepływ na działającej aplikacji, lokalnie i w CI.
- Zachowanie w przeglądarce (fokus, „Wstecz”, zachowany e-mail) sprawdza doraźny skrypt w Firefoksie, poza repozytorium.

### Manual Testing Steps:

1. Załóż konto na http://localhost:4322/auth/signup i sprawdź, że widać pusty panel.
2. Kliknij „Wstecz”: formularz nie wraca.
3. Wyloguj się i zaloguj złym hasłem: komunikat jest po polsku, a e-mail zostaje.
4. Spróbuj założyć drugie konto na ten sam e-mail i przejdź linkiem do logowania.

## Migration Notes

- Migracji bazy nie ma, a istniejące konta i sesje działają bez zmian. Wycofanie to revert PR-a.
- Po wdrożeniu smoke na produkcji potwierdzi, że „Confirm email” jest tam wyłączone. Zostawia dwa konta i jeden turniej, o czym trzeba powiedzieć użytkownikowi.
- Drugi tor może w tym czasie zmieniać `scripts/smoke.mjs`, `src/dev/ui.astro` i `roadmap.md`. Przed PR-em zrób `git merge origin/master`.

## References

- Issue: #11
- Wymaganie: `context/foundation/prd.md`, FR-001
- Wygląd: `context/foundation/design.md`
- Podobne rozwiązanie: `src/components/tournaments/CreateTournamentForm.astro`, `src/pages/api/tournaments/index.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Przepływ i test

#### Automated

- [x] 1.1 Lint, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build` — 26e1c24
- [x] 1.2 Smoke z nowymi krokami przechodzi na podglądzie produkcyjnym: `npm run smoke` — 26e1c24
- [x] 1.3 W `src/`, `scripts/` i `README.md` nie ma odwołań do `confirm-email` poza krokiem smoke — 26e1c24

#### Manual

- [x] 1.4 Założenie konta w przeglądarce prowadzi prosto do pustego panelu — 26e1c24
- [x] 1.5 „Wstecz” po rejestracji nie pokazuje ponownie formularza — 26e1c24

### Phase 2: Ekrany

#### Automated

- [x] 2.1 Lint bez wyjątków dla ekranów logowania, typy i build przechodzą: `npm run lint`, `npx astro check`, `npm run build` — 58aa849
- [x] 2.2 Smoke przechodzi na podglądzie produkcyjnym: `npm run smoke` — 58aa849
- [x] 2.3 W `src/` nie ma `bg-cosmic`, a w `designConfig` nie ma `ignores` — 58aa849
- [x] 2.4 Zrzuty obu ekranów są w `context/changes/instant-signup/screenshots/` — 58aa849

#### Manual

- [x] 2.5 Oba ekrany są czytelne i wygodne na laptopie i telefonie, bez poziomego przewijania — 58aa849
- [x] 2.6 Po złym haśle e-mail zostaje, a po zajętym adresie link prowadzi do logowania — 58aa849
- [x] 2.7 Klawiszem Tab da się przejść cały formularz, a fokus jest widoczny — 58aa849
- [x] 2.8 „Wstecz” po zalogowaniu nie pokazuje formularza ani starego błędu — 58aa849
