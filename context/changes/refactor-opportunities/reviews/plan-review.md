<!-- PLAN-REVIEW-REPORT -->

# Plan Review: M4L4: stan kopii zapasowej tldraw w jednym miejscu (K4)

- **Plan**: `context/changes/refactor-opportunities/plan.md`
- **Mode**: Deep
- **Date**: 2026-12-31
- **Verdict**: SOUND (przed poprawką F2: REVISE)
- **Findings**: 0 critical, 2 warnings, 1 observation

Skróty jak w planie: `SW` = `apps/dotcom/sync-worker`, `DO` = `SW/src/TLFileDurableObject.ts`.

## Verdicts

Tabela pokazuje ocenę przed decyzjami.

| Dimension             | Verdict |
| --------------------- | ------- |
| End-State Alignment   | PASS    |
| Lean Execution        | PASS    |
| Architectural Fitness | PASS    |
| Blind Spots           | WARNING |
| Plan Completeness     | WARNING |

## Grounding

6/6 ścieżek, 6/6 pól, skrót zgodny z planem, Progress zgodny z fazami. Pola, ich wartości i numery linii zgadzają się z kodem na `4ef85f278`. Testów i poleceń tldraw nie uruchamiano, bo zależności nie są zainstalowane.

## Findings

### F1 — Lint może być zielony, choć niczego nie sprawdził

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Fazy 1, 2 i 3 — Automated Verification
- **Detail**: `pnpm lint-current` bierze pliki z `git diff --name-only` (`internal/scripts/lint.ts`), czyli tylko zmiany jeszcze niedodane do commita. Po `git add` lub po commicie wypisuje „No files to lint.” i kończy się sukcesem. Nowego, nieśledzonego pliku testu też nie widzi. Faza 1 nie ma kroku lint ani sprawdzania typów.
- **Fix**: W fazach 2 i 3 użyć `pnpm lint` w `SW` (cały pakiet), a do fazy 1 dodać lint i typy.
- **Decision**: SKIPPED. Przy wdrożeniu `pnpm lint-current` trzeba uruchomić przed `git add`, a nowy plik testu sprawdzić osobno.

### F2 — Nic nie sprawdza wartości początkowych po fazie 3

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Blind Spots
- **Location**: Faza 1 (test) i faza 3 (typ i dwa stany)
- **Detail**: Faza 3 zapisuje stan początkowy od nowa. Typ wykryje brak pola, ale nie złą wartość. `fingerprint: null` zamiast `undefined` pomija odczyt z R2 (`snapshotUtils.ts:118`), a `chainLoaded: true` zamiast `false` pomija odczyt łańcucha (`DO:868`). W obu przypadkach serwer po wybudzeniu robi zbędną kopię. `Object.create(prototype)` nie uruchamia wartości początkowych, więc test tego nie złapie.
- **Fix A ⭐ Recommended**: Szósty przypadek w fazie 1: obiekt z prawdziwego konstruktora i sprawdzenie sześciu wartości początkowych.
  - Strength: Pilnuje tabeli z planu przed zmianą i po niej, bez zmian w kodzie produkcyjnym.
  - Tradeoff: Trzeba zaślepić stan obiektu i globalne `WebSocketRequestResponsePair`.
  - Confidence: MEDIUM — konstruktor (`DO:631-673`) robi niewiele, ale żaden obecny test go nie wywołuje.
  - Blind spot: Nie sprawdzono `createSentry` i `Logger` z pustym środowiskiem.
- **Fix B**: Dopisać do ręcznej kontroli fazy 3 porównanie stanu początkowego z tabelą.
  - Strength: Jedno zdanie, bez nowego kodu.
  - Tradeoff: Zależy od uwagi osoby czytającej diff.
  - Confidence: MEDIUM — to tylko sześć wartości, ale plan ma właśnie zastąpić pamiętanie sprawdzaniem.
  - Blind spot: Nie chroni przy późniejszych zmianach.
- **Decision**: FIXED (Fixed via Fix A)

### F3 — Lista zaślepek w teście jest niepełna

- **Severity**: OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Completeness
- **Location**: Faza 1 — Test przywracania, Contract
- **Detail**: Przywracanie i zapis łańcucha używają też `addR2Operation` (potrzebuje `r2Queue` i `trackQueuedTask`), `_objectPushQueue`, `maybeAssociateFileAssets` i `logEvent`. Pola instancji nie istnieją po `Object.create`, więc bez nich test padnie przed sprawdzanym kodem. Tylko w `logEvent` przypadek 3 zobaczy powód `no-chain`.
- **Fix**: Dopisać te elementy do Contract i zaznaczyć, że powód `no-chain` odczytujemy z `logEvent`.
- **Decision**: SKIPPED. Do uwzględnienia przy pisaniu testu.
