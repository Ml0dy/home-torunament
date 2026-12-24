# Szaro-zielony wygląd panelu — Implementation Plan

## Overview

Panel, górny pasek i baner przechodzą z granatowo-fioletowego stylu startera na szaro-zielone tokeny z `context/foundation/design.md`, z czcionkami Barlow. Powstają wspólne komponenty (przycisk, pole, karta), z których skorzystają S-02 i S-07, oraz reguła ESLint, która blokuje kolory wpisane na sztywno.

## Current State Analysis

- `src/styles/global.css` ma pełny zestaw tokenów shadcn, ale poza `src/components/ui/button.tsx` nie używa ich żadna strona ani komponent.
- `src/pages/dashboard.astro` ma 11 linii z literałami kolorów, `src/components/Topbar.astro` 7, a `src/components/Banner.astro` 9 wartości hex.
- W `src/components/ui/` brakuje pola i karty. `Button` importuje tylko `src/components/auth/SubmitButton.tsx`.
- Nie ma testów wizualnych. W systemie jest Firefox, który robi zrzuty ekranu z wiersza poleceń.

### Charges

Zarzuty z audytu `/10x-ui`. Osobnego `research.md` nie ma.

| #   | Kategoria                  | Dowód                                                                               | Wpływ na użytkownika                                                                 | Faza |
| --- | -------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ---- |
| 1   | Brakujące tokeny           | `dashboard.astro:13,18,42,46`; `Topbar.astro:5-27`; `Banner.astro` (blok `<style>`) | Zmiana motywu nie zmienia panelu, więc ekrany wyglądają jak z różnych aplikacji.     | 2, 3 |
| 2   | Brak wspólnych komponentów | `dashboard.astro:27` (karta), `:42` (pole), `:44` (przycisk)                        | Każdy nowy ekran kopiowałby klasy, a przyciski i pola różniłyby się między ekranami. | 1, 3 |
| 3   | Martwy tryb ciemny         | `global.css:43`; nic nie ustawia klasy `dark`                                       | Po samym przejściu na tokeny panel byłby biały zamiast grafitowego.                  | 2    |
| 4   | Niewidoczny fokus          | `dashboard.astro:44,68`; `Topbar.astro:10,14`                                       | Osoba używająca klawiatury słabo widzi, który element jest aktywny.                  | 3, 4 |
| 5   | Przypadkowa architektura   | `src/pages/api/tournaments/index.ts:12`                                             | Po nieudanym zapisie organizator wpisuje nazwę turnieju od nowa.                     | 4    |

## Desired End State

Organizator widzi grafitowy panel z zielonym przyciskiem, czcionką Barlow i listą turniejów w wierszach. Na telefonie (375 px) nic nie wymaga poziomego przewijania, a przyciski i pola mają 44 px wysokości. Po nieudanym zapisie nazwa turnieju zostaje w polu. W panelu, pasku i banerze nie ma kolorów wpisanych na sztywno, a ESLint odrzuca je w każdym nowym pliku `src/`.

### Key Discoveries:

- Astro owija treść wstawioną w komponent React elementem `astro-static-slot` (`node_modules/@astrojs/react/dist/static-html.js`). Psuje to `gap` i linie między wierszami, dlatego karta jest komponentem Astro.
- Kontrast wartości z `design.md`: tekst co najmniej 5,71 : 1, `input` na karcie 3,35 : 1, tekst na zieleni 8,97 : 1.
- Dwie klasy w `Button` nie spełniają `design.md` po zmianie kolorów: `text-white` na `destructive` ma 2,68 : 1, a `ring-ring/50` na karcie 2,98 : 1.
- Reguła `no-restricted-syntax` działa w plikach `.astro` i `.tsx` (sprawdzone próbą), ale nie widzi kolorów w bloku `<style>`.
- `injectRoute` z hooka `astro:config:setup` dostaje `command`, więc trasa może istnieć tylko przy `dev`.
- Test smoke oczekuje tekstów „Wyloguj się”, „Załóż konto”, „Nie masz jeszcze turniejów” i „Podaj nazwę turnieju.”; muszą zostać.

## What We're NOT Doing

