---
title: "M4L5: warstwa oddzielająca aplikację od Supabase"
created: 2026-12-31
type: refactor-plan
---

# Warstwa oddzielająca aplikację od Supabase

> Zadanie z modułu 4, lekcji 5, krok 3. To plan, kod się nie zmienił.

**W skrócie:** najbardziej „przecieka” Supabase, ale umiarkowanie: zna go 12 plików po stronie serwera i żaden komponent wysyłany do przeglądarki. Wydzielenie warstwy uporządkuje kod, lecz **nie sprawi, że dostawcę da się łatwo wymienić**, bo połowa reguł działa w jego bazie.

## 1. Które zależności przeciekają

Policzono pliki w `src/` wyszukiwaniem `git grep -lF "<pakiet>" -- src`.

| Zależność                                                   | Pliki w `src/`                            | Warstwy                                       | Ocena                                                      |
| ----------------------------------------------------------- | ----------------------------------------- | --------------------------------------------- | ---------------------------------------------------------- |
| **Supabase** (`@supabase/…`)                                | 8 z importem i 4 używające go bez importu | typy globalne, middleware, trasy API, serwisy | **najgorszy przeciek**                                     |
| Zod (`astro/zod`)                                           | 5                                         | tylko serwisy                                 | w porządku: jedna warstwa, typy nie wychodzą do ekranu     |
| `lucide-react`                                              | 10                                        | tylko ekran                                   | w porządku: ikony należą do ekranu                         |
| `react-dom`                                                 | 5                                         | tylko ekran                                   | w porządku: to podstawa aplikacji, nie wymienna biblioteka |
| Radix, `clsx`, `tailwind-merge`, `class-variance-authority` | po 1                                      | tylko ekran                                   | już odizolowane                                            |

**Wybór: Supabase**, bo tylko on przechodzi przez kilka warstw.

**Dokumenty nie obiecują wymienności.** `context/foundation/infrastructure.md:17` zapisuje Supabase jako świadomy wybór. Nie ma więc rozjazdu między zamiarem a kodem, a to osłabia argument za dużą przebudową.

## 2. Kto dziś zna Supabase

**Importują pakiet (8):**

| Plik                                                           | Co z niego bierze                           |
| -------------------------------------------------------------- | ------------------------------------------- |
| `src/lib/supabase.ts:1`                                        | tworzenie klienta i ciasteczka sesji        |
| `src/env.d.ts:3-5`                                             | typ osoby i typ klienta dla całej aplikacji |
| `src/lib/services/tournaments.ts:1`                            | klient i typ błędu                          |
| `src/lib/services/participants.ts:1`                           | klient i typ błędu                          |
| `src/lib/services/matches.ts:1`                                | klient i typ błędu                          |
| `src/lib/services/results.ts:1`                                | klient i typ błędu                          |
| `src/lib/services/auth.ts:1`                                   | typ błędu logowania                         |
| `src/pages/api/tournaments/[id]/matches/[matchId]/result.ts:2` | tylko typ klienta                           |

**Używają jego funkcji bez importu (4):** `src/middleware.ts:15`, `src/pages/api/auth/signin.ts:26`, `src/pages/api/auth/signup.ts:26`, `src/pages/api/auth/signout.ts:7`.

**Tylko przekazują klienta dalej (7):** pięć tras w `src/pages/api/tournaments/` oraz `src/pages/dashboard.astro:12` i `src/pages/tournaments/[id].astro:26`.

### Co jest naprawdę słabe

1. **Trasy logowania rozmawiają z Supabase wprost.** Turnieje mają serwis, a logowanie nie.
2. **Powtórzona obsługa błędów.** Prawie ta sama funkcja `fail` jest w czterech serwisach (`src/lib/services/tournaments.ts:44`, `src/lib/services/participants.ts:66`, `src/lib/services/matches.ts:30`, `src/lib/services/results.ts:48`).
3. **Znajomość kodów i tekstów błędów bazy** jest w środku serwisu składu, np. `23505` albo fragment angielskiego komunikatu (`src/lib/services/participants.ts:73-78`).
4. **Cała aplikacja widzi pełny obiekt osoby z Supabase** (`src/env.d.ts:3`).

### Co jest w porządku

- **Przeglądarka nie dostaje Supabase.** W lokalnym buildzie z 30 grudnia w `dist/client` nie ma słów `supabase`, `PostgrestError` ani `GoTrue`.
- **Ekran dostaje dane aplikacji**, czyli `Tournament`, `Participant` i `Match` (`src/types.ts:1-26`). Nazwy kolumn zamienia zapytanie (`src/lib/services/matches.ts:12-13`).

## 3. Projekt

