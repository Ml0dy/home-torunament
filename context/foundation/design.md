# Konwencja wyglądu

Obowiązuje każdy ekran, nowy i zmieniany. Stosują ją już wszystkie widoki aplikacji.

## Zasady

- **Szarość buduje tło, zieleń prowadzi.** Tła, karty i obramowania są szare. Zielony jest główny przycisk, aktywny element, link, fokus i wyróżnienie (najbliższy mecz, zwycięzca). Na jednym ekranie zieleni ma być mało, żeby było widać, co jest najważniejsze.
- **Bez granatu, fioletu i gradientów**, także na tekście.
- **Czerwień tylko dla błędów i usuwania.** Znaczenia nie przekazuje sam kolor: dodaj tekst lub ikonę.
- **Kolory tylko przez role** z `src/styles/global.css`: `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `border-border`, `text-destructive`. Nie wpisuj w widokach klas palety (`bg-green-600`, `text-white`) ani wartości hex.
- **Wspólne elementy** (przycisk, pole, karta) importuj z `src/components/ui/`, zamiast kopiować ich klasy.
- **Kontrast** tekstu co najmniej 4,5 : 1, obramowania pól i fokusu co najmniej 3 : 1.

## Kształt i rozmiar

- **Rogi:** 6 px, klasa `rounded-lg`.
- **Przyciski i pola:** 44 px wysokości na każdym ekranie, żeby łatwo trafić palcem.
- **Fokus:** pełna zielona ramka 2 px (`ring-ring`); przy przycisku z odstępem 2 px, bo na zieleni byłaby niewidoczna.
- **Listy:** wiersze w jednej karcie, oddzielone linią.
- **Błąd pola:** własny komunikat po polsku, z ikoną, tuż pod polem. Formularz ma `novalidate`, bo dymki przeglądarki są w jej języku.
- **Podgląd:** wszystkie stany komponentów są na `/dev/ui` przy `npm run dev`.

## Kolory

Jeden ciemny, grafitowy motyw, bez wersji jasnej. Obowiązują wartości z `src/styles/global.css`; tabela opisuje role.

| Rola                     | Wartość                  | Użycie                         |
| ------------------------ | ------------------------ | ------------------------------ |
| `background`             | `oklch(0.21 0.006 155)`  | tło strony                     |
| `card`                   | `oklch(0.26 0.008 155)`  | karty i formularze             |
| `muted`                  | `oklch(0.31 0.009 155)`  | wiersz lub karta po najechaniu |
| `foreground`             | `oklch(0.96 0.004 155)`  | tekst główny                   |
| `muted-foreground`       | `oklch(0.74 0.012 155)`  | tekst pomocniczy               |
| `input`                  | `oklch(0.56 0.012 155)`  | obramowanie pól                |
| `primary`                | `oklch(0.76 0.18 150)`   | zieleń: akcja i wyróżnienie    |
| `primary-foreground`     | `oklch(0.2 0.03 155)`    | tekst na zieleni               |
| `destructive`            | `oklch(0.72 0.17 22)`    | błędy i usuwanie               |
| `destructive-foreground` | jak `primary-foreground` | tekst na czerwieni             |
| `border`                 | `oklch(0.38 0.01 155)`   | obramowanie kart i linie       |
| `ring`                   | jak `primary`            | fokus                          |

## Czcionki

- **Nagłówki, wyniki i liczby w tabeli:** Barlow Condensed 600 i 700.
- **Pozostały tekst:** Barlow 400 i 500.
- **Polskie znaki:** ładuj podzbiory `latin` i `latin-ext`; bez drugiego brakuje m.in. „ł” i „ż”.
- **Wyniki i kolumny liczb:** klasa `tabular-nums`, żeby cyfry stały równo.
- Pliki serwujemy z własnej domeny (pakiety `@fontsource/barlow` i `@fontsource/barlow-condensed`, licencja OFL), bez zapytań do Google Fonts.

## Logo

- **Znak:** dom z pucharem stojącym na tabeli. W widokach tylko komponent `src/components/Logo.astro`, bez kopiowania SVG.
- **Tło:** tylko `bg-background`, bo wycięcia mają kolor tła strony.
- **Rozmiar:** 32 px obok nazwy, większy na stronie głównej; w widokach nie mniejszy niż 32 px.
- **Dostępność:** znak jest ozdobą obok nazwy „Domowy Turniej”, więc czytnik ekranu go pomija.
- **Pliki ikon** w `public/` (`favicon.svg`, `favicon.png`, `apple-touch-icon.png`) generuje skill `/app-logo`; nie poprawiaj ich ręcznie.
