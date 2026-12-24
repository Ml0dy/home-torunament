# Szaro-zielony wygląd panelu — Plan Brief

> Full plan: `context/changes/gray-green-theme/plan.md`

## What & Why

Panel, górny pasek i baner dostają szaro-zielony, sportowy wygląd z czcionką Barlow. Powstają też wspólne komponenty, żeby ekran składu (S-02) i logowanie (S-07) korzystały z jednego wzoru zamiast kopiować stare klasy.

## Starting Point

Projekt ma tokeny kolorów shadcn, ale używa ich tylko przycisk. Panel, pasek i baner mają granat, fiolet i wartości hex wpisane na sztywno.

## Desired End State

Organizator widzi grafitowy panel z zielonym przyciskiem i listą turniejów w wierszach, wygodny na telefonie. Po nieudanym zapisie nazwa turnieju zostaje w polu. ESLint odrzuca kolory wpisane na sztywno w nowych plikach.

## Key Decisions Made

| Decision           | Choice                                          | Why (1 sentence)                                                       | Source      |
| ------------------ | ----------------------------------------------- | ---------------------------------------------------------------------- | ----------- |
| Kolory i czcionki  | Grafit, zieleń, Barlow                          | Wartości są zapisane w `design.md` i mają wystarczający kontrast.      | `design.md` |
| Motyw              | Jeden ciemny, w `:root`                         | Tryb `.dark` nigdy nie był włączony, a drugiego motywu nie planujemy.  | Plan        |
| Nazwa po błędzie   | Przywracana z `sessionStorage`                  | Działa bez zmian w API, a nazwa nie trafia do adresu ani logów.        | Plan        |
| Wysokość elementów | 44 px na każdym ekranie                         | Łatwo trafić palcem przy stole.                                        | Plan        |
| Podgląd stanów     | `/dev/ui` tylko lokalnie                        | Strona techniczna nie trafia na produkcję.                             | Plan        |
| Trwający zapis     | Napis „Tworzę…”                                 | Przy wolnym łączu widać, że kliknięcie zadziałało.                     | Plan        |
| Lista turniejów    | Wiersze w jednej karcie                         | Więcej mieści się na telefonie, a układ pasuje do składu i terminarza. | Plan        |
| Górny pasek        | Nazwa aplikacji i „Wyloguj się”, e-mail od `sm` | Mieści się na telefonie bez ucinania.                                  | Plan        |
| Kształt            | Rogi 6 px                                       | Pasuje do wąskiej, sportowej czcionki.                                 | Plan        |
| Karta              | Komponent Astro, nie React                      | Astro owija treść komponentów React, co psuje odstępy i linie.         | Plan        |

## Scope

**In scope:**

- tokeny, czcionki, przycisk, pole i karta
- panel, `Topbar`, `Banner`
- `/dev/ui`, zrzuty ekranu, reguła ESLint, `CLAUDE.md` i `design.md`

**Out of scope:**

- strona turnieju (S-02), logowanie i strona główna (S-07)
- jasny motyw, Playwright, zmiany w API i bazie

## Architecture / Approach

`global.css` trzyma wartości, `src/components/ui/` wspólne elementy, a `src/components/tournaments/` formularz i listę. Panel i `/dev/ui` renderują te same komponenty, więc podgląd pokazuje prawdziwy wygląd także w stanach, które trudno wywołać.

## Phases at a Glance

| Phase                     | What it delivers                                           | Key risk                                             |
| ------------------------- | ---------------------------------------------------------- | ---------------------------------------------------- |
| 1. Czcionki i komponenty  | Barlow, przycisk, pole, karta, `/dev/ui`                   | Wyższy przycisk zmienia też ekran logowania          |
| 2. Kolory i kształt       | Grafit i zieleń w tokenach, rogi 6 px                      | Stare ekrany muszą pozostać czytelne                 |
| 3. Panel                  | Nowy panel, pasek i baner bez literałów                    | Pasek jest też na stronie głównej i stronie turnieju |
| 4. Stany i zabezpieczenie | „Tworzę…”, zachowana nazwa, 7 stanów, ESLint, dokumentacja | Powrót „Wstecz” musi nadal odświeżać listę           |

**Prerequisites:** S-01 na `master` (jest), lokalny Supabase do testów smoke i RLS.
**Estimated effort:** mała zmiana, 4 fazy z ręcznym sprawdzeniem po każdej.

## Open Risks & Assumptions

- Do czasu S-02 i S-07 aplikacja ma mieszany wygląd: nowy pasek i czcionka na starych ekranach.
- `/10x-research` nie był uruchomiony. Zarzuty pochodzą z audytu `/10x-ui` i odczytu kodu, bez zrzutów obecnego panelu.
- S-08 powinien trafić na `master` przed ekranem składu z S-02.

## Success Criteria (Summary)

- Organizator tworzy i otwiera turniej na telefonie bez poziomego przewijania, w nowym wyglądzie.
- Nieudany zapis nie kasuje nazwy, a fokus jest widoczny na każdym elemencie.
- Nowy plik z kolorem wpisanym na sztywno nie przechodzi `npm run lint`.
