---
name: app-logo
description: >
  Projektuje logo i ikonę tej aplikacji jako zwykłą zmianę 10x: brief z PRD i design.md, kilka
  różnych znaków SVG, arkusz porównawczy w prawdziwych rozmiarach, wybór użytkownika, eksport
  favicony i ikon oraz przekazanie wdrożenia do /10x-plan. Użyj, gdy użytkownik chce nowe logo,
  ikonkę, faviconę, znak na górny pasek albo ikonę na ekran telefonu, np. „zmień ikonkę”,
  „zaproponuj logo”, „popraw propozycję 2”, „wybieram puchar”. Nie używaj do zmiany kolorów
  i wyglądu widoków (/10x-ui) ani do ikon przycisków (lucide-react).
argument-hint: "[<change-id>] [wskazówki | id wybranego znaku]"
---

# app-logo — od aplikacji do gotowej ikony

Cel: `$ARGUMENTS`

Wynikiem jest folder zmiany z propozycjami, a po wyborze komplet plików ikon. Skill nie zmienia aplikacji: podmianę w `public/`, `Layout` i `Topbar` robi `/10x-implement` według planu.

## Router

Folder zmiany to `context/changes/<change-id>/`, domyślnie `app-logo`. Jeśli jest w `context/archive/`, nic tam nie zapisuj i zaproponuj nowy change-id. Zacznij od pierwszego niewykonanego kroku:

| Stan                                       | Krok               |
| ------------------------------------------ | ------------------ |
| brak folderu lub `brief.md`                | 1. Brief           |
| brak `marks/` lub `proposals.html`         | 2–4. Propozycje    |
| propozycje są, użytkownik prosi o poprawki | 3–4. Kolejna runda |
| użytkownik wskazał znak                    | 5–6. Eksport       |
| jest `final/`                              | 6. Przekazanie     |

## 1. Brief

Utwórz `change.md` w formie z `/10x-new`, a w `brief.md` zapisz: nazwę, co robi aplikacja, dla kogo, charakter, motywy, ograniczenia i miejsca użycia. Źródła: `context/foundation/prd.md`, `context/foundation/design.md`, `src/styles/global.css`, `Layout.astro`, `Topbar.astro`, `Welcome.astro` i obecna ikona w `public/`. Podaj ścieżkę źródła przy każdym fakcie.

Pytaj tylko o to, czego nie da się ustalić z repo. Wskazówki użytkownika są ważniejsze niż brief.

## 2. Kierunki

Zbierz 6–8 pomysłów i narysuj te, które różnią się **ideą**, a nie detalem. Najlepszy znak łączy dwa znaczenia w jednym kształcie, np. dom i puchar. Uwzględnij co najmniej jeden kierunek bez konkretnej gry i jeden oparty na literach.

## 3. Rysowanie

Każdy znak to `marks/<id>.svg` z `viewBox="0 0 64 64"`, wypełniający prawie całe pole:

- Kolory to role wpisane jako wartości `fill` i `stroke`: `primary`, `foreground` i `cut` (prześwit tła). Skrypt podstawia wartości z `global.css` i odrzuca hexy, gradienty, obrazy i `<text>`.
- Litery rysuj ścieżkami, bo plik ikony nie ma dostępu do czcionek.
- Najcieńszy element i przerwa: co najmniej 3 jednostki, inaczej znikną w 16 px.
- Rysuj własne kształty. Nie kopiuj cudzych logo ani ikon z bibliotek.

Opisy zapisz w `concepts.json`: `app`, `title`, `summary`, `lead`, `recommended` oraz `items` z polami `id`, `name`, `idea`, `strength`, `risk` i opcjonalnie `tile`. `tile: "green"` daje ciemny znak na zieleni i pasuje do jednej zwartej sylwetki. Domyślny kafelek jest grafitowy. Wadę podaj przy każdym znaku, także rekomendowanym.

## 4. Arkusz i ocena

```bash
node .claude/skills/app-logo/scripts/logo.mjs sheet context/changes/<change-id>
```

Powstaje `proposals.html`, a skrypt wypisuje ścieżki zrzutów na komputer i telefon. **Obejrzyj oba zrzuty**, zanim cokolwiek pokażesz, i sprawdź każdy znak:

1. Co widać, gdy nie zna się opisu? Jeśli coś innego niż zamiar, przerysuj albo odrzuć.
2. Czy sylwetkę da się rozpoznać w 16 px, na jasnej i ciemnej karcie?
3. Czy nic się nie zlewa, nie wystaje i nie zostawia resztek przy wycięciach?
4. Czy opis zgadza się z obrazem?

Pokaż 4–6 znaków, które to przeszły. W kolejnej rundzie wystarczą 2–4 warianty wybranego znaku i jego poprzednia wersja do porównania; przed zmianą skopiuj `concepts.json` do `concepts-runda-<N>.json`. Odrzucone wpisz do `brief.md` z powodem, żeby nie wróciły w kolejnej rundzie.

Podaj link do arkusza, jedną rekomendację z powodem i zapytaj o wybór. Jeśli masz narzędzie do artefaktów, opublikuj `proposals.html`, a w kolejnej rundzie zaktualizuj tę samą stronę. **Zatrzymaj się**: znak wybiera użytkownik.

## 5. Eksport

Zapisz decyzję w `change.md`, potem:

```bash
node .claude/skills/app-logo/scripts/logo.mjs export context/changes/<change-id> <id> context/changes/<change-id>/final
```

Powstają `favicon.svg`, `favicon.png` (32), `apple-touch-icon.png` (180), `icon-192.png`, `icon-512.png` i `logo-mark.svg` (sam znak bez kafelka). Obejrzyj `favicon.png` i `apple-touch-icon.png`.

## 6. Przekazanie

Zaproponuj `/10x-plan <change-id>`. Plan ma objąć:

- **Ikony:** pliki do `public/` i wpisy w `src/layouts/Layout.astro`: SVG, PNG jako zapas i `apple-touch-icon`.
- **Znak w aplikacji:** komponent Astro z klasami ról (`fill-primary`, `fill-foreground`, `fill-background`), bez hexów, użyty w `Topbar.astro` i dodany do `/dev/ui`. Obok nazwy jest ozdobą, więc dostaje `aria-hidden="true"`.
- **Zasada:** w `context/foundation/design.md` gdzie jest znak, na jakim tle i w jakim najmniejszym rozmiarze.
- **Sprawdzenie:** zrzut paska na komputerze i telefonie oraz kody 200 dla plików ikon.
- **Do decyzji użytkownika:** manifest aplikacji (`icon-192`, `icon-512`). Bez niego tych dwóch plików nie wdrażaj.

To praca wizualna, więc fazy mają oznaczenie `implement`, nie `TDD`. Branch, commit i PR według `context/foundation/git-workflow.md`, za zgodą użytkownika.
