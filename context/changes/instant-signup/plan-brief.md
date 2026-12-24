# Rejestracja z natychmiastowym zalogowaniem (S-07): skrót planu

> Pełny plan: `context/changes/instant-signup/plan.md`

## What & Why

Nowy organizator ma założyć konto i od razu pracować (FR-001). Dziś po rejestracji widzi angielską stronę „Check your email” i musi się jeszcze zalogować, choć żaden e-mail nie przychodzi.

## Starting Point

Supabase loguje nowe konto od razu, tylko aplikacja kieruje w złe miejsce. Ekrany logowania i rejestracji są po angielsku i jako ostatnie mają stary, granatowo-fioletowy wygląd.

## Desired End State

Organizator podaje e-mail i hasło i widzi swój pusty panel. Oba ekrany i wszystkie komunikaty są po polsku i wyglądają jak reszta aplikacji.

## Key Decisions Made

| Decyzja                         | Wybór                                 | Dlaczego                                             |
| ------------------------------- | ------------------------------------- | ---------------------------------------------------- |
| Pole „Powtórz hasło”            | usunięte, jest podgląd hasła          | PRD chce krótkiego formularza                        |
| Najkrótsze hasło                | 6 znaków, jak dziś                    | decyzja użytkownika: najszybsze wpisywanie           |
| Zajęty e-mail                   | komunikat i link „Zaloguj się”        | od razu wiadomo, co zrobić                           |
| Dane po błędzie                 | e-mail zostaje, hasło puste z fokusem | adres nie trafia do linku ani logów                  |
| Zalogowany na ekranie logowania | przejście do panelu                   | „Wstecz” nie zachęca do założenia drugiego konta     |
| Błędy w adresie strony          | krótkie kody zamiast tekstu           | spreparowany link nie wyświetli dowolnego komunikatu |
| Budowa                          | jeden formularz dla obu ekranów       | po usunięciu pola oba są takie same                  |

## Scope

**In scope:** przepływ rejestracji, polskie błędy, nowy wygląd obu ekranów, usunięcie strony `confirm-email` i starych stylów, test smoke, README.

**Out of scope:** reset hasła, potwierdzanie e-maila, zmiany w bazie i ustawieniach Supabase, logowanie przez Google, powrót na pierwotnie otwieraną stronę.

## Architecture / Approach

Formularz wysyła zwykły `POST` do `/api/auth/*`. Serwer sprawdza dane, woła Supabase i przekierowuje do panelu albo z powrotem z kodem błędu. Limity i polskie teksty są w jednym pliku, wspólnym dla formularza i serwera.

## Phases at a Glance

| Faza               | Co daje                                                               | Główne ryzyko                                             |
| ------------------ | --------------------------------------------------------------------- | --------------------------------------------------------- |
| 1. Przepływ i test | rejestracja prowadzi do panelu, a smoke tego pilnuje                  | smoke zmieniony osobno zablokowałby wdrożenie             |
| 2. Ekrany          | polskie, szaro-zielone logowanie i rejestracja, koniec starych stylów | „Wstecz” i zachowany e-mail działają inaczej niż w planie |

**Prerequisites:** lokalny Supabase; S-08 na `master` (jest).
**Estimated effort:** mała zmiana, dwie fazy w jednym PR-ze.

## Open Risks & Assumptions

- Zakładamy, że „Confirm email” na produkcji nadal jest wyłączone. Gdyby nie było, organizator zobaczy prośbę o zalogowanie, a smoke na produkcji to wykryje.
- Literówki w haśle przy rejestracji nie da się naprawić samemu, bo resetu hasła w MVP nie ma. Łagodzi to podgląd hasła.
- Drugi tor może zmieniać te same pliki (`smoke.mjs`, `ui.astro`, `roadmap.md`), więc przed PR-em dołączamy `master`.

## Success Criteria (Summary)

- Po rejestracji widać pusty panel, bez dodatkowego logowania i bez wzmianki o e-mailu.
- Oba ekrany i ich błędy są po polsku i działają na telefonie bez poziomego przewijania.
- Smoke sprawdza nowy przepływ i przechodzi w CI.
