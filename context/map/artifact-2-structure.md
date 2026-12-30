# Struktura: co od czego zależy

Raport roboczy do `repo-map.md`. Repozytorium: `tldraw/tldraw`, commit `4ef85f27`.

**Źródło:** `dependency-cruiser` 18.9.1 na `packages`, `apps/dotcom`, `apps/mcp-app` i `apps/bemo-worker`, bez testów. Uruchomiony spoza repo, bez instalowania jego zależności; nazwy pakietów wskazano na ich kod źródłowy. Wynik: 1725 plików, 7300 zależności.

## Najważniejsze obserwacje

1. **Między pakietami nie ma cykli.** Kierunek jest czytelny: narzędzia → stan i dane → rdzeń edytora → pełny edytor → aplikacje.
2. **Duże cykle wewnątrz pakietów to w części fałszywy alarm.** Narzędzie znalazło grupy po 67 plików w `editor`, 66 w `tldraw` i 33 w `tlschema`, ale trzy sprawdzone pętle tworzą same typy.
3. **`Editor.ts` jest centrum w obie strony:** 50 plików zależy od niego, on zależy od 72. Ma 12 084 linie.
4. **`TLFileDurableObject.ts` skupia serwer tablicy:** 49 zależności i 4226 linii, a importują go tylko 3 pliki.

## Warstwy

| Skąd → dokąd                                     | Importy | Odczyt                                                     |
| ------------------------------------------------ | ------- | ---------------------------------------------------------- |
| `packages/tldraw` → `packages/editor`            | 313     | pełny edytor stoi na rdzeniu                               |
| `apps/dotcom/client` → `packages/tldraw`         | 170     | aplikacja używa publicznego SDK                            |
| `packages/editor` → `packages/tlschema`          | 75      | rdzeń zna model danych                                     |
| `apps/dotcom/sync-worker` → `dotcom-shared`      | 61      | wspólny kontrakt serwera                                   |
| `apps/dotcom/client` → `dotcom-shared`           | 52      | ten sam kontrakt po stronie klienta                        |
| `apps/dotcom/sync-worker` → `packages/sync-core` | 28      | serwer używa silnika z SDK                                 |
| `apps/dotcom/client` → `apps/examples`           | 2       | zaskakujące, ale tylko strony pomocnicze (`perf`, `dev-…`) |

Odwrotnego importu, z pakietu do aplikacji, narzędzie nie znalazło.

## Centra grafu

| Plik                                                 | Ca  | Ce  | Odczyt                                |
| ---------------------------------------------------- | --- | --- | ------------------------------------- |
| `packages/editor/src/index.ts`                       | 318 | 147 | publiczne API rdzenia                 |
| `packages/tldraw/src/index.ts`                       | 309 | 226 | publiczne API całego SDK              |
| `packages/utils/src/index.ts`                        | 197 | 34  | wspólne narzędzia                     |
| `packages/tlschema/src/index.ts`                     | 119 | 64  | kontrakt danych                       |
| `packages/dotcom-shared/src/index.ts`                | 117 | 14  | kontrakt klienta i serwera tldraw.com |
| `packages/editor/src/lib/editor/Editor.ts`           | 50  | 72  | główny obiekt edytora                 |
| `apps/dotcom/sync-worker/src/TLFileDurableObject.ts` | 3   | 49  | serwer jednej tablicy                 |

Ca: ile plików zależy od modułu. Ce: od ilu zależy on sam. Pliki `index.ts` zbierają eksporty, więc ich wysokie liczby wynikają z budowy pakietu.

## Cykle

Narzędzie liczy import typu bez słowa `type` jak zwykły import, więc jego liczby to górna granica. Trzy przykładowe pętle sprawdzono w kodzie:

| Pętla                                                  | Co ją zamyka                | Wniosek                        |
| ------------------------------------------------------ | --------------------------- | ------------------------------ |
| `tlschema`: `createTLSchema.ts` ↔ `records/TLShape.ts` | interfejs `SchemaPropsInfo` | same typy, znika po kompilacji |
| `sync-core`: `TLSyncRoom.ts` ↔ `TLSyncStorage.ts`      | interfejs `RoomSnapshot`    | same typy, znika po kompilacji |
| `store`: `Store.ts` ↔ `StoreQueries.ts`                | typ `CollectionDiff`        | same typy, znika po kompilacji |

Dużych grup w `editor` i `tldraw` nie sprawdzano. Do potwierdzenia, czy zostaje w nich jakiś cykl działający w runtime.

## Ryzyka testowe

- **Testy jednostkowe wystarczą:** `utils`, `validate`, `state`, `store`. Mają mało zależności i własne testy.
- **Lepszy test całego edytora:** narzędzia i kształty w `packages/tldraw`. Prawie wszystko przechodzi przez `Editor`.
- **Test integracyjny:** `TLFileDurableObject.ts` łączy WebSocket, bazę, magazyn plików i kolejki.
- **Test w przeglądarce:** współpraca dwóch osób, utrata połączenia, zamknięcie karty.

## Czego graf nie widzi

- Kolejek, Durable Objects i powiązań z `wrangler.toml`.
- Flag funkcji (`featureFlags.ts`), które włączają części aplikacji na produkcji.
- Reguł zapisu w `dotcom-shared/src/mutators.ts` uruchamianych u klienta i na serwerze.
- Wymiany komunikatów między `TLSyncClient.ts` i `TLSyncRoom.ts`, w tym zgodności ze starszymi klientami.
- Rozszerzeń pisanych przez użytkowników SDK. To poza grafem, a zmiana publicznego API je dotyka.

`apps/docs`, `apps/examples`, `apps/vscode` i `templates` nie były objęte grafem: tam powiązania są niewiadome.