Supabase znają tylko pliki w `src/lib/supabase/`. Reszta używa dwóch wąskich interfejsów nazwanych językiem aplikacji:

```ts
interface Accounts {
  currentOrganizer(): Promise<Organizer | null>;
  signUp(credentials): Promise<AuthErrorCode | null>;
  signIn(credentials): Promise<AuthErrorCode | null>;
  signOut(): Promise<void>;
}

interface TournamentStore {
  list(): Promise<Tournament[]>;
  find(id): Promise<Tournament | null>;
  create(name): Promise<{ id: string }>;
  remove(id, confirmedName): Promise<StoreError | null>;
  // skład: listParticipants, addParticipant, renameParticipant, removeParticipant
  // mecze: start, listMatches, changeResult
}
```

- **`Organizer`** ma tylko to, czego używa aplikacja, zamiast całego obiektu osoby z Supabase.
- **`StoreError`** to nazwy z aplikacji, np. `duplicate` albo `not-found`. Kody bazy zna wyłącznie adapter.
- **Middleware** tworzy oba obiekty raz na żądanie i wkłada je do `Astro.locals` zamiast klienta. Jeden klient na żądanie jest ważny, bo drugi odświeżałby wygasłą sesję tym samym jednorazowym tokenem (`src/middleware.ts:8`).

## 4. Przed i po

| Dziś                                              | Po zmianie                                            |
| ------------------------------------------------- | ----------------------------------------------------- |
| 12 plików zna Supabase                            | tylko pliki w `src/lib/supabase/`                     |
| `supabase.auth.signInWithPassword` w trasie       | `accounts.signIn`                                     |
| cztery funkcje `fail`                             | jedna w adapterze                                     |
| `locals.supabase`, `locals.user` z typem Supabase | `locals.store`, `locals.accounts`, `locals.organizer` |

**Sprawdzian:** oba wyszukiwania mają zwracać wyłącznie pliki z `src/lib/supabase/`:

```bash
git grep -lF "@supabase/" -- src
git grep -lE "supabase\.auth|\.rpc\(|PostgrestError|SupabaseClient" -- src
```

## 5. Czego ta warstwa nie da

**Wymiana Supabase nadal nie byłaby zmianą jednego pliku.** Poza adapterem zostają:

- **reguły w bazie:** pięć migracji, w tym izolacja kont oparta na funkcji Supabase `auth.uid()` (np. `supabase/migrations/20261223150434_create_tournaments.sql:17`),
- **konta i hasła** przechowywane przez Supabase,
- **CI i testy bazy**, które korzystają z lokalnego Supabase.

Przeniesienie izolacji do adaptera zrobiłoby kod bardziej wymiennym, ale mniej bezpiecznym. Zasady projektu wymagają izolacji w bazie, więc plan jej nie rusza.

## 6. Plan faz

| Faza | Co powstaje                                                    | Tryb      | Sprawdzenie                                                        |
| ---- | -------------------------------------------------------------- | --------- | ------------------------------------------------------------------ |
| 1    | `Accounts`: logowanie, rejestracja, wylogowanie, bieżąca osoba | implement | istniejące testy przeglądarki i smoke przechodzą bez zmian         |
| 2    | jedna obsługa błędów bazy zamiast czterech                     | TDD       | test: kod `23505` daje `duplicate`, a nieznany błąd jest zgłaszany |
| 3    | `TournamentStore` i usunięcie klienta z `Astro.locals`         | implement | oba wyszukiwania z sekcji 4, pełne testy                           |

Każda faza to osobny commit i można skończyć po dowolnej z nich.

## 7. Czy warto to robić teraz

**Przemawia za:** porządek w logowaniu, mniej powtórzeń i jedno miejsce na zmiany po aktualizacji biblioteki.

**Przemawia przeciw:** nie ma planu zmiany dostawcy, ekran jest już odizolowany, a faza 3 dotyka prawie wszystkich tras bez nowej funkcji dla organizatora.

**Propozycja agenta:** fazy 1 i 2 przy najbliższej okazji, fazy 3 nie robić, dopóki nie pojawi się powód, np. zmiana dostawcy.

**Decyzja właściciela (2026-12-31):** nic nie zmieniać. „W tej wersji aplikacji logowanie służy jedynie ograniczeniom oraz organizacji turnieju”, czyli obsłudze turnieju na kilku urządzeniach i uporządkowaniu wpisywania wyników.

**Pomysł na później, bez decyzji:** login zamiast adresu e-mail, bo aplikacja nie wysyła powiadomień i nie ma resetu hasła.

## Czego nie sprawdzono

- Build przeglądarki pochodzi z 30 grudnia, sprzed ostatniej zmiany strony głównej. Nowego nie tworzono.
- Interfejsy to szkic. Nie sprawdzono ich typów.
