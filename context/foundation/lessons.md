# Lessons Learned

> Append-only register of recurring rules and patterns. Re-read at start by /10x-frame, /10x-research, /10x-plan, /10x-plan-review, /10x-implement, /10x-impl-review.

## Nie dodawaj lodash bez jawnego powodu

- **Context**: Implementacja funkcji w aplikacji TypeScript po stronie frontendu i backendu.
- **Problem**: Agent użył `_.filter()`, mimo że lodash nie jest częścią projektu. To dodałoby niepotrzebną zależność i rozjechało lokalną konwencję pracy z natywnymi API.
- **Rule**: Nie dodawaj lodash bez jasnego wskazania. Projekt preferuje natywne funkcje JS/TS w standardzie 2026+.
- **Applies to**: plan, implement, impl-review

## Używaj jednego klienta Supabase na żądanie

- **Context**: Strony Astro i trasy API, które czytają lub zapisują dane organizatora (poza `src/pages/api/auth/`).
- **Problem**: Strona tworzyła własnego klienta obok klienta z middleware, więc wygasła sesja była odświeżana dwa razy tym samym jednorazowym tokenem. Gdy drugie odświeżenie zawiedzie, zalogowany organizator może zobaczyć błąd wczytywania lub zapisu.
- **Rule**: Bierz klienta z `context.locals.supabase` (w stronach `Astro.locals.supabase`). Nie wywołuj `createClient()` w stronach ani trasach z danymi.
- **Applies to**: plan, implement, impl-review

## Sprawdzaj stronę po powrocie przyciskiem „Wstecz”

- **Context**: Strony z formularzem, który zmienia dane pokazane na tej samej stronie (uczestnicy, wyniki, tabela).
- **Problem**: Po utworzeniu turnieju „Wstecz” pokazywało starą listę bez niego, co zachęcało do utworzenia duplikatu.
- **Rule**: Po każdym zapisie sprawdź w przeglądarce powrót przyciskiem „Wstecz”: strona musi pokazać aktualne dane.
- **Applies to**: plan, implement, impl-review
