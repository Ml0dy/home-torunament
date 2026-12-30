# Terytorium: gdzie toczy się praca

Raport roboczy do `repo-map.md`. Repozytorium: `tldraw/tldraw`, commit `4ef85f27` z 2026-12-11.

**Źródło:** `git log --no-merges` z okresu 2025-12-30 – 2026-12-11 (2067 commitów). Klon zawiera tylko ten rok.

**Odfiltrowane:** boty (112 commitów), lockfile'y, grafiki, tłumaczenia, raporty API, testy, podbicia wersji i pierwszy commit płytkiego klonu, który zawiera całe repo. Zostało 1877 commitów. Jeden commit może należeć do kilku obszarów; 75 nie pasowało do żadnego.

**Udział agentów:** 304 commity (15%) mają agenta AI jako współautora.

## Obszary według funkcji produktu

| Commity | Poprawki | Kwartały 1–4     | Obszar                                   | Profil                        |
| ------- | -------- | ---------------- | ---------------------------------------- | ----------------------------- |
| 391     | 25%      | 110, 110, 92, 79 | dokumentacja i przykłady                 | stały                         |
| 327     | 35%      | 47, 88, 89, 103  | ekrany aplikacji tldraw.com              | rosnący                       |
| 323     | 29%      | 63, 68, 102, 90  | wydania i wdrożenie                      | stały                         |
| 321     | 55%      | 68, 77, 120, 56  | rdzeń edytora                            | stały, kampania w 3. kwartale |
| 258     | 25%      | 26, 35, 111, 86  | serwer tldraw.com, reszta                | rosnący                       |
| 209     | 33%      | 21, 50, 85, 53   | zapis i współpraca na tldraw.com         | rosnący                       |
| 198     | 53%      | 43, 63, 45, 47   | interfejs edytora                        | stały                         |
| 178     | 54%      | 44, 52, 54, 28   | kształty i tekst                         | stały                         |
| 93      | 63%      | 15, 18, 45, 15   | zaznaczanie i edycja                     | kampania w 3. kwartale        |
| 92      | 14%      | 0, 0, 36, 56     | miniatury i sterowanie tablicą przez MCP | nowy, szybko rośnie           |
| 75      | 37%      | 14, 16, 32, 13   | model danych i migracje                  | kampania w 3. kwartale        |
| 70      | 22%      | 0, 0, 0, 70      | biblioteki i pakiety startowe            | nowy                          |
| 62      | 51%      | 14, 13, 30, 5    | silnik synchronizacji SDK                | kampania w 3. kwartale        |
| 52      | 36%      | 0, 0, 28, 24     | komentarze                               | nowy                          |

Czwarty kwartał jest niepełny.

## Najczęściej zmieniane pliki

| Commity | Plik                                                 |
| ------- | ---------------------------------------------------- |
| 137     | `packages/editor/src/lib/editor/Editor.ts`           |
| 67      | `apps/dotcom/sync-worker/src/TLFileDurableObject.ts` |
| 66      | `apps/dotcom/client/src/tla/app/TldrawApp.ts`        |
| 61      | `internal/scripts/deploy-dotcom.ts`                  |
| 56      | `packages/dotcom-shared/src/types.ts`                |
| 55      | `apps/dotcom/sync-worker/src/types.ts`               |

## Ważne czy psujące się

**Udział poprawek w SDK zawyża jedna kampania.** W sierpniu i wrześniu Steve Ruiz przejrzał SDK obszar po obszarze i wprowadził serię małych poprawek, także przypadków brzegowych.

| Obszar                           | Poprawki w roku | Z tego Steve Ruiz, sierpień–wrzesień | Poprawki od października |
| -------------------------------- | --------------- | ------------------------------------ | ------------------------ |
| rdzeń edytora                    | 179             | 67                                   | 17                       |
| zaznaczanie i edycja             | 59              | 34                                   | 9                        |
| silnik synchronizacji            | 32              | 17                                   | 3                        |
| model danych                     | 28              | 17                                   | 2                        |
| zapis i współpraca na tldraw.com | 69              | co najmniej 8 (tylko wrzesień)       | 14                       |

Zapis na tldraw.com wygląda inaczej: poprawki są rozłożone na 10 miesięcy i robi je kilka osób.

- **Reverty:** 8 w roku, bez skupiska. Najważniejszy dotyczy sprawdzania tokenu MCP (`#10977`).
- **GitHub:** 2363 PR-y zmergowane, 915 zamkniętych bez merge'a (razem z botami), 182 otwarte zgłoszenia typu Bug.

## Co zmienia się razem

| Razem | Udział | Obszary lub pliki                                                                 |
| ----- | ------ | --------------------------------------------------------------------------------- |
| 108   | 51%    | zapis na tldraw.com + reszta serwera                                              |
| 83    | 39%    | zapis na tldraw.com + ekrany aplikacji                                            |
| 76    | 82%    | miniatury i MCP + reszta serwera                                                  |
| 49    | 27%    | kształty i tekst + rdzeń edytora                                                  |
| 39    | 73%    | `sync-worker/src/types.ts` + `wrangler.toml` (nowe ustawienie dopisuje się w obu) |
| 14    | 50%    | `TldrawApp.ts` + `dotcom-shared/src/mutators.ts` (klient i wspólne reguły zapisu) |

Udział liczony jest względem rzadziej zmienianej strony.

**Wspólne mianowniki:** `Editor.ts` i `TldrawApp.ts` zmieniają się razem z 15 innymi obszarami. Są edytowane ręcznie. Generowane, więc tanie, są `locales-compiled/*.json` i `packages/*/api-report.api.md`.

**Pliki, których już nie ma:** `packages/collections` (dziś `packages/libraries`), `TLUserDurableObject.ts`, `TLDrawDurableObject.ts`, `FeatureFlagPoller.tsx`.

## Niewiadome

- Przypisanie do obszarów opiera się na wzorcach ścieżek, więc granice są przybliżone.
- Poprawki rozpoznano po tytule commita. Ważności błędów to nie pokazuje.
- Nie przeczytano uzasadnień 915 zamkniętych PR-ów.