- Nie zmieniamy strony turnieju (S-02) ani ekranów logowania i strony głównej (S-07). Do tego czasu mają stary styl z nową czcionką, nowym `Topbar` i wyższym przyciskiem logowania.
- Nie dodajemy jasnego motywu ani przełącznika.
- Nie instalujemy Playwrighta, Storybooka ani innych zależności poza dwoma pakietami czcionek.
- Nie zmieniamy API, bazy danych ani testu smoke.
- Nie usuwamy `bg-cosmic`, bo używają go stare ekrany. Usunie go ostatni wycinek, który przestanie z niego korzystać.
- Nazwa po błędzie nie wraca przy wyłączonym JavaScripcie.

## Implementation Approach

Najpierw komponenty i strona podglądu, potem wartości, potem widok, na końcu stany i zabezpieczenie. Formularz i lista stają się komponentami Astro przyjmującymi dane przez propsy, dzięki czemu `/dev/ui` renderuje ten sam kod co panel, także w stanach, które trudno wywołać.

## Critical Implementation Details

- **Przycisk w Astro:** użyj natywnego `<button>` lub `<a>` z klasami z `buttonVariants()`. `<Button>` z React zostaje dla wysp interaktywnych.
- **Wariant `dark:`:** po usunięciu bloku `.dark` zostaw linię `@custom-variant dark`. Bez niej Tailwind włącza `dark:` według ustawień systemu, więc wygląd zależałby od urządzenia.
- **Powrót „Wstecz”:** istniejąca obsługa `pageshow` (odświeżenie listy, włączenie przycisku) musi działać dalej, a dodatkowo przywracać napis przycisku (`context/foundation/lessons.md`).

## Phase 1: Czcionki i komponenty

### Overview

Dodaje czcionki, wspólne komponenty i lokalną stronę podglądu. Panel jeszcze się nie zmienia poza krojem pisma.

### Changes Required:

#### 1. Czcionki

**File**: `package.json`, `src/styles/global.css`

**Intent**: Dodać `@fontsource/barlow` i `@fontsource/barlow-condensed`, żeby pliki czcionek szły z własnej domeny i zawierały polskie znaki.

**Contract**: Podzbiory `latin` i `latin-ext`; Barlow 400 i 500, Barlow Condensed 600 i 700. Tokeny `--font-sans` (Barlow) i `--font-heading` (Barlow Condensed) z systemowymi czcionkami zapasowymi. W `@layer base` nagłówki `h1`–`h3` używają `font-heading`.

#### 2. Przycisk

**File**: `src/components/ui/button.tsx`

**Intent**: Dostosować istniejący przycisk do telefonu i do kontrastu z `design.md`.

**Contract**: Rozmiar `default` 44 px (`h-11`), `icon` 44 × 44 px; `rounded-lg`; fokus jako pełny `ring-2 ring-ring` bez przezroczystości i bez wartości w nawiasach; `text-destructive-foreground` zamiast `text-white` (token dodany w `global.css` już w tej fazie, z wartością `primary-foreground`). Eksporty `Button` i `buttonVariants` bez zmian. Warianty `dark:` usunięte.

#### 3. Pole

**File**: `src/components/ui/input.tsx`

**Intent**: Dodać pole przez `npx shadcn add input` i dopasować je do przycisku.

**Contract**: `Input` przyjmuje propsy zwykłego `<input>`; 44 px, tekst 16 px (iPhone nie przybliża wtedy strony), `border-input`, ten sam fokus co przycisk, stan błędu przez `aria-invalid`.

#### 4. Karta

**File**: `src/components/ui/Card.astro`

**Intent**: Jedno miejsce dla tła, obramowania i rogów karty.

**Contract**: Props `class` łączony przez `cn()` i domyślny slot; `bg-card text-card-foreground border border-border rounded-lg`. Bez wbudowanych odstępów wewnętrznych, bo lista potrzebuje wierszy do krawędzi.

#### 5. Strona podglądu

**File**: `src/dev/ui.astro`, `astro.config.mjs`

**Intent**: Pokazać komponenty i stany panelu na jednej stronie, bez wysyłania jej na produkcję.

