# Terytorium: gdzie toczy się praca

Raport roboczy do `repo-map.md`. Stan: `e041f04`, 2026-12-30.

**Źródło:** `git log --no-merges`. Historia ma 8 dni (22–29 grudnia 2026), więc zamiast 12 miesięcy obejmuje całość: 91 commitów, bez merge'y.

**Odfiltrowane:** `context/`, `.claude/`, `package-lock.json`, grafiki. Pliki przypisane do obszarów według ścieżek, więc granice są przybliżone.

## Obszary

| Commity | Poprawki (`fix`) | Obszar            | Funkcja produktu                         | Profil                         |
| ------- | ---------------- | ----------------- | ---------------------------------------- | ------------------------------ |
| 13      | 3                | wdrożenie i CI    | bezpieczne wydanie aplikacji i migracji  | stały                          |
| 10      | 3                | baza i RLS        | izolacja kont, reguły zapisu             | stały do 27.12                 |
| 10      | 2                | lista i usuwanie  | tworzenie, lista, usuwanie turniejów     | szczyt 24.12, wygasa           |
| 9       | 2                | wyniki            | zapis, poprawa i czyszczenie wyniku      | kampania S-04 i S-05, 26–27.12 |
| 8       | 3                | skład             | dodawanie, zmiana i usuwanie uczestników | kampania S-02, 24.12           |
| 7       | 2                | logowanie         | konto, sesja, ochrona stron              | wygasa po 24.12                |
| 5       | 3                | start i terminarz | losowanie kolejek, zamrożenie składu     | kampania S-03, 24–26.12        |
| 3       | 1                | tabela            | kolejność graczy                         | jednorazowo 26.12              |

Każda kampania to jeden wycinek roadmapy. Przy takiej historii „wygasa” znaczy tylko „wycinek skończony”.

## Poprawki

- Revertów: 0. PR-ów zamkniętych bez merge'a i otwartych issue: 0.
- Prawie wszystkie poprawki to zaplanowane przeglądy przed merge'em, a nie awarie.
- Wyjątki:
  - `458d2fe`: każda kolejka terminarza zaczynała się od tego samego gracza. Zauważone przy ręcznym używaniu, nie w testach.
  - `bbf044e`: podgląd aplikacji blokował testy w przeglądarce w CI.
- Liczby są małe (3 z 5 to nie „60% awaryjności”).

## Co zmienia się razem

| Pliki                                                             | Razem | Odczyt                                                    |
| ----------------------------------------------------------------- | ----- | --------------------------------------------------------- |
| `CLAUDE.md` + `README.md`                                         | 14    | dokumentacja poleceń w dwóch miejscach, edycja ręczna     |
| `scripts/smoke.mjs` + `src/dev/ui.astro`                          | 7     | każdy wycinek dopisuje smoke i podgląd stanów; tak ma być |
| `scripts/smoke.mjs` + `src/pages/tournaments/[id].astro`          | 6     | jw.; to wszystkie commity tej strony                      |
| `TournamentProgress.tsx` + `Schedule.tsx` + `MatchResultForm.tsx` | 4     | jeden ekran wyników w trzech plikach                      |
| `useParticipants.ts` + `ParticipantsEditor.tsx`                   | 4     | ekran składu i jego hook                                  |

- Wspólny mianownik: `CLAUDE.md` (29 commitów), `scripts/smoke.mjs` (20), `README.md` (18). Wszystkie edytowane ręcznie, nic nie jest generowane.
- Usunięty plik z wysoką aktywnością: `src/components/tournaments/Schedule.astro`. Zastąpił go `Schedule.tsx`.

## Niewiadome

- Osiem dni nie pokaże, które obszary są naprawdę stabilne.
- Historia nie pokaże rzeczy, które powinny zmieniać się razem, a tego nie robią. Kandydat: limity zapisane i w SQL, i w TypeScript (`artifact-2-structure.md`).
