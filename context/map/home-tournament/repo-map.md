# Mapa projektu: Domowy Turniej

> Ciekawostka: metoda z lekcji zastosowana do małego projektu. Właściwe zadanie to mapa tldraw w `../repo-map.md`.

Dla osoby lub agenta, który pierwszy raz wchodzi w to repozytorium. Stan: `e041f04`, 2026-12-30. Dowody: `artifact-1-territory.md`, `artifact-2-structure.md`, `artifact-3-contributors.md`.

## 1. TL;DR

Aplikacja prowadzi turniej „każdy z każdym” dla 3–16 osób: skład, start, wyniki i tabela na żywo. Strony renderuje Astro na Cloudflare Workers, a interaktywne części to React. Dane i logowanie są w Supabase. Kod jest mały (ok. 4200 linii w `src/`), bez cykli i z zachowanym kierunkiem warstw. Najważniejsze reguły są rozdzielone między TypeScript i Postgresa, a graf importów tego nie pokazuje. Największej ostrożności wymagają start turnieju, zapis wyniku i izolacja kont.

```mermaid
flowchart TD
  P["Strony Astro<br/>src/pages"] --> C["Komponenty i hooki React<br/>src/components"]
  P --> S["Serwisy<br/>src/lib/services"]
  C -- "HTTP, adres jako tekst" --> A["API<br/>src/pages/api"]
  C --> R["Czyste reguły<br/>terminarz, tabela, wynik"]
  A --> S
  S --> R
  S -. "nazwy funkcji i teksty błędów" .-> D[("Postgres: RLS, funkcje, ograniczenia<br/>supabase/migrations")]
```

Linia przerywana to powiązanie, którego nie ma w grafie importów.

## 2. Teren

| Obszar                    | Rola        | Głębokość                   | Gdzie                                                                       |
| ------------------------- | ----------- | --------------------------- | --------------------------------------------------------------------------- |
| start i terminarz         | rdzeń       | głęboki                     | `src/lib/services/schedule.ts`, `matches.ts`, migracja startu               |
| wyniki                    | rdzeń       | głęboki                     | `src/lib/services/results.ts`, `result-drafts.ts`, `TournamentProgress.tsx` |
| tabela                    | rdzeń       | głęboki                     | `src/lib/services/standings.ts`                                             |
| skład                     | rdzeń       | głęboki                     | `src/lib/services/participants.ts`, `ParticipantsEditor.tsx`                |
| logowanie i izolacja kont | wspierający | głęboki w bazie             | `src/middleware.ts`, polityki RLS                                           |
| lista i usuwanie          | wspierający | płytki poza funkcją w bazie | `src/lib/services/tournaments.ts`, `src/pages/dashboard.astro`              |
| trasy API                 | wspierający | płytkie                     | `src/pages/api/`                                                            |
| podgląd komponentów       | peryferia   | płytki                      | `src/dev/ui.astro`, tylko serwer deweloperski                               |

Praca szła wycinkami roadmapy: skład (24.12), start (24–26.12), wyniki (26–27.12), testy w przeglądarce (29.12). Wszystkie wycinki MVP są skończone.

## 3. Realne powiązania

| Co                                                      | Skąd to wiadomo                     | Koszt zmiany                                               |
| ------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------- |
| Teksty błędów z bazy ↔ serwisy                          | czytanie kodu, brak w grafie        | zmiana tekstu w SQL zamienia czytelny komunikat w błąd 500 |
| Limity 3, 16, 30, 80 i 0–999 w SQL ↔ w TypeScript       | czytanie kodu, brak w grafie        | dwie ręczne edycje i nowa migracja                         |
| `participants.ts` ← trasy turnieju i startu             | graf importów                       | zmiana błędów składu dotyka też usuwania i startu          |
| `TournamentProgress`, `Schedule`, `MatchResultForm`     | graf i historia (4 wspólne commity) | jeden ekran w trzech plikach, czytaj je razem              |
| Nowa funkcja ↔ `scripts/smoke.mjs` i `src/dev/ui.astro` | historia                            | przyjęty sposób pracy, a nie problem                       |

Cykli importów nie ma.

## 4. Strefy ryzyka

Każda strefa jest potwierdzona w dzisiejszym kodzie. „Ryzyko” znaczy: błąd dużo kosztuje. Nie znaczy, że coś jest dziś zepsute.

1. **Start turnieju i zamrożony skład.** Terminarz losuje TypeScript, a sprawdza go i zapisuje baza, więc obie strony muszą się zgadzać.
   - Sygnały: kontrakt poza grafem; 3 z 5 commitów to poprawki, w tym błąd zauważony przy ręcznym używaniu.
   - Gdzie: `src/lib/services/schedule.ts`, `src/lib/services/matches.ts`, `supabase/migrations/20261224133500_start_tournament.sql`.
   - Przed zmianą: `schedule.test.mjs` i `npm run test:rls`. Kolejność blokad w funkcjach SQL chroni przed zakleszczeniem.