**Contract**: Mała integracja w `astro.config.mjs` wywołuje `injectRoute` dla `/dev/ui` tylko gdy `command === "dev"`. Plik leży poza `src/pages/`, więc zwykły build go nie widzi. W tej fazie strona pokazuje przyciski (wszystkie warianty, także wyłączone), pola (zwykłe, z błędem, wyłączone) i kartę.

#### 6. Sprzątanie po starterze

**File**: `src/components/ui/LibBadge.astro`

**Intent**: Usunąć nieużywany komponent z literałami kolorów, żeby katalog `ui/` był wzorem.

**Contract**: Plik usunięty; przed usunięciem potwierdź, że nic go nie importuje.

### Success Criteria:

#### Automated Verification:

- `npm run lint` i `npx astro check` przechodzą
- `npm run build` przechodzi
- `/dev/ui` zwraca 200 przy `npm run dev` i 404 przy `npm run preview`
- Test smoke przechodzi na lokalnym serwerze

#### Manual Verification:

- Na `/dev/ui` znaki „ąćęłńóśźż” wyglądają jednolicie w obu czcionkach
- Logowanie działa, a jego przycisk wygląda poprawnie mimo większej wysokości

**Implementation Note**: Po tej fazie i przejściu kontroli automatycznych poczekaj na ręczne potwierdzenie przed kolejną.

---

## Phase 2: Kolory i kształt

### Overview

Wpisuje wartości z `design.md` do tokenów i zostawia jeden ciemny motyw.

### Changes Required:

#### 1. Tokeny

**File**: `src/styles/global.css`

**Intent**: Zamienić neutralne wartości startera na grafit i zieleń w jednym miejscu.

**Contract**: Wartości z tabeli w `design.md` trafiają do `:root`, blok `.dark` znika, `color-scheme: dark` ustawiony na `:root`. Pozostałe role:

| Token                                    | Wartość                  |
| ---------------------------------------- | ------------------------ |
| `popover`                                | jak `card`               |
| `secondary`, `accent`                    | jak `muted`              |
| wszystkie `*-foreground` poza poniższymi | jak `foreground`         |
| `ring`                                   | jak `primary`            |
| `border`                                 | `oklch(0.38 0.01 155)`   |
| `destructive-foreground` (z fazy 1)      | jak `primary-foreground` |
| `--radius`                               | `0.375rem` (6 px)        |

`muted-foreground` i `primary-foreground` mają własne wartości w `design.md`. `destructive-foreground` publikowany w `@theme inline`. Bazowy styl `outline-ring/50` zmieniony na pełny `outline-ring`. Nieużywane tokeny `chart-*` i `sidebar-*` usunięte. `bg-cosmic` zostaje. Komentarz obok bloku wskazuje `context/foundation/design.md` jako źródło.

### Success Criteria:

#### Automated Verification:

- `npm run lint`, `npx astro check` i `npm run build` przechodzą
- `global.css` nie zawiera bloku `.dark` ani tokenów `chart-` i `sidebar-`, a zawiera `@custom-variant dark`
- Obliczony kontrast: tekst na tle co najmniej 4,5 : 1, `input` i `ring` na `background` i `card` co najmniej 3 : 1

#### Manual Verification:

- `/dev/ui` jest grafitowe z zielonym przyciskiem i wygląda tak samo przy jasnym i ciemnym motywie systemu
- Strona turnieju, logowanie i strona główna są nadal czytelne

**Implementation Note**: Po tej fazie i przejściu kontroli automatycznych poczekaj na ręczne potwierdzenie przed kolejną.

---

## Phase 3: Panel

### Overview

Panel, pasek i baner korzystają wyłącznie z tokenów i wspólnych komponentów.

### Changes Required:

#### 1. Formularz i lista

**File**: `src/components/tournaments/CreateTournamentForm.astro`, `src/components/tournaments/TournamentList.astro`

**Intent**: Wydzielić z panelu dwie części, które `/dev/ui` pokaże z przykładowymi danymi.

**Contract**: Formularz przyjmuje komunikat błędu lub `null` oraz przedrostek `id`, bo na `/dev/ui` występuje kilka razy; zachowuje `action`, `maxlength`, `required` i powiązania `aria-*`. Lista przyjmuje `Tournament[] | null`, gdzie `null` oznacza błąd wczytywania. Turnieje są wierszami jednej karty: nazwa, data, strzałka `aria-hidden`, linia między wierszami, `bg-muted` po najechaniu, fokus niewycięty przez krawędź karty. Długie nazwy się zawijają. Komunikaty błędów mają ikonę lub tekst, nie sam kolor.

