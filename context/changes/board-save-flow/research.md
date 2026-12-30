---
date: 2026-12-30T11:17:47+01:00
researcher: Claude Code z trzema podagentami (przepływ, testy, zasięg zmiany)
git_commit: 4ef85f27
branch: main
repository: tldraw/tldraw
topic: "Jak zmiana na tablicy tldraw.com trafia do trwałego zapisu i do drugiej osoby"
tags: [research, m4l3, tldraw, sync-core, sync-worker, zapis]
status: complete
last_updated: 2026-12-30
last_updated_by: Claude Code
---

# M4L3: zapis zmiany na tablicy tldraw.com

> Zadanie z modułu 4, lekcji 3. Ścieżki dotyczą repozytorium [tldraw/tldraw](https://github.com/tldraw/tldraw), commit `4ef85f27`, a nie projektu, w którym leży ten plik. Cel wybrano z mapy: `context/map/repo-map.md`, strefa ryzyka 1.

**Pytanie:** co dzieje się ze zmianą od ruchu w przeglądarce do trwałego zapisu i jak wraca do drugiej osoby?

**Oznaczenia:** **[D]** dowód z kodu lub historii, **[W]** wniosek z dowodów, **[?]** niewiadoma. Zdania bez oznaczenia przy ścieżce `plik:linia` to dowody.

**Metoda:** czytanie kodu, historia Gita, `ast-grep` i `grep`. Aplikacji ani testów nie uruchamiano i pokrycia testami nie zmierzono.

**Skróty:** `SC` = `packages/sync-core/src/lib`, `SW` = `apps/dotcom/sync-worker/src`, `DO` = `SW/TLFileDurableObject.ts` (serwer jednej tablicy).

## Najważniejsze wnioski

1. **Do potwierdzenia przez serwer zmiana istnieje tylko w pamięci karty.** Zamknięcie karty bez internetu ją gubi.
2. **Źródłem prawdy jest baza SQLite tablicy, a nie magazyn plików R2.** R2 to kopia zapasowa, opóźniona zwykle do 8 sekund.
3. **Protokół jest dobrze przetestowany, a zapis na produkcyjnym serwerze prawie wcale.** Żaden test jednostkowy nie tworzy prawdziwego `TLFileDurableObject`.
4. **Najcichszy dług to błąd odczytu bazy potraktowany jak pusta baza.** Może nadpisać nowsze dane starszą kopią.

## Przegląd funkcji

### Przepływ

```mermaid
sequenceDiagram
  participant A as Karta autora
  participant S as Serwer tablicy
  participant Q as SQLite tablicy
  participant B as Druga osoba
  participant R as Kopia w R2
  A->>A: zmiana widoczna od razu (tylko w pamięci)
  A->>S: push, 1 lub 30 razy na sekundę
  S->>S: uprawnienia, wersja, sprawdzenie rekordów
  S->>Q: jedna transakcja
  Note over Q: od teraz źródło prawdy
  S-->>A: przyjęte, odrzucone albo zmienione
  S-->>B: patch ze zmianą
  S->>R: cała tablica, najczęściej co 8 s
  Note over A,R: ponowne otwarcie
  A->>S: connect z ostatnim znanym zegarem
  alt baza istnieje
    S->>Q: odczyt różnicy
  else baza pusta
    S->>R: wczytanie kopii i zapis do SQLite
  end
  S-->>A: różnica albo cała tablica
```

### Krok po kroku

1. **Połączenie.** `TlaFileSyncHost.tsx:136` (w `apps/dotcom/client/src/tla/components/TlaEditor`) uruchamia synchronizację. Serwer sprawdza sesję, plik, limity i rolę (`DO:1072-1320`).
2. **Zmiana u autora.** Ekran aktualizuje się od razu. Zmiana trafia do `speculativeChanges`, a gdy jest połączenie, także do kolejki wysyłki (`SC/TLSyncClient.ts:960-972`).
3. **Wysyłka.** Raz na sekundę, gdy autor jest sam, i 30 razy na sekundę, gdy są inni (`SC/TLSyncClient.ts:47`, `:50`). Duże wiadomości są dzielone na części.
4. **Sprawdzenie i zapis.** Cała praca dzieje się w `handlePushRequest` (`SC/TLSyncRoom.ts:1239-1696`). Najpierw przygotowuje wszystkie zmiany, potem zapisuje je razem w jednej transakcji (`:1602`).
5. **Odpowiedź autorowi** (`SC/TLSyncRoom.ts:1621-1659`): `commit` (przyjęte bez zmian), `discard` (nic nie zapisano) albo `rebaseWithDiff` (zapisano inaczej). Klient cofa swoje zmiany, nakłada dane serwera i ponawia resztę.
6. **Druga osoba** dostaje `patch` z tym, co naprawdę zapisano (`SC/TLSyncRoom.ts:1660-1678`).
7. **Kopia zapasowa.** Zmiana w bazie uruchamia `persistToDatabase` (`DO:1448`, `DO:2218`). Cała tablica trafia do R2, a potem powstaje wpis w historii wersji (`DO:2372-2398`).
8. **Ponowne otwarcie.** Jeśli baza SQLite istnieje, serwer w ogóle nie zagląda do R2 (`DO:323-325`).

Cienkie warstwy bez własnej logiki to przekazanie żądania w `worker.ts`, `webSocketMessage` w `DO` i adapter SQLite. Prawdziwa praca jest w `TLSyncClient`, `TLSyncRoom` i `persistToDatabase`.

### Gdzie jest prawda

| Moment                    | Gdzie jest zmiana   | Co ją gubi                     |
| ------------------------- | ------------------- | ------------------------------ |
| widoczna, niepotwierdzona | pamięć karty autora | zamknięcie lub awaria karty    |
| po transakcji             | SQLite tablicy      | utrata lub zły odczyt tej bazy |
| do 8 sekund później       | SQLite i kopia w R2 | wymaga utraty obu              |

Rysunku nie ma w Postgresie. Są tam plik, uprawnienia i komentarze.

### Kto sprawdza dane

- **Uprawnienia:** serwer. Zmiany od osoby z samym podglądem są po cichu pomijane, a klient dostaje `discard` (`SC/TLSyncRoom.ts:1455-1457`).
- **Wersja:** serwer przyjmuje protokół 8 oraz starsze 5–7 (`SC/TLSyncRoom.ts:1104-1125`). Inne wersje i niezgodny schemat danych odrzuca.
- **Rekordy:** serwer sprawdza każdy rekord. Jeden błędny odrzuca całą paczkę i kończy sesję (`SC/recordDiff.ts:17-31`, `SC/TLSyncRoom.ts:974-976`).

## Dług techniczny

Kolejność według skutku i siły dowodów.

### 1. Błąd odczytu bazy wygląda jak pusta baza

- **Dowód:** `hasBeenInitialized` zwraca `false` po każdym błędzie SQL (`SC/SQLiteSyncStorage.ts:244-246`). Serwer wczytuje wtedy kopię z R2 i tworzy z niej bazę (`DO:323-338`), a konstruktor najpierw kasuje tabele (`SC/SQLiteSyncStorage.ts:397-401`).
- **Skutek [W]:** chwilowy błąd odczytu mógłby cofnąć tablicę do starszej kopii. Potwierdzone zmiany, których nie było w R2, zniknęłyby.
- **Testy:** sprawdzają pustą i gotową bazę (`SQLiteSyncStorage.test.ts:155`, `:162`), a błędu odczytu nie.
- **[?]** Czy taki błąd zdarza się na produkcji.

### 2. Zmiany bez internetu żyją tylko w pamięci karty

- **Dowód:** wysyłka przy ukryciu i zamknięciu karty nic nie robi bez połączenia (`SC/TLSyncClient.ts:937`). Synchronizacja plików nie ma lokalnej kopii, a obsługa `beforeunload` nie ostrzega o niezapisanych zmianach.
- **Skutek [W]:** kto rysuje bez internetu i zamknie kartę, traci pracę. Przy krótkiej przerwie bez zamykania karty zmiany są zachowane i wysłane ponownie.
- **Połączone ryzyko:** po długiej przerwie wszystko idzie jedną paczką. Jeden błędny rekord albo rozmiar ponad 16 mln znaków kończy sesję błędem (`SC/ClientWebSocketAdapter.ts:297-305`).

### 3. Nieudana kopia zapasowa jest niewidoczna dla użytkownika

- **Dowód:** serwer ponawia zapis do 100 razy co 2 sekundy, a po 10 nieudanych próbach wysyła `persistence_bad` (`DO:2221-2226`, `DO:4217-4218`). Klient zapisuje ten komunikat tylko w statystykach (`TlaFileSyncHost.tsx:153`).
- **Skutek [W]:** sama tablica jest bezpieczna w SQLite. Starsza może być kopia zapasowa i historia wersji. Publikowanie jest zabezpieczone: czeka na udany zapis albo zgłasza błąd (`SW/utils/publishSnapshots.ts:16`).

### 4. Testy omijają prawdziwy serwer

- **Dowód:** `ast-grep` i `grep` nie znajdują żadnego `new TLFileDurableObject`. Dwa testy używają obiektu bez konstruktora i z podstawioną bazą. Żaden plik testowy nie łączy pokoju (`TLSyncRoom`, `TLSocketRoom`) z bazą SQLite, choć na produkcji działają zawsze razem (`DO:324`, `DO:449`).
- **Bez znalezionego testu:** ponawianie i błąd kopii, wysyłka dużej tablicy w częściach, błąd wczytania, przywracanie wersji, wybudzenie serwera, wyjście ostatniej osoby.
- **Po stronie klienta:** nie znaleziono testu dla błędu przy ponownym nakładaniu zmian, który je porzuca (`SC/TLSyncClient.ts:1074-1078`).
- **Co jest:** testy w przeglądarce obejmują kilka zwykłych ścieżek na całym środowisku. Jeden z nich czeka na zapis stałą sekundę, bo aplikacja nie pokazuje, kiedy zapis się skończył.

### 5. Jedna klasa robi prawie wszystko

- **Dowód:** `TLFileDurableObject` ma 96 metod, 47 pól i 4226 linii. Obsługuje m.in. połączenia, zapis, wczytywanie, przywracanie wersji, komentarze, pliki graficzne i MCP.
- **Złożoność i częstość zmian razem:**

| Plik                     | Linie | Rozgałęzienia | Commity w roku |
| ------------------------ | ----- | ------------- | -------------- |
| `TLFileDurableObject.ts` | 4226  | 474           | 63             |
| `TLSyncRoom.ts`          | 1741  | 214           | 14             |
| `TLSyncClient.ts`        | 1088  | 106           | 9              |
| `TLSocketRoom.ts`        | 1202  | 60            | 8              |
| `SQLiteSyncStorage.ts`   | 749   | 59            | 4              |

- **Zastrzeżenie:** 19 z 63 commitów tej klasy ma w tytule komentarze, MCP, miniatury lub biblioteki. Nie cały ruch dotyczy zapisu.

### 6. Ciche uzgodnienia, których nic nie pilnuje

| Rodzaj         | Co musi się zgadzać                                                          | Gdzie                                                                      |
| -------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| kolejność      | przy przywracaniu wersji trzeba razem wyzerować 6 pól i jeden zapisany klucz | `DO:954-966`, pilnuje tylko komentarz                                      |
| znaczenie      | lista typów rekordów u klienta i na serwerze; niezgodność odrzuca sesję      | `apps/dotcom/client/src/utils/fileSchemaRecords.ts`, `SW/fileSchema.ts`    |
| znaczenie      | brak pola `objectAccess` raz znaczy zapis, a po wybudzeniu sesji odczyt      | `SC/TLSyncClient.ts:842`, `SC/TLSyncRoom.ts:765`, `SC/TLSocketRoom.ts:680` |
| dokładny tekst | automatyczna odpowiedź działa tylko dla identycznego `{"type":"ping"}`       | `DO:650`, `SC/TLSyncClient.ts:648`                                         |
| znaczenie      | format kopii w R2 nie ma numeru wersji i przy wczytaniu nie jest sprawdzany  | `DO:1000`, `DO:1808`                                                       |

## Zasięg zmiany

- **Kontrakt publiczny:** `TLSocketRoom`, `RoomSnapshot`, `TLSyncClient` i obie klasy zapisu należą do SDK. Zmiana dotyka obcych projektów.
- **Kto tworzy pokój poza testami:** 5 miejsc, czyli tldraw.com, serwer demo (`apps/bemo-worker`) i 3 szablony.
- **Kto zna kształt tablicy:** 26 plików serwera używa typu `RoomSnapshot`.
- **Historia:** w zwykłych commitach serwer i silnik zmieniły się razem raz (`f790b44c`). Wyjątkiem było wprowadzenie komentarzy, które przecięło wszystkie warstwy.
- **Protokół:** plik `protocol.ts` nie zmieniał się w zwykłych commitach. To stabilny kontrakt, a nie mało ważny plik.

**Wygląda groźnie, ale jest tanie:**

- `types.ts` i `wrangler.toml` (39 wspólnych commitów): dopisywanie ustawień, poza logiką zapisu.
- Publiczne API: zmiany pokazuje raport API sprawdzany w CI.
- Dwie klasy zapisu: pilnuje ich wspólny zestaw testów `storageContractSuite.ts`.
- Format historii wersji: pilnuje go test z zapisanym wzorcem danych.

## Weryfikacja `ast-grep`

Wersja 0.51.4. Każde zero sprawdzono też przez `grep`.

| Twierdzenie                                                | Wynik         | Szczegóły                                                                                     |
| ---------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------- |
| `persistToDatabase` ma 3 wywołania                         | potwierdzone  | `DO:483`, `DO:1449`, `DO:3471`                                                                |
| testy nie tworzą `TLFileDurableObject`                     | potwierdzone  | 0 w obu narzędziach; obejście w `mcpImageWrite.test.ts:48` i `recordVetoTelemetry.test.ts:25` |
| testy nie łączą pokoju z SQLite                            | potwierdzone  | 0 plików testowych z obiema nazwami                                                           |
| zmiany zapisuje tylko `handlePushRequest`                  | doprecyzowane | jedno wywołanie, `TLSyncRoom.ts:962`; przywracanie wersji zapisuje inną drogą (`DO:1002`)     |
| ostrzeżenie `persistence_bad` nie ma obsługi w interfejsie | potwierdzone  | jedna wysyłka, `DO:2224`; u klienta tylko ogólne `trackEvent`                                 |
| są 2 klasy zapisu                                          | doprecyzowane | 2 produkcyjne i 1 w teście (`TLSyncRoom.test.ts:1852`)                                        |
| wysyłka przy zamykaniu ma 3 wejścia                        | potwierdzone  | `TLSyncClient.ts:581`, `:583`, `:919`                                                         |
| klasa serwera ma „około 96” metod i 47 pól                 | potwierdzone  | dokładnie 96 i 47                                                                             |
| `RoomSnapshot` w „około 27” plikach serwera                | doprecyzowane | 26 plików bez testów                                                                          |
| `ping` jako stały tekst tylko w jednym miejscu             | obalone       | 2 miejsca: `DO:650` i `templates/sync-cloudflare/worker/TldrawDurableObject.ts:50`            |
| `TlaEditor.tsx` uruchamia synchronizację                   | obalone       | robi to `TlaFileSyncHost.tsx:136`                                                             |

## Co poprawia mapę z M4L2

- **`#11914` a utrata zmian z ukrytej karty:** poprawka działa, gdy jest połączenie. Praca bez internetu nadal jest niechroniona.
- **Starsi klienci:** serwer przyjmuje protokół 5–7 i wysyła im dane w starszej postaci. Pozostałych odrzuca.
- **Liczba commitów:** mapa podaje 67 dla klasy serwera, tutaj jest 63, bo pominięto commity obejmujące ponad 60 plików.

## Niewiadome

- Jak często na produkcji zdarzają się opisane utraty, błędy SQLite i odrzucone paczki.
- Co gwarantuje Cloudflare przy awarii: czy potwierdzenie może wyjść przed trwałym zapisem na dysku.
- Czy połączenie może przetrwać restart serwera bez zapisanej sesji. Wtedy zmiany byłyby pomijane bez błędu (`SC/TLSocketRoom.ts:505-509`).
- Jaki odsetek kodu naprawdę wykonują testy.

**Nie czytano:** wysyłki komentarzy, plików graficznych, starych typów tablic i większości treści testów silnika.

## Wejście do M4L4

Najmocniejsi kandydaci do planu refaktoryzacji to punkt 1 (mały i dobrze określony) oraz wydzielenie kopii zapasowej z punktu 5 razem z testami z punktu 4. To wskazanie miejsc, a nie projekt zmiany.
