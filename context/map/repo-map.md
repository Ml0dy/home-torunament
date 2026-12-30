# Mapa projektu: tldraw

> Ścieżki dotyczą repozytorium [tldraw/tldraw](https://github.com/tldraw/tldraw), a nie projektu, w którym leży ten plik. Mapa tej aplikacji: `home-tournament/repo-map.md`.

Dla osoby lub agenta, który pierwszy raz wchodzi w to repozytorium. Stan: commit `4ef85f27` z 2026-12-11, mapa z 2026-12-30. Dowody: `artifact-1-territory.md`, `artifact-2-structure.md`, `artifact-3-contributors.md`.

## 1. TL;DR

tldraw to nieskończona tablica do rysowania. W jednym repozytorium są dwa produkty: **SDK** dla programistów (`packages/`) i **aplikacja tldraw.com** z serwerem (`apps/dotcom/`), która z tego SDK korzysta. Pakiety zależą od siebie w jedną stronę, bez cykli między nimi. Praca przesuwa się w stronę tldraw.com: rosną zapis tablic, sterowanie tablicą przez agentów (MCP), komentarze i biblioteki. Największej ostrożności wymagają zapis tablic na serwerze i klasa `Editor`. Wysoki udział poprawek w SDK to w dużej części jedna kampania przeglądu kodu, a nie stałe psucie się.

```mermaid
flowchart TD
  subgraph APP["tldraw.com: apps/dotcom"]
    CL["client<br/>ekrany"]
    SW["sync-worker<br/>zapis, komentarze, MCP"]
  end
  DS["dotcom-shared<br/>wspólne reguły zapisu"]
  TL["tldraw<br/>kształty, narzędzia, interfejs"]
  SC["sync-core<br/>synchronizacja"]
  ED["editor<br/>rdzeń"]
  SCH["tlschema<br/>model danych"]
  ST["store, state<br/>dane i reaktywność"]
  CL --> TL
  CL --> DS
  SW --> DS
  SW --> SC
  TL --> ED
  ED --> SCH
  SC --> SCH
  SCH --> ST
  CL -. "WebSocket" .-> SW
```

Linia przerywana to powiązanie, którego nie ma w grafie importów.

## 2. Teren

| Obszar                         | Rola        | Głębokość | Aktywność                  | Gdzie                                               |
| ------------------------------ | ----------- | --------- | -------------------------- | --------------------------------------------------- |
| rdzeń edytora                  | rdzeń       | głęboki   | stała                      | `packages/editor`                                   |
| kształty, narzędzia, interfejs | rdzeń       | głęboki   | stała                      | `packages/tldraw`                                   |
| model danych i migracje        | rdzeń       | głęboki   | kampania latem             | `packages/tlschema`, `packages/store`               |
| silnik synchronizacji          | rdzeń       | głęboki   | kampania latem, dziś cicho | `packages/sync-core`                                |
| zapis tablic na tldraw.com     | rdzeń       | głęboki   | rosnąca                    | `apps/dotcom/sync-worker`, `packages/dotcom-shared` |
| miniatury i MCP                | wspierający | głęboki   | nowy, od 3. kwartału       | `apps/dotcom/sync-worker/src/routes/tla`            |
| komentarze, biblioteki         | wspierający | głęboki   | nowe                       | `packages/commenting`, `packages/libraries`         |
| przykłady, dokumentacja        | peryferia   | płytkie   | bardzo aktywne             | `apps/examples`, `apps/docs`                        |
| szablony, VS Code              | peryferia   | płytkie   | mała                       | `templates`, `apps/vscode`                          |

**Gdzie katalogi mylą:** `apps/dotcom` to nie jedna aplikacja, lecz klient i kilka serwerów. Wspólne reguły zapisu leżą poza nim, w `packages/dotcom-shared`. Z kolei `packages/collaboration` ma 13 linii, a właściwa współpraca jest w `sync-core`.

## 3. Realne powiązania

| Co                                                    | Skąd to wiadomo                                            | Koszt zmiany                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------- |
| serwer, ekrany i `dotcom-shared`                      | graf (113 importów) i historia (39–51% wspólnych commitów) | jedna funkcja zwykle dotyka trzech miejsc                         |
| reguły zapisu w `mutators.ts` u klienta i na serwerze | czytanie importów                                          | stary klient może działać z nowym serwerem                        |
| `Editor.ts` ↔ 15 innych obszarów                      | historia i graf                                            | zmiana metody publicznej dotyka SDK, aplikacji i obcych projektów |
| `types.ts` i `wrangler.toml` serwera                  | historia (39 wspólnych commitów)                           | ręczne dopisanie ustawienia w obu, tanie, ale łatwe do pominięcia |
| klient i pokój synchronizacji                         | wspólny protokół, poza grafem                              | trzeba zachować zgodność ze starszymi wersjami                    |
| raporty API i `locales-compiled`                      | pliki generowane                                           | tani: powstają przez regenerację                                  |

Między pakietami nie ma cykli. Narzędzie pokazuje duże cykle wewnątrz `editor`, `tldraw` i `tlschema`, ale trzy sprawdzone pętle tworzą same typy.

## 4. Strefy ryzyka

„Ryzyko” znaczy: błąd dużo kosztuje. Nie znaczy, że coś jest dziś zepsute.

1. **Zapis i współpraca na tldraw.com.** Błąd może zgubić czyjąś tablicę.
   - Sygnały: `TLFileDurableObject.ts` ma 4226 linii i obsługuje połączenia, zapis, historię wersji, komentarze i MCP; poprawki w 10 z 12 miesięcy; połowa zmian dotyka też reszty serwera.
   - Gdzie: `apps/dotcom/sync-worker/src/TLFileDurableObject.ts`, `packages/dotcom-shared/src/mutators.ts`, `apps/dotcom/client/src/tla/app/TldrawApp.ts`.
   - Dziś: aktualne. 14 poprawek od października.
2. **Rdzeń edytora.** Prawie każda funkcja przechodzi przez jedną klasę.
   - Sygnały: 12 084 linie; 137 commitów w roku, najwięcej w repo; zależy od niej 50 plików, a przez publiczne API także obce projekty.
   - Gdzie: `packages/editor/src/lib/editor/Editor.ts`.
   - Dziś: aktualne jako zasięg skutków. Liczba poprawek spadła po lecie.
3. **Sterowanie tablicą przez agentów (MCP) i miniatury.** Nowe wejście z zewnątrz, które potrafi zmieniać tablice.
   - Sygnały: od zera do 92 commitów w pół roku; wycofane sprawdzanie, dla którego serwera wydano token (`#10977`); 82% zmian dotyka też reszty serwera.
   - Gdzie: `apps/dotcom/sync-worker/src/routes/tla/mcpServer.ts`, `apps/dotcom/sync-worker/src/routes/tla/boardTools.ts`, `apps/dotcom/sync-worker/src/utils/tla/mcpMutators.ts`.
   - Dziś: aktualne. Poprawki są świeże, z listopada i grudnia.
4. **Silnik synchronizacji SDK.** Zerwane połączenie w złym momencie może oznaczać utratę zmian.
   - Sygnały: otwarte zgłoszenie `#10679` o zmianach z ukrytej karty; poprawki dotyczą głównie ponownego łączenia i kolejności zdarzeń; korzystają z niego i SDK, i tldraw.com.
   - Gdzie: `packages/sync-core/src/lib/TLSyncClient.ts`, `packages/sync-core/src/lib/TLSyncRoom.ts`.
   - Dziś: do sprawdzenia. Kod wysyła już zmiany przy zamykaniu karty (`#11914`), ale zgłoszenie jest nadal otwarte.
5. **Model danych i migracje.** Zapisane tablice muszą się otwierać po latach.
   - Sygnały: kontrakt importowany przez 119 plików; dane użytkowników są już zapisane w starych wersjach.
   - Gdzie: `packages/tlschema/src/createTLSchema.ts`, `packages/tlschema/src/store-migrations.ts`, `packages/store/src/lib/migrate.ts`.
   - Dziś: aktualne jako zasięg skutków. Od października tylko 2 poprawki.

**Wygląda groźnie, ale nie jest:**

- **Zaznaczanie, 63% poprawek:** 34 z 59 to jedna kampania z sierpnia i września. Od października było ich 9.
- **Cykle w `tlschema`, `store` i `sync-core`:** sprawdzone przykłady to importy typów, które znikają po kompilacji.
- **`index.ts` w pakietach:** setki zależności wynikają z tego, że to lista eksportów.
- **Dokumentacja i przykłady na szczycie aktywności:** praca redakcyjna o małym zasięgu.
- **Wdrożenie i CI, 29% poprawek:** w tym obszarze metoda prób i błędów jest normalna.
- **`locales-compiled/en.json`, 54 commity:** plik generowany.

## 5. Kogo zapytać

| Strefa                | Osoby                                               |
| --------------------- | --------------------------------------------------- |
| zapis na tldraw.com   | Mitja Bezenšek (baza i zapis), Niall D (replikacja) |
| rdzeń edytora         | Steve Ruiz (całość), Mime Čuvalo (licencja, linki)  |
| MCP i miniatury       | Max Drake (narzędzia MCP), Niall D (renderowanie)   |
| silnik synchronizacji | Steve Ruiz, Mime Čuvalo                             |
| model danych          | Steve Ruiz, Jessica Claire Edwards (biblioteki)     |

To kandydaci z historii commitów, a nie formalni właściciele.

## 6. Pierwszy dzień

1. `AGENTS.md`: polecenia i podział na pakiety.
2. `packages/tlschema/src/records/TLShape.ts`: czym jest kształt.
3. `packages/store/src/lib/Store.ts`: gdzie żyją dane i jak powiadamiają o zmianach.
4. `packages/editor/src/lib/editor/Editor.ts`: nie czytaj całości, przejrzyj listę metod.
5. `packages/tldraw/src/lib/tools/SelectTool/childStates/Idle.ts`: jak narzędzie reaguje na użytkownika.
6. `packages/sync-core/src/lib/TLSyncRoom.ts`: jak łączą się zmiany kilku osób.
7. `packages/dotcom-shared/src/mutators.ts`: co wolno zapisać na tldraw.com.
8. `apps/dotcom/README.md`: z czego składa się serwer.

## 7. Ograniczenia

- **Okno:** jeden rok. Starsze decyzje i ich autorzy są poza mapą.
- **Metoda:** historia Gita, statyczny graf importów, tytuły commitów i zgłoszeń. Kodu aplikacji nie uruchamiano i nie czytano w całości.
- **Bez grafu:** `apps/docs`, `apps/examples`, `apps/vscode`, `templates`. Powiązania w tych miejscach są niewiadome, a nie nieobecne.

**Niewiadome do sprawdzenia:**

- Czy `#11914` w pełni rozwiązuje utratę zmian z ukrytej karty (`#10679`)?
- Czy w dużych grupach w `editor` i `tldraw` jest cykl działający w runtime?
- Jak serwer tldraw.com traktuje klientów ze starszą wersją reguł zapisu?
- Czy sprawdzanie odbiorcy tokenu MCP wróci? Wycofano je (`#10977`), bo blokowało ChatGPT, a opis PR-a nie podaje niczego w zamian.

**Następny krok (Deep Focus):** strefa 1, przepływ „zmiana na tablicy → zapis na serwerze”. Ma najwięcej potwierdzonych, aktualnych sygnałów.