#### 2. Panel

**File**: `src/pages/dashboard.astro`

**Intent**: Złożyć stronę z nowych części, bez gradientów i literałów.

**Contract**: Tło `bg-background`, nagłówek w `font-heading`. Pobieranie danych przez `Astro.locals.supabase` i teksty bez zmian.

#### 3. Górny pasek

**File**: `src/components/Topbar.astro`

**Intent**: Pokazać nazwę aplikacji zamiast uciętego e-maila na telefonie.

**Contract**: Po lewej link „Domowy Turniej”: do `/dashboard` po zalogowaniu, do `/` bez logowania. Po prawej „Wyloguj się”, a od szerokości `sm` także e-mail, skracany wielokropkiem. Osobny link „Moje turnieje” znika. Niezalogowany widzi „Zaloguj się” i „Załóż konto”. Każdy element ma co najmniej 44 px wysokości i widoczny fokus.

#### 4. Baner

**File**: `src/components/Banner.astro`

**Intent**: Usunąć wartości hex, których reguła ESLint nie wykryje w bloku `<style>`.

**Contract**: Blok `<style>` zastąpiony klasami z tokenów: `error` przez `destructive`, `info` i `warning` przez `muted` z obramowaniem. Propsy i role ARIA bez zmian.

#### 5. Podgląd

**File**: `src/dev/ui.astro`

**Intent**: Dodać formularz, listę i baner do strony podglądu.

**Contract**: Lista z kilkoma turniejami (w tym nazwa na 80 znaków bez spacji), pusta i z błędem wczytywania; formularz zwykły i z błędem; trzy warianty banera.

### Success Criteria:

#### Automated Verification:

- `npm run lint`, `npx astro check` i `npm run build` przechodzą
- Skan literałów ze skilla `/10x-ui` nie znajduje nic w panelu, `Topbar`, `Banner`, `src/components/tournaments/`, `src/components/ui/` i `src/dev/`
- Test smoke przechodzi na lokalnym serwerze

#### Manual Verification:

- Panel przy 1280 i 375 px wygląda zgodnie z `design.md`, bez poziomego przewijania
- Górny pasek działa na panelu, stronie turnieju i stronie głównej, po zalogowaniu i bez logowania

**Implementation Note**: Po tej fazie i przejściu kontroli automatycznych poczekaj na ręczne potwierdzenie przed kolejną.

---

## Phase 4: Stany i zabezpieczenie

### Overview

Domyka zachowanie formularza i wszystkie stany, a potem utrwala zasady regułą ESLint i dokumentacją.

### Changes Required:

#### 1. Zachowanie formularza

**File**: `src/components/tournaments/CreateTournamentForm.astro`, `src/pages/dashboard.astro`

**Intent**: Pokazać, że zapis trwa, i nie tracić nazwy po błędzie.

**Contract**: Po wysłaniu przycisk jest wyłączony i pokazuje „Tworzę…” bez zmiany szerokości. Nazwa trafia do `sessionStorage`. Gdy serwer wyrenderował formularz z błędem, skrypt wpisuje ją z powrotem (pomija samą spację) i ustawia fokus w polu; przy wejściu bez błędu usuwa zapis. O błędzie decyduje atrybut z serwera, nie tekst z adresu. Niedostępny `sessionStorage` nie blokuje wysłania. Po `pageshow` wracają napis i aktywny przycisk, a strona z pamięci przeglądarki nadal się odświeża.

#### 2. Macierz stanów

**File**: `src/dev/ui.astro`

**Intent**: Pokazać 7 stanów z podpisami, żeby kolejne ekrany miały wzór.

**Contract**:

| Stan          | Jak pokazany                                                  |
| ------------- | ------------------------------------------------------------- |
| default       | formularz, lista, przyciski, pola                             |
| hover         | ręcznie na `/dev/ui`                                          |
| focus-visible | ręcznie klawiszem Tab na `/dev/ui` i w panelu                 |
| disabled      | przycisk i pole wyłączone                                     |
| error         | błąd pola i błąd wczytywania listy                            |
| empty         | pusta lista                                                   |
| loading       | przycisk „Tworzę…”; lista N/A, bo przychodzi gotowa z serwera |

