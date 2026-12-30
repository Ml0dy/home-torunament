# Struktura: co od czego zależy

Raport roboczy do `repo-map.md`. Stan: `e041f04`, 2026-12-30.

**Źródło:** `dependency-cruiser` 18.9.1, uruchomiony spoza projektu (bez nowej zależności w `package.json`). Narzędzie nie czyta plików `.astro`, więc ich importy dołączono osobnym skryptem. Razem w `src/`: 58 plików, 147 importów.

## Najważniejsze obserwacje

1. **Brak cykli importów**, także po dołączeniu `.astro`.
2. **Kierunek warstw jest zachowany.** `src/lib` nie importuje komponentów ani stron, a komponenty nie importują klienta Supabase.
3. **Najcięższy kontrakt jest poza grafem.** Część reguł mieszka w funkcjach i politykach Postgresa. Kod łączy się z nimi nazwami funkcji i tekstem błędów.
4. **Obsługa błędów API leży w module składu.** `src/lib/services/participants.ts` obsługuje też turnieje i start.

## Centra grafu

Ca: ile plików zależy od modułu. Ce: od ilu zależy on sam. Bez `src/dev/ui.astro`.

| Plik                                                | Ca  | Ce  | Odczyt                                                |
| --------------------------------------------------- | --- | --- | ----------------------------------------------------- |
| `src/types.ts`                                      | 14  | 0   | kontrakt danych, same typy                            |
| `src/components/ui/button.tsx`                      | 11  | 1   | wspólny element wyglądu                               |
| `src/lib/services/participants.ts`                  | 7   | 2   | skład i wspólne błędy API; pośrednio zależy 13 plików |
| `src/lib/participant-rules.ts`                      | 5   | 0   | limity składu; pośrednio zależy 17 plików             |
| `src/lib/services/matches.ts`                       | 3   | 4   | start i odczyt meczów, łączy losowanie z bazą         |
| `src/components/tournaments/TournamentProgress.tsx` | 1   | 12  | składa ekran wyników, trzyma stan formularzy          |
| `src/pages/tournaments/[id].astro`                  | 0   | 11  | wejście na ekran turnieju                             |

## Wejścia i miejsca z logiką

- **Cienkie wejścia:** `src/pages/api/**` (sprawdzenie sesji, wywołanie serwisu, odpowiedź), `src/pages/**/*.astro`, `src/middleware.ts`.
- **Logika serwera:** `src/lib/services/`.
- **Czyste reguły bez bazy:** `schedule.ts`, `standings.ts`, `result-drafts.ts`, `result-rules.ts`.
- **Logika w bazie:** `supabase/migrations/`, przede wszystkim `start_tournament`, `delete_tournament`, `freeze_started_roster` i limit 16 osób.

## Granice warstw

| Granica                                   | Wynik               | Znaczenie                                                                                |
| ----------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------- |
| `src/lib` → komponenty i strony           | 0 importów          | zachowana                                                                                |
| komponenty → `src/lib/supabase.ts`        | 0 importów          | zachowana; przeglądarka używa tylko własnego API                                         |
| komponenty → `src/lib/services` w runtime | 4 importy           | dozwolone: czyste funkcje terminarza, tabeli i formularzy                                |
| `services/participants.ts` ← inne funkcje | 2 trasy i 2 serwisy | `errorResponse` w trasach turnieju i startu, typ błędu w `matches.ts` i `tournaments.ts` |

## Powiązania, których graf nie widzi

| Powiązanie             | Strona A                              | Strona B                                                 |
| ---------------------- | ------------------------------------- | -------------------------------------------------------- |
| tekst błędu z bazy     | `raise exception '…'` w migracjach    | `matches.ts`, `participants.ts`, `tournaments.ts`        |
| limity: 3, 16, 30      | migracje składu i startu              | `src/lib/participant-rules.ts`                           |
| limit nazwy: 80        | migracja turniejów                    | `src/lib/services/tournaments.ts`                        |
| wynik 0–999 bez remisu | migracja wyników                      | `src/lib/result-rules.ts`                                |
| niewidoczne znaki      | `comparable_name` w migracji usuwania | `INVISIBLE` w `participants.ts`                          |
| adresy API jako tekst  | hooki i formularze                    | układ plików w `src/pages/api/`                          |
| właściciel danych      | polityki RLS                          | zapytania w serwisach celowo nie filtrują po właścicielu |

Komunikat `schedule_invalid` celowo nie ma odpowiednika w kodzie: aplikacja sama losuje terminarz, więc taki błąd oznacza usterkę i kończy się odpowiedzią 500.

## Ryzyka testowe

| Miejsce                                                               | Co je dziś sprawdza                                         | Uwaga                                                                   |
| --------------------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------- |
| terminarz, tabela, reguły wyniku, formularze                          | testy jednostkowe                                           | łatwe do testowania w izolacji                                          |
| `services/results.ts`                                                 | testy jednostkowe z klientem w pamięci, smoke, przeglądarka | najlepiej chroniony serwis                                              |
| `services/participants.ts`, `tournaments.ts`, `matches.ts`, `auth.ts` | smoke i testy w przeglądarce                                | bez testów jednostkowych; błąd widać dopiero przy działającej aplikacji |
| baza                                                                  | `scripts/rls.mjs`                                           | wymaga lokalnego Supabase                                               |
| `TournamentProgress.tsx`                                              | testy w przeglądarce                                        | dużo zależności, izolacja nie ma sensu                                  |

## Niewiadome

- Nie znalazłem testu, który porównuje wprost limity w SQL i w TypeScript. Obie strony mają osobne testy z wpisanymi liczbami.
- Graf nie obejmuje SQL, Cloudflare Workers ani konfiguracji Supabase Auth na produkcji.
