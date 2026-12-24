<!-- IMPL-REVIEW-REPORT -->

# Implementation Review: Szaro-zielony wygląd panelu

- **Plan**: context/changes/gray-green-theme/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4
- **Date**: 2026-12-24
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 3 warnings, 3 observations

## Verdicts

| Dimension           | Verdict |
| ------------------- | ------- |
| Plan Adherence      | WARNING |
| Scope Discipline    | PASS    |
| Safety & Quality    | WARNING |
| Architecture        | PASS    |
| Pattern Consistency | PASS    |
| Success Criteria    | PASS    |

Kontrole automatyczne powtórzone na `e0674b1`: lint, `astro check`, build, RLS, smoke, kontrast, historia migracji i 16 sprawdzeń w Firefoksie. `/dev/ui` zwraca 200 lokalnie i 404 w podglądzie produkcji.

## Findings

### F1 — Fałszywy błąd i wpisana nazwa po „Wstecz”

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/CreateTournamentForm.astro:87
- **Detail**: Nieudany zapis, udana ponowna próba i „Wstecz” wracają na `/dashboard?error=save-failed`. Panel znów pokazuje błąd i wpisuje nazwę turnieju, który już powstał, więc jeden Enter tworzy duplikat. Potwierdzone w Firefoksie. Komunikat wracał już wcześniej, wpisana nazwa jest nowa. Łamie zasadę „Wstecz” z `lessons.md`; plan nie przewidział tej ścieżki.
- **Fix**: Po przywróceniu nazwy usunąć `?error` z adresu przez `history.replaceState`. Skutek uboczny: ręczne odświeżenie też usuwa komunikat.
- **Decision**: FIXED

### F2 — Górny pasek bez logowania nie mieści się na wąskim telefonie

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/Topbar.astro:5
- **Detail**: `buttonVariants({ class: "px-3" })` nie nadpisuje `px-4`, bo `cva` tylko skleja klasy. Zmierzone w Firefoksie: przyciski wychodzą za pasek o 2 px przy 375 px i 17 px przy 360 px, a przy 320 px „Załóż konto” jest ucięte. Te same linki są niżej na stronie głównej.
- **Fix**: `cn(buttonVariants({ variant: "ghost" }), "px-3")` oraz zawijanie paska (`flex-wrap`), bo sama poprawka odstępu nie wystarcza przy 320 px.
- **Decision**: FIXED

### F3 — Reguła ESLint przepuszcza część kolorów

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: eslint.config.js:75
- **Detail**: Sprawdzone próbą. Reguła nie zgłasza `border-b-red-500`, `border-l-white`, `!bg-red-500`, `ring-offset-black`, `bg-[red]` ani nowych palet Tailwinda (`mauve`, `olive`, `mist`, `taupe`), a niesłusznie zgłasza `href="#add"`. `border-t-white` jest już w `SubmitButton.tsx`, który zmieni S-07.
- **Fix**: Rozszerzyć wzorzec o strony i odstępy, `!`, nazwane kolory w nawiasach, funkcje `lab` i `hwb` oraz brakujące palety; pominąć atrybut `href`.
- **Decision**: FIXED

### F4 — Czytnik ekranu nie dowiaduje się o trwającym zapisie

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/CreateTournamentForm.astro:59
- **Detail**: „Tworzę…” pojawia się tylko w przycisku, który w tej samej chwili się wyłącza, a formularz nie ma elementu `role="status"`. Zachowania samego czytnika nie testowano. Skutek jest mały, bo zaraz otwiera się kolejna strona.
- **Fix**: Dodać ukryty wizualnie `role="status"`, który skrypt wypełnia przy wysłaniu i czyści po powrocie.
- **Decision**: FIXED

### F5 — Rozmiar `sm` przycisku łamie zasadę 44 px

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Pattern Consistency
- **Location**: src/components/ui/button.tsx:21
- **Detail**: `design.md` mówi o 44 px na każdym ekranie, a `sm` ma 32 px. Nikt go nie używa, ale kolejny ekran mógłby.
- **Fix**: Usunąć nieużywany rozmiar `sm`.
- **Decision**: FIXED

### F6 — `/dev/ui` zaczyna z fokusem w środku strony

- **Severity**: 🔵 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/components/tournaments/CreateTournamentForm.astro:90
- **Detail**: Przykładowy formularz z błędem przejmuje fokus, więc Tab omija przyciski i pola z początku strony. Dotyczy tylko lokalnego podglądu.
- **Fix**: Na `/dev/ui` zdjąć fokus po wczytaniu strony.
- **Decision**: FIXED — inaczej niż w propozycji: po zdjęciu fokusu Tab nadal zaczynał od środka, więc formularz przejmuje fokus tylko wtedy, gdy jest jedyny na stronie