#### 3. Zrzuty ekranu

**File**: `context/changes/gray-green-theme/screenshots/`

**Intent**: Zostawić dowód do przeglądu.

**Contract**: `/dev/ui` i panel przy 1280 i 375 px, zrobione przez `firefox --headless --screenshot`. Panel wymaga sesji, więc jego zrzut można zrobić ręcznie w przeglądarce. Na zrzutach tylko konto testowe, bez prawdziwego adresu e-mail.

#### 4. Reguła ESLint

**File**: `eslint.config.js`

**Intent**: Odrzucać kolory wpisane na sztywno w nowych plikach, także w S-02.

**Contract**: `no-restricted-syntax` na `Literal` i `TemplateElement` w `src/**/*.{astro,tsx}`: klasy palety (w tym `white`, `black`, `placeholder-*`), `bg-cosmic`, wartości hex, funkcje kolorów i rozmiary w nawiasach. Komunikat odsyła do `context/foundation/design.md`. Jawna lista wyjątków zawiera tylko stare ekrany: `Welcome.astro`, `src/components/auth/`, `src/pages/auth/` i `src/pages/tournaments/[id].astro`, z komentarzem, że S-02 i S-07 usuwają z niej swoje pliki.

#### 5. Dokumentacja

**File**: `CLAUDE.md`, `context/foundation/design.md`

**Intent**: Wskazać następnemu agentowi komponenty, podgląd i obowiązujące wartości.

**Contract**: `CLAUDE.md` (poza blokiem 10x-cli): sprawdź `src/components/ui/` przed utworzeniem komponentu, brakujący dodaj przez `npx shadcn add`; w Astro używaj `buttonVariants()`; stany są na `/dev/ui`; literały blokuje ESLint. `AGENTS.md` to link do tego pliku. `design.md`: usunięte zdania „do czasu S-08”, dodane `border`, `destructive-foreground`, `ring`, rogi 6 px i wysokość 44 px, jedna ciemna wersja.

### Success Criteria:

#### Automated Verification:

- `npm run lint`, `npx astro check` i `npm run build` przechodzą
- ESLint zgłasza błąd dla próbnego `bg-blue-900` w panelu, a próba jest potem usunięta
- Test smoke i `npm run test:rls` przechodzą lokalnie
- Zrzuty ekranu są w `context/changes/gray-green-theme/screenshots/`

#### Manual Verification:

- Klawiszem Tab widać fokus na każdym elemencie paska, formularza i listy
- Po nieudanym zapisie nazwa jest w polu, a przy kolejnym zwykłym wejściu pole jest puste
- Po utworzeniu turnieju „Wstecz” pokazuje aktualną listę i aktywny przycisk „Utwórz turniej”
- Wszystkie stany na `/dev/ui` są czytelne przy 1280 i 375 px

**Implementation Note**: To ostatnia faza. Po potwierdzeniu uruchom `/10x-impl-review gray-green-theme`.

---

## Testing Strategy

### Unit Tests:

- Brak: projekt nie ma narzędzia do testów jednostkowych, a zmiana nie dodaje logiki domenowej.

### Integration Tests:

- `npm run smoke` potwierdza teksty, przekierowania i izolację kont. `npm run test:rls` potwierdza, że baza działa bez zmian.
- Oba wymagają lokalnego Supabase.

### Manual Testing Steps:

1. Otwórz `/dev/ui` przy 1280 i 375 px i porównaj z `design.md`.
2. Zaloguj się na konto testowe bez turniejów i sprawdź pustą listę.
3. Utwórz turniej, wróć przyciskiem „Wstecz” i sprawdź listę oraz przycisk.
4. Wpisz nazwę, zatrzymaj przed wysłaniem lokalny kontener API danych (`supabase_rest_…`), sprawdź błąd i zachowaną nazwę, uruchom kontener ponownie. Nie zatrzymuj Postgresa: logowanie też by przestało działać i zamiast błędu pojawiłby się ekran logowania.
5. Przejdź panel klawiszem Tab.

## Performance Considerations