2. **Zapis wyniku przy słabej sieci i dwóch urządzeniach.** Zapis jest warunkowy: baza musi mieć wynik, który widział organizator.
   - Sygnały: `TournamentProgress.tsx` ma najwięcej zależności w aplikacji (12); przegląd S-05 znalazł dwa odtworzone błędy tego ekranu, już poprawione.
   - Gdzie: `src/lib/services/results.ts`, `src/lib/services/result-drafts.ts`, `src/components/tournaments/TournamentProgress.tsx`, `src/lib/send-request.ts`.
   - Przed zmianą: `results.test.mjs` oraz testy `two-devices` i `weak-connection`.
3. **Izolacja kont.** Zapytania celowo nie filtrują po właścicielu. Chroni je tylko RLS, a funkcje `security definer` omijają je i same sprawdzają właściciela.
   - Sygnały: zależy od tego każdy odczyt i zapis; reguła jest poza grafem.
   - Gdzie: `supabase/migrations/`, `src/middleware.ts`, `src/lib/supabase.ts`.
   - Przed zmianą: rozszerz `scripts/rls.mjs` o każdą nową tabelę i funkcję.
4. **Skład i wspólne błędy API.** Moduł składu przejął obsługę błędów dla całego turnieju.
   - Sygnały: pośrednio zależy od niego 13 plików; brak testów jednostkowych; `ParticipantsEditor.tsx` to największy plik w `src/` (400 linii).
   - Gdzie: `src/lib/services/participants.ts`, `src/components/tournaments/ParticipantsEditor.tsx`.
   - Przed zmianą: smoke i test `taps-and-typing`. To dobry kandydat do pogłębionej analizy.
5. **Migracje i wdrożenie.** Merge do `master` sam nakłada migracje na produkcyjną bazę.
   - Sygnały: najczęściej zmieniany obszar (13 commitów); skutku migracji nie cofa zwykły revert.
   - Gdzie: `.github/workflows/ci.yml`, `scripts/check-migrations.mjs`, `scripts/check-schema.mjs`.
   - Przed zmianą: `context/deployment/deploy-plan.md`. Migracji z `master` się nie edytuje.

**Wygląda groźnie, ale nie jest:**

- `src/types.ts` (zależy od niego 14 plików): same typy, błąd od razu pokaże `astro check`.
- `src/dev/ui.astro` (17 zależności): podgląd, którego nie ma na produkcji.
- `CLAUDE.md`, `README.md` i `scripts/smoke.mjs` na szczycie rankingu zmian: każdy wycinek dopisuje do nich swoją część.
- Importy z `src/lib/services` w komponentach: to czyste funkcje, bez dostępu do bazy.

## 5. Kogo zapytać

Projekt prowadzi jedna osoba (`Ml0dy`) z agentem. Przyczyny decyzji są w dokumentach:

- **Start i skład:** `context/archive/2026-12-24-start-tournament-schedule/`, `context/archive/2026-12-24-tournament-participants/`.
- **Wyniki:** `context/archive/2026-12-26-first-result-live-standings/`, `context/archive/2026-12-27-correct-and-clear-results/`.
- **Izolacja kont:** `context/archive/2026-12-23-own-tournaments/`.
- **Wdrożenie:** `context/deployment/deploy-plan.md`.

## 6. Pierwszy dzień

Czytaj w tej kolejności:

1. `context/foundation/prd.md`: co aplikacja ma robić i jak rozstrzyga remisy w tabeli.
2. `src/types.ts`: trzy pojęcia, na których stoi reszta.
3. `src/pages/tournaments/[id].astro`: jedna strona, dwa stany, przed startem i po nim.
4. `src/lib/services/participants.ts`: wzór serwisu i błędów API.
5. `supabase/migrations/20261224133500_start_tournament.sql`: co gwarantuje baza.
6. `src/lib/services/results.ts`: zapis odporny na dwa urządzenia.
7. `src/components/tournaments/TournamentProgress.tsx`: ekran wyników.
8. `scripts/rls.mjs`: spis tego, czego konto nie może zrobić.

## 7. Ograniczenia

- **Okno:** 8 dni historii, a nie rok. Aktywność pokazuje kolejność budowania, a nie to, co jest trwałe.
- **Metoda:** statyczny graf importów TypeScript, importy `.astro` dołączone skryptem, historia Gita i czytanie serwisów oraz migracji.
- **Poza mapą:** ruch na produkcji, wydajność, ustawienia w panelach Supabase i Cloudflare, zachowanie na prawdziwych telefonach.

**Niewiadome do sprawdzenia:**

- Czy limity w SQL i w TypeScript mogą się po cichu rozjechać? Nie znalazłem testu, który porównuje je wprost.
- Czy ekran wyników działa tak samo w Safari i z klawiaturą ekranową? Testy używają Chromium udającego telefon.
