<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Rejestracja z natychmiastowym zalogowaniem (S-07)

- **Plan**: context/changes/instant-signup/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2
- **Date**: 2026-12-24
- **Verdict**: APPROVED
- **Findings**: 0 critical, 1 warning, 6 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | PASS    |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Kontrole na commicie `0baf81b`: lint, `astro check`, build, historia migracji, smoke (63 kroki) i 19 sprawdzeń w Firefoksie przeszły.

## Findings

### F1 — Smoke nie sprawdza ponownego logowania po wylogowaniu

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: scripts/smoke.mjs:264
- **Detail**: Plan wymagał złego i poprawnego hasła po wylogowaniu. Obie próby idą z nowej sesji, przed wylogowaniem. Test nie wykryje błędu, przez który ta sama przeglądarka nie może się ponownie zalogować.
- **Fix**: Po kroku wylogowania dodać logowanie złym i poprawnym hasłem w tej samej sesji.
- **Decision**: FIXED

### F2 — Ślepa uliczka, gdyby włączono potwierdzanie e-maila

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/lib/services/auth.ts:42
- **Detail**: Kod `email_not_confirmed` nie ma własnego komunikatu. Przy włączonym „Confirm email” organizator widzi prośbę o zalogowanie, a potem zawsze „Coś poszło nie tak”. Dziś nieosiągalne: potwierdzanie jest wyłączone.
- **Fix**: Dodać komunikat „To konto czeka na potwierdzenie adresu e-mail.”
- **Decision**: FIXED

### F3 — Skrypt może nadpisać to, co organizator właśnie wpisuje

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/auth/AuthForm.tsx:82
- **Detail**: Na wolnym telefonie, po błędzie z serwera, można zacząć poprawiać e-mail, zanim wczyta się skrypt. Skrypt wstawia wtedy poprzedni adres i przenosi kursor.
- **Fix**: Wstawiać adres tylko do pustego pola i nie ruszać fokusu, gdy jest już w formularzu.
- **Decision**: FIXED

### F4 — Błąd ogólny niepowiązany z polem e-mail

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/auth/AuthForm.tsx:144
- **Detail**: Gdy e-maila nie da się przywrócić, fokus trafia na puste pole e-mail, ale komunikat jest powiązany tylko z polem hasła. Czytnik ekranu może go nie odczytać.
- **Fix**: Dodać `aria-describedby` z błędem ogólnym także na polu e-mail.
- **Decision**: FIXED

### F5 — Zapytanie bez formularza kończy się błędem 500

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/pages/api/auth/signin.ts:11, src/pages/api/auth/signup.ts:11
- **Detail**: `formData()` odrzuca np. JSON, a nikt tego nie obsługuje. Dotyczy tylko ręcznie przygotowanych zapytań. API uczestników już to obsługuje.
- **Fix**: Złapać błąd i wrócić do formularza z kodem `failed`.
- **Decision**: FIXED

### F6 — Za długie hasło sprawdza dopiero serwer

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/lib/auth-rules.ts:31
- **Detail**: Przy haśle powyżej 72 bajtów strona się przeładowuje i hasło znika, a pozostałe reguły działają od razu w formularzu.
- **Fix**: Dodać ten sam limit do `findCredentialsError` dla rejestracji.
- **Decision**: FIXED

### F7 — Dokumentacja nie nadąża za kodem

- **Severity**: ℹ️ OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: context/deployment/deploy-plan.md:72
- **Detail**: Plik nadal wymienia stronę „confirm your email” jako rzecz do poprawy. Dwie zmiany spoza planu (`password-weak`, odświeżanie każdej strony po „Wstecz”) nie są zapisane w folderze zmiany.
- **Fix**: Usunąć nieaktualny fragment i dopisać obie zmiany w `change.md`.
- **Decision**: FIXED

## Bez poprawki

- Po przerwaniu wysyłania klawiszem Esc przycisk zostaje wyłączony do odświeżenia strony. Tak samo działa formularz turnieju.
- E-mail zostaje w pamięci tej karty po udanym logowaniu, do następnego wejścia na ekran logowania. Tak ustalił plan; hasła nie zapisujemy.
- `src/pages/tournaments/[id].astro` ma własną kopię skryptu odświeżania. Jest nieszkodliwa, a plik należy teraz do drugiego toru.
