# Pierwszy wynik i tabela na bieżąco (S-04) — Plan Brief

> Full plan: `context/changes/first-result-live-standings/plan.md`

## What & Why

Organizator zapisuje wynik meczu i od razu widzi poprawną tabelę oraz następny mecz. To zastępuje ręczną tabelę w Excelu i domyka główny przepływ z PRD. Plan obejmuje też etap 1 planu testów: poprawną kolejność w tabeli i izolację wyników między kontami.

## Starting Point

Rozpoczęty turniej ma wylosowany terminarz, który można tylko przeglądać. Nie ma wyników, tabeli ani wyróżnienia najbliższego meczu.

## Desired End State

Na górze strony jest najbliższy mecz z polami wyniku, pod nim tabela, a niżej terminarz z wynikami. Po zapisie wszystko zmienia się bez przeładowania i zgadza się z bazą, także na drugim urządzeniu po odświeżeniu. Inne konto niczego nie zobaczy ani nie zmieni.

## Key Decisions Made

| Decision               | Choice                                      | Why (1 sentence)                                                         |
| ---------------------- | ------------------------------------------- | ------------------------------------------------------------------------ |
| Mini-tabela            | Liczona raz dla całej grupy                 | Tak brzmi kolejność kryteriów w PRD, a przy stole łatwo ją sprawdzić.    |
| Największy wynik       | 999                                         | Mieści niemal każdą grę i ma stałą szerokość na telefonie.               |
| Mecz z innym wynikiem  | Drugi zapis odrzucony z komunikatem         | Potwierdzony wynik nie może zniknąć po cichu.                            |
| Ponowienie tego samego | Sukces                                      | Po utracie połączenia organizator może bezpiecznie zapisać jeszcze raz.  |
| Wpisywanie             | Na górze i przy innych meczach w terminarzu | Zwykły zapis bez przewijania, a mecz poza kolejnością też da się wpisać. |
| Układ strony           | Mecz, tabela, terminarz                     | Zmiana w tabeli jest widoczna tuż pod polami.                            |
| Tabela                 | Liczona zawsze od zera, bez zapisu w bazie  | Po zmianie wyniku nie zostaje ślad starego.                              |
| Zapis w bazie          | Prawo tylko do dwóch kolumn wyniku          | Bez funkcji z pełnymi prawami i bez kolizji z blokadami usuwania z S-06. |

## Scope

**In scope:** logika tabeli i najbliższego meczu, kolumny wyniku i ich izolacja, API zapisu, ekran turnieju, testy i wzorce w planie testów.

**Out of scope:** poprawianie i czyszczenie wyniku (S-05), usuwanie turnieju (S-06), dogrywka, automatyczne odświeżanie drugiego ekranu, testy w przeglądarce.

## Architecture / Approach

Ekran wysyła wynik do API. Serwis zapisuje go tylko wtedy, gdy mecz nie ma jeszcze wyniku, i odsyła wszystkie mecze z bazy. Ta sama czysta funkcja liczy z nich tabelę na serwerze i w przeglądarce.

## Phases at a Glance

| Phase                      | What it delivers                             | Key risk                                       |
| -------------------------- | -------------------------------------------- | ---------------------------------------------- |
| 1. Logika tabeli (TDD)     | Kolejność według sześciu kryteriów, bez bazy | Cichy błąd przy 3+ graczach z równymi punktami |
| 2. Baza i izolacja (TDD)   | Wynik w bazie i test drugiego konta          | Migracja starsza niż ta z S-06                 |
| 3. API zapisu wyniku (TDD) | Zapis, odmowa nadpisania i komunikaty        | Odpowiedź zdradzająca cudzy mecz               |
| 4. Ekran (implement)       | Pola wyniku, tabela i terminarz na telefonie | Zgubione liczby i zbyt szeroka tabela          |

**Prerequisites:** faza 1 może ruszyć od razu. Faza 2 czeka na migrację S-06 na `master` i wymaga lokalnego Supabase.
**Estimated effort:** 4 fazy, jeden PR; po fazie 4 potrzebne Twoje sprawdzenie na telefonie.

## Open Risks & Assumptions

- Do czasu S-05 błędnie zapisanego wyniku nie da się poprawić w aplikacji, więc S-05 powinien wejść przed prawdziwym turniejem.
- Drugi ekran pokazuje zmiany dopiero po odświeżeniu albo własnym zapisie.
- Strona turnieju i pliki testów są wspólne z S-06, więc możliwy jest mały konflikt przy dołączaniu `master`.
- Klikania w ekranie nie sprawdza CI aż do etapu 2 planu testów.

## Success Criteria (Summary)

- Organizator zakłada turniej i zapisuje pierwszy wynik w mniej niż 2 minuty, a tabela zmienia się od razu.
- Kolejność zgadza się z ośmioma przykładami policzonymi ręcznie z zasad PRD, także dla cyklu A>B>C>A.
- Drugie konto dostaje dla cudzego meczu tę samą odpowiedź co dla nieistniejącego.
