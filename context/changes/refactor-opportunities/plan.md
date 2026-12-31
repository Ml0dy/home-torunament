# M4L4: stan kopii zapasowej tldraw w jednym miejscu (K4)

> Zadanie z modułu 4, lekcji 4. Zmiana dotyczy publicznego repozytorium [tldraw/tldraw](https://github.com/tldraw/tldraw), commit `4ef85f278`, a nie aplikacji, w której leży ten plik. Lekcja kończy się na planie: **fazy nie zostały wykonane.**

**Skróty:** `SW` = `apps/dotcom/sync-worker`, `DO` = `SW/src/TLFileDurableObject.ts` (serwer jednej tablicy), R2 = magazyn plików z kopią zapasową.

## Overview

Serwer tablicy pamięta w sześciu osobnych polach, co już zapisał w kopii zapasowej. Przywrócenie starszej wersji ustawia je ręcznie, jedno po drugim. Zbieramy ten stan w jednym obiekcie z typem, bez zmiany zachowania, żeby pominięcie nowego pola zatrzymywało sprawdzanie typów.

## Current State Analysis

- `onRestore` zapisuje przywróconą tablicę w R2, a potem ustawia 6 pól i kasuje klucz `versionChain` (`DO:954-966`).
- Pola są zadeklarowane w dwóch odległych miejscach: `DO:856-865` i `DO:1996`.
- Poza `DO` nikt ich nie używa. Nie są też publicznym API.
- Lista rosła z każdą funkcją (#10571, #10615, #10697), a nic nie pilnuje, czy jest pełna.
- `onRestore` nie ma żadnego testu. Autorzy piszą w #10571: „the durable object wiring has no test harness”.

| Pole                        | Wartość początkowa | Po przywróceniu |
| --------------------------- | ------------------ | --------------- |
| `_lastPersistedFingerprint` | `undefined`        | `null`          |
| `_lastPersistedSnapshot`    | `null`             | `null`          |
| `_lastPersistedHeadHash`    | `null`             | `null`          |
| `_versionChain`             | `null`             | `null`          |
| `_versionChainLoaded`       | `false`            | `true`          |
| `_pendingDeltas`            | `null`             | `null`          |

## Desired End State

Jeden obiekt `_backupState` z typem `BackupState` zawiera wszystkie sześć wartości. Stan początkowy i stan po przywróceniu są zapisane obok siebie jako dwie pełne wartości tego typu. Dodanie pola bez uzupełnienia obu miejsc nie przechodzi sprawdzania typów. Użytkownik tablicy nie widzi żadnej różnicy.

### Key Discoveries:

- **Sama metoda nie wystarcza.** Zbiera przypisania, ale nowe pole nadal można w niej pominąć. Dopiero typ w fazie 3 usuwa przyczynę problemu.
- **Stan po przywróceniu nie jest stanem początkowym.** Dwa pola się różnią (tabela wyżej). `undefined` znaczy „jeszcze nie sprawdzano”, a `null` „sprawdzono, brak” (`DO:1994-1996`).
- **Jest też zapis poza kolejką:** wczytanie tablicy ustawia `_lastPersistedSnapshot` (`DO:368`). Może to nastąpić po zerowaniu, bo `onRestore` woła `getStorage()` dopiero później. Jest to bezpieczne, bo bez łańcucha wersji następny zapis i tak tworzy pełną kopię.
- **Test da się napisać na istniejących narzędziach.** Obiekt bez konstruktora tworzą już `SW/src/mcpImageWrite.test.ts` i `SW/src/recordVetoTelemetry.test.ts`, a atrapa `SW/src/test/fakeR2.ts` obsługuje wszystko, czego dotyka przywracanie. Wysyłka w częściach nie jest potrzebna.

## What We're NOT Doing

- **K1** (błąd odczytu udaje pustą bazę): zmienia zachowanie, więc wymaga osobnej zmiany. Nadal ma pierwsze miejsce w rankingu.
- **K3** (wydzielanie kopii z klasy) i **K5** (test zgodności list typów).
- Nie zerujemy `_lastPersistedClock` i nie włączamy go do obiektu. Kod go dziś nie zeruje, a powodu nie znamy.
- Nie zmieniamy kolejki `executionQueue`, kolejności „najpierw R2, potem stan”, formatu klucza `versionChain` ani danych w R2.
- Nie poprawiamy innych problemów znalezionych po drodze. Trafiają na listę do osobnych zadań.
- Nie wysyłamy PR-a do tldraw.

## Implementation Approach

Najpierw test zachowania, potem dwa małe przekształcenia. Każda faza to osobny commit, który można wycofać, począwszy od ostatniego. Fazy idą od najtańszej i najmniej zależnej.

Wszystkie fazy mają tryb **`implement`**, a nie TDD: test z fazy 1 opisuje istniejący kod, więc od razu ma być zielony.

**Nowe sprawdzenia.** Lekcja zaleca dodawać je najpierw wyłączone. Tutaj nie powstaje żadna nowa reguła w CI, która mogłaby zablokować innych: test opisuje dzisiejsze zachowanie, a ochrona typem działa w już istniejącym sprawdzaniu typów. Nie ma więc czego włączać osobno.

## Critical Implementation Details

- **Kolejność stanu:** nie podmieniaj obiektu przez `this._backupState = …`. W `this._backupState.chain = await …` JavaScript wybiera obiekt **przed** oczekiwaniem, więc po podmianie wynik trafiłby do starego. Dziś chroni przed tym kolejka (`getVersionChain` działa tylko wewnątrz zapisu), ale zmiana ma nie dokładać nowej pułapki. Aktualizuj obiekt w miejscu.
- **Kolejka:** zerowanie musi zostać w tym samym zadaniu `executionQueue` co zapis do R2 i po nim (`DO:951-955`). Inaczej trwający zapis nadpisałby wyzerowany stan.

## Warunki przed startem

- **Zgoda na instalację zależności tldraw.** Kopia w `../tldraw` nie ma `node_modules`, a na komputerze nie znaleziono `pnpm` ani `corepack`. Repozytorium wymaga `pnpm` 12.16.1 i Node 22.12 lub nowszego. Instalacja może uruchomić skrypty z cudzego repozytorium.
- **Kod powstaje w `../tldraw`** na lokalnym branchu `refactor/backup-state`, bez wypychania. Ten plan i sekcja Progress zostają w repozytorium kursu, a numery commitów w Progress pochodzą z tldraw.
- Poleceń z kryteriów **nie uruchomiono** podczas planowania. Odczytano je z `package.json` i `checks.yml`.

## Phase 1: Test obecnego zachowania

### Overview

Zapisujemy w teście, co dziś dzieje się ze stanem kopii po przywróceniu wersji. Kod produkcyjny bez zmian. Tryb: `implement`.

### Changes Required:

#### 1. Punkt odniesienia

**File**: brak zmian w plikach

**Intent**: Sprawdzić, że testy pakietu przechodzą przed naszą zmianą. Jeśli nie, zapisać, które i dlaczego, zanim cokolwiek dodamy.

**Contract**: wynik `pnpm test-ci` w `SW` na czystym commicie `4ef85f278`.

#### 2. Test przywracania

**File**: `apps/dotcom/sync-worker/src/restoreBackupState.test.ts` (nowy)

**Intent**: Objąć testem `onRestore` od żądania do stanu końcowego. Stan wyjściowy tworzy prawdziwy kod (`_writeVersionChainEntry`: pełna kopia, potem różnica), żeby wartości przed przywróceniem były realistyczne.

**Contract**: obiekt z `Object.create(TLFileDurableObject.prototype)`, dwa magazyny z `createFakeR2()`, prawdziwe `ExecutionQueue`, zaślepione `requireHistoryAccess`, `getStorage`, baza i komentarze. Nazwy pól znają tylko dwie funkcje pomocnicze testu: odczyt i ustawienie stanu. Dzięki temu faza 3 nie zmieni żadnej asercji. Przypadki:

1. **Rozgrzany serwer:** po przywróceniu wszystkie sześć wartości zgadza się z tabelą, klucz `versionChain` znika, a `_lastPersistedClock` zostaje bez zmian.
2. **Serwer świeżo wybudzony:** przed przywróceniem `_versionChainLoaded` ma `false`, a klucz jest w magazynie. Po przywróceniu jest `true`. Bez tego przypadku pominięcie pola byłoby niewidoczne, bo rozgrzany serwer ma już `true`.
3. **Następny zapis:** po przywróceniu powstaje pełna kopia z powodem `no-chain`. Próba kontrolna bez przywracania daje różnicę.
4. **Kolejka:** dopóki trwa wcześniejsze zadanie w `executionQueue`, stan i obiekt w R2 się nie zmieniają.
5. **Błąd zapisu do R2:** stan i klucz zostają bez zmian, a `_isRestoring` wraca na `false`.
6. **Stan początkowy:** obiekt utworzony prawdziwym konstruktorem (`new TLFileDurableObject(…)`, z zaślepionym stanem obiektu i globalnym `WebSocketRequestResponsePair`) ma sześć wartości z kolumny „Wartość początkowa”. `Object.create` nie uruchamia wartości początkowych pól, a typ z fazy 3 wykryje brak pola, lecz nie złą wartość, np. `null` zamiast `undefined`.

### Success Criteria:

#### Automated Verification:

- Testy pakietu przechodzą przed zmianą: `cd apps/dotcom/sync-worker && pnpm test-ci`
- Nowy test przechodzi na niezmienionym kodzie: `pnpm exec vitest run src/restoreBackupState.test.ts`
- Usunięcie każdego z 6 przypisań i kasowania klucza, po jednym naraz, daje czerwony test; po każdej próbie kod wraca do poprzedniej postaci
- Commit nie zmienia kodu produkcyjnego: `git diff --name-only HEAD~1` pokazuje tylko plik testu
- Stan początkowy z prawdziwego konstruktora zgadza się z tabelą: przypadek 6 w `pnpm exec vitest run src/restoreBackupState.test.ts`

#### Manual Verification:

- Przypadki testu odpowiadają tabeli „Po przywróceniu” i nie utrwalają przypadkowych szczegółów

---

## Phase 2: Jedna metoda zerowania

### Overview

Przenosimy te same przypisania z `onRestore` do jednej nazwanej metody. Tryb: `implement`.

### Changes Required:

#### 1. Zerowanie po przywróceniu

**File**: `apps/dotcom/sync-worker/src/TLFileDurableObject.ts`

**Intent**: Nadać zerowaniu nazwę i jedno miejsce, obok deklaracji stanu i `getVersionChain`. `onRestore` mówi wtedy, co robi, a nie jak.

**Contract**: prywatna metoda `resetBackupStateAfterRestore(): Promise<void>` z tymi samymi sześcioma przypisaniami i `storage.delete(VERSION_CHAIN_STORAGE_KEY)`, w tej samej kolejności. Wywołanie zostaje w zadaniu `executionQueue`, po `rooms.put`. Komentarze wyjaśniające powody przechodzą razem z kodem.

### Success Criteria:

#### Automated Verification:

- Test przywracania przechodzi bez zmian w pliku testu: `pnpm exec vitest run src/restoreBackupState.test.ts`
- Wszystkie testy pakietu przechodzą: `pnpm test-ci`
- Typy się zgadzają, z katalogu głównego: `pnpm exec turbo run build-types --filter=@tldraw/dotcom-worker`
- Lint przechodzi, z katalogu głównego: `pnpm lint-current`

#### Manual Verification:

- W diffie widać tylko przeniesienie: te same wartości, ta sama kolejność, metoda wywołana wewnątrz kolejki

---

## Phase 3: Jeden obiekt z typem

### Overview

Zamieniamy sześć pól na jeden obiekt, w którym nie da się pominąć wartości. Tryb: `implement`.

### Changes Required:

#### 1. Typ i dwa stany

**File**: `apps/dotcom/sync-worker/src/TLFileDurableObject.ts`

**Intent**: Zebrać stan „co już zapisano” w jednym miejscu i zapisać obok siebie stan początkowy oraz stan po przywróceniu, żeby różnica między nimi była widoczna.

**Contract**: wewnętrzny, nieeksportowany typ i pole `private readonly _backupState`. Żadne pole typu nie jest opcjonalne (`?`), a oba stany mają jawny typ `BackupState`. `Object.assign` sam nie wykryłby braku pola, dlatego typ musi być przy wartości:

```ts
interface BackupState {
  fingerprint: SnapshotFingerprint | null | undefined;
  snapshot: RoomSnapshot | null;
  headHash: string | null;
  chain: ChainState | null;
  chainLoaded: boolean;
  pendingDeltas: PendingDelta[] | null;
}

const restored: BackupState = {/* all six fields */};
Object.assign(this._backupState, restored);
```

#### 2. Miejsca użycia

**File**: `apps/dotcom/sync-worker/src/TLFileDurableObject.ts`

**Intent**: Przepisać wszystkie odczyty i zapisy na nowy obiekt, bez zmiany kolejności. Komentarze przy polach przechodzą do typu.

**Contract**: miejsca to `DO:368`, `getVersionChain`, `getPendingDeltas`, metoda z fazy 2, `persistToDatabase` (`DO:2252-2270`) i `_writeVersionChainEntry` (`DO:2440-2453`). `_lastPersistedClock` zostaje osobnym polem.

#### 3. Funkcje pomocnicze testu

**File**: `apps/dotcom/sync-worker/src/restoreBackupState.test.ts`

**Intent**: Dostosować odczyt i ustawienie stanu do nowego obiektu.

**Contract**: zmieniają się tylko dwie funkcje pomocnicze. Asercje i przypadki zostają identyczne.

### Success Criteria:

#### Automated Verification:

- Test przywracania przechodzi, a jego asercje się nie zmieniły: `pnpm exec vitest run src/restoreBackupState.test.ts`
- Wszystkie testy pakietu przechodzą: `pnpm test-ci`
- Typy się zgadzają, z katalogu głównego: `pnpm exec turbo run build-types --filter=@tldraw/dotcom-worker`
- Próbne pole dodane tylko do `BackupState` powoduje błąd typów w obu stanach; próba zostaje cofnięta
- Stare nazwy pól znikają: `git grep -nE '_lastPersisted(Fingerprint|Snapshot|HeadHash)|_versionChain(Loaded)?\b|_pendingDeltas' -- apps/dotcom/sync-worker/src` nic nie zwraca
- Lint i rozmiar paczki przechodzą: `pnpm lint-current` w katalogu głównym, `pnpm check-bundle-size` w `SW`

#### Manual Verification:

- Żadne miejsce nie podmienia całego `_backupState`, a diff zmienia tylko nazwy i położenie wartości
- W lokalnie uruchomionym tldraw.com przywrócenie starszej wersji działa, a następna edycja pojawia się w historii

---

## Testing Strategy

### Unit Tests:

- Sześć przypadków z fazy 1, wspólnych dla wszystkich faz.
- Próby z celowym zepsuciem kodu w fazie 1 i z dodatkowym polem w fazie 3. Bez nich zielony wynik niczego nie dowodzi.

### Integration Tests:

- Brak nowych. `persistToDatabase` nadal nie ma testu, bo potrzebuje atrapy z wysyłką w częściach (początek K3). Jego linie w fazie 3 chronią typy i przegląd diffu.

### Manual Testing Steps:

1. Otwórz tablicę, dodaj kształt i poczekaj na zapis.
2. Dodaj drugi kształt, a potem przywróć wcześniejszą wersję z historii.
3. Sprawdź, że drugi kształt zniknął.
4. Dodaj nowy kształt i sprawdź, że w historii jest nowa wersja.

Lokalne uruchomienie tldraw.com może wymagać bazy i kluczy usług. Jeśli się nie uda, ten krok zostaje otwarty i trzeba to napisać wprost.

## Migration Notes

Brak migracji: format danych się nie zmienia. Wycofanie to `git revert` w kolejności 3, 2, 1. Po każdym z tych kroków kod jest kompletny.

## Open Risks & Assumptions

- **Nie wiadomo, czemu `_lastPersistedClock` nie jest zerowany.** Najpewniej nie musi być, bo przywrócenie przesuwa zegar tablicy. Plan zachowuje obecne działanie, a test 1 to utrwala.
- **Zysk jest głównie na przyszłość.** Dziś pominięte pole kosztuje zwykle dodatkową pełną kopię, a nie utratę danych.
- **Numery linii** dotyczą `4ef85f278`. Po aktualizacji tldraw trzeba je sprawdzić ponownie.

## References

- Ranking i dowody: `context/changes/refactor-opportunities/research.md`, sekcja K4
- Analiza wyjściowa (M4L3): `context/changes/board-save-flow/research.md`
- Wzorzec testu: `SW/src/mcpImageWrite.test.ts`, `SW/src/versionChainWrite.test.ts`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Test obecnego zachowania

#### Automated

- [ ] 1.1 Testy pakietu przechodzą przed zmianą
- [ ] 1.2 Nowy test przechodzi na niezmienionym kodzie
- [ ] 1.3 Usunięcie każdego przypisania i kasowania klucza daje czerwony test
- [ ] 1.4 Commit nie zmienia kodu produkcyjnego
- [ ] 1.6 Stan początkowy z prawdziwego konstruktora zgadza się z tabelą

#### Manual

- [ ] 1.5 Przypadki testu odpowiadają tabeli i nie utrwalają przypadkowych szczegółów

### Phase 2: Jedna metoda zerowania

#### Automated

- [ ] 2.1 Test przywracania przechodzi bez zmian w pliku testu
- [ ] 2.2 Wszystkie testy pakietu przechodzą
- [ ] 2.3 Typy się zgadzają
- [ ] 2.4 Lint przechodzi

#### Manual

- [ ] 2.5 W diffie widać tylko przeniesienie, a metoda działa wewnątrz kolejki

### Phase 3: Jeden obiekt z typem

#### Automated

- [ ] 3.1 Test przywracania przechodzi, a jego asercje się nie zmieniły
- [ ] 3.2 Wszystkie testy pakietu przechodzą
- [ ] 3.3 Typy się zgadzają
- [ ] 3.4 Próbne pole powoduje błąd typów w obu stanach
- [ ] 3.5 Stare nazwy pól znikają
- [ ] 3.6 Lint i rozmiar paczki przechodzą

#### Manual

- [ ] 3.7 Żadne miejsce nie podmienia całego obiektu, a diff zmienia tylko nazwy i położenie
- [ ] 3.8 Przywrócenie wersji i następna edycja działają w lokalnym tldraw.com