Przeglądarka pobiera tylko użyte pliki `woff2`. Na polskich ekranach będą to zwykle oba podzbiory każdej użytej grubości. Panel nadal nie wczytuje Reacta w przeglądarce, bo komponenty są renderowane na serwerze.

## Migration Notes

Brak zmian w bazie. Wycofanie polega na cofnięciu merge'a. S-08 trafia na `master` przed ekranem składu z S-02.

## References

- Konwencja wyglądu: `context/foundation/design.md`
- Roadmapa: `context/foundation/roadmap.md`, S-08
- Zasady z wcześniejszych prac: `context/foundation/lessons.md`
- Obecny widok: `src/pages/dashboard.astro:12-100`
- Lista kontrolna: `.claude/skills/10x-ui/references/ui-quality-checklist.md`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Czcionki i komponenty

#### Automated

- [x] 1.1 `npm run lint` i `npx astro check` przechodzą — d4831cd
- [x] 1.2 `npm run build` przechodzi — d4831cd
- [x] 1.3 `/dev/ui` zwraca 200 przy `npm run dev` i 404 przy `npm run preview` — d4831cd
- [x] 1.4 Test smoke przechodzi na lokalnym serwerze — d4831cd

#### Manual

- [x] 1.5 Na `/dev/ui` znaki „ąćęłńóśźż” wyglądają jednolicie w obu czcionkach — d4831cd
- [x] 1.6 Logowanie działa, a jego przycisk wygląda poprawnie mimo większej wysokości — d4831cd

### Phase 2: Kolory i kształt

#### Automated

- [x] 2.1 `npm run lint`, `npx astro check` i `npm run build` przechodzą — 0fec9c8
- [x] 2.2 `global.css` nie zawiera bloku `.dark` ani tokenów `chart-` i `sidebar-`, a zawiera `@custom-variant dark` — 0fec9c8
- [x] 2.3 Obliczony kontrast: tekst na tle co najmniej 4,5 : 1, `input` i `ring` na `background` i `card` co najmniej 3 : 1 — 0fec9c8

#### Manual

- [x] 2.4 `/dev/ui` jest grafitowe z zielonym przyciskiem i wygląda tak samo przy jasnym i ciemnym motywie systemu — 0fec9c8
- [x] 2.5 Strona turnieju, logowanie i strona główna są nadal czytelne — 0fec9c8

### Phase 3: Panel

#### Automated

- [x] 3.1 `npm run lint`, `npx astro check` i `npm run build` przechodzą — 57a83d3
- [x] 3.2 Skan literałów ze skilla `/10x-ui` nie znajduje nic w panelu, `Topbar`, `Banner`, `src/components/tournaments/`, `src/components/ui/` i `src/dev/` — 57a83d3
- [x] 3.3 Test smoke przechodzi na lokalnym serwerze — 57a83d3

#### Manual

- [x] 3.4 Panel przy 1280 i 375 px wygląda zgodnie z `design.md`, bez poziomego przewijania — 57a83d3
- [x] 3.5 Górny pasek działa na panelu, stronie turnieju i stronie głównej, po zalogowaniu i bez logowania — 57a83d3

### Phase 4: Stany i zabezpieczenie

#### Automated

- [x] 4.1 `npm run lint`, `npx astro check` i `npm run build` przechodzą — 4dde675
- [x] 4.2 ESLint zgłasza błąd dla próbnego `bg-blue-900` w panelu, a próba jest potem usunięta — 4dde675
- [x] 4.3 Test smoke i `npm run test:rls` przechodzą lokalnie — 4dde675
- [x] 4.4 Zrzuty ekranu są w `context/changes/gray-green-theme/screenshots/` — 4dde675

#### Manual

- [x] 4.5 Klawiszem Tab widać fokus na każdym elemencie paska, formularza i listy — 4dde675
- [x] 4.6 Po nieudanym zapisie nazwa jest w polu, a przy kolejnym zwykłym wejściu pole jest puste — 4dde675
- [x] 4.7 Po utworzeniu turnieju „Wstecz” pokazuje aktualną listę i aktywny przycisk „Utwórz turniej” — 4dde675
- [x] 4.8 Wszystkie stany na `/dev/ui` są czytelne przy 1280 i 375 px — 4dde675
