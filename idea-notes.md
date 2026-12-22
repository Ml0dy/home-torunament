## Domowy Turniej (Liga) - MVP

### Główny problem

Organizacja małego turnieju ze znajomymi (np. ping-pong) wymaga dziś skakania między dwoma narzędziami: osobną aplikacją do wygenerowania terminarza (gdzie nie da się wygodnie wpisywać wyników) oraz ręcznie utrzymywaną tabelą w Excelu. Każda korekta wyniku albo nieparzysta liczba graczy oznacza ręczne przeliczanie punktów, bilansu i pilnowanie, żeby każdy zagrał z każdym dokładnie raz.

### Użytkownik docelowy

Organizator małych, domowych lub towarzyskich turniejów (na start ja sam, podczas wieczornych rozgrywek ping-ponga ze znajomymi). Aplikację obsługuje jedna zalogowana osoba (np. z telefonu lub laptopa przy stole) — uczestnicy nie muszą zakładać kont.

### Logika biznesowa (w jednym zdaniu)

Na podstawie listy 3–16 uczestników aplikacja deterministycznie losuje i generuje kompletny terminarz ligowy każdy-z-każdym (z poprawnym podziałem na kolejki oraz pauzą przy nieparzystej liczbie graczy) i automatycznie przelicza tabelę po każdym zapisaniu lub edycji wyniku meczu.

### Najmniejszy zestaw funkcjonalności (10xBuilder)

- **Kontrola dostępu:** Proste logowanie organizatora (e-mail + hasło). Każdy użytkownik widzi, edytuje i usuwa wyłącznie własne turnieje, uczestników i wyniki.
- **Zarządzanie turniejem (CRUD):** Tworzenie turnieju (nazwa, opcjonalnie dyscyplina), przeglądanie listy własnych turniejów, edycja nazwy/opisu oraz usuwanie turnieju.
- **Zarządzanie uczestnikami (CRUD):** Przed startem turnieju dodawanie, edycja i usuwanie uczestników (imię/ksywa) — walidacja zakresu od 3 do 16 osób. Po wygenerowaniu terminarza skład zostaje zablokowany.
- **Losowanie i generowanie terminarza (deterministyczna logika):**
  - Przycisk „Rozpocznij turniej” losuje kolejność rozstawienia uczestników (żeby pary nie były zawsze ułożone według kolejności wpisania), a następnie uruchamia algorytm kołowy (_round-robin_ / metoda koła):
    - każdy uczestnik gra z każdym pozostałym dokładnie raz ($n(n-1)/2$ meczów),
    - dla parzystej liczby graczy każda kolejka zawiera $n/2$ meczów bez duplikatów graczy w jednej kolejce,
    - dla nieparzystej liczby graczy w każdej kolejce dokładnie jeden gracz otrzymuje pauzę (wolny los / BYE) i nikt nie pauzuje dwa razy.
  - Przełączenie statusu turnieju na `W trakcie` blokuje zmianę listy uczestników i ponowne losowanie terminarza.
- **Wpisywanie i korekta wyników (CRUD):** Uniwersalny format wyniku `liczba : liczba` (liczby całkowite nieujemne, bez zaszywania zasad setowych ping-ponga). Organizator może zapisać wynik meczu, poprawić błędnie wpisany wynik albo go wyczyścić (powrót meczu do stanu nierozegranego).
- **Automatyczna tabela ligowa:** Deterministycznie przeliczana na podstawie wszystkich zapisanych wyników:
  - punkty (3 za wygraną, 1 za remis, 0 za porażkę),
  - rozegrane mecze, wygrane / remisy / porażki,
  - małe punkty zdobyte / stracone oraz bilans (`zdobyte - stracone`),
  - jasna kolejność sortowania przy remisie punktowym: (1) punkty, (2) bilans małych punktów, (3) większa liczba zdobytych małych punktów, (4) alfabetycznie po nazwie uczestnika.

### Co NIE wchodzi w zakres MVP (i przyszłe bloki certyfikacji)

- **Poza MVP:** Brak integracji AI (świadoma decyzja — w tym problemie kluczowa jest niezawodność terminarza i tabeli, a nie LLM), brak trybu pucharowego / drabinki i fazy grupowej, brak dedykowanych zasad setowych dla ping-ponga (np. do 11 i przewagi), brak kont dla uczestników, brak aplikacji mobilnej (tylko web).
- **Na później — 10xArchitect (moduł 4):**
  - Publiczny widok tabeli i terminarza „tylko do odczytu” (unikalny link + kod QR dla znajomych bez logowania, oddzielenie uprawnień i cache odczytu).
  - Tryb Puchar (pojedyncza eliminacja z wolnym losem dla 3–16 osób) oraz tryb mieszany (grupy → puchar).
  - Historia i globalny ranking graczy między wieloma turniejami (np. Elo).
  - Opcjonalne rozszerzenie AI: parser wyników/uczestników z wklejonej wiadomości z czatu grupowego (z ewaluacją poprawności JSON).
- **Na później — 10xChampion (moduł 5):**
  - Pipeline CI/CD (lint, build, testy jednostkowe algorytmu terminarza i tabeli, testy E2E na PR + automatyczne wdrożenie).
  - Automatyczne smoke-testy po wdrożeniu oraz automatyzacje AI w procesie PR-ów.

### Dokumenty kontekstowe i wdrożenie (10xBuilder)

- **Artefakty w repo:** `idea-notes.md`, `prd.md`, `infrastructure.md`, `roadmap.md`, `test-plan.md`.
- **Wdrożenie:** Prosty deploy full-stackowego MVP w chmurze pod publiczny URL.

### Wstępne ryzyka do `test-plan.md`

- **Błędny terminarz (brakujące pary, duplikaty meczów, zły rozkład pauz):** Testy jednostkowe generatora _round-robin_ dla przypadków granicznych i różnych liczebności (3, 4, 5, 6, 7, 16 graczy) — weryfikacja, że liczba meczów wynosi $n(n-1)/2$, nikt nie gra sam ze sobą, nikt nie gra dwa razy w tej samej kolejce, a przy nieparzystym $n$ każdy pauzuje dokładnie raz.
- **Błędne przeliczanie tabeli po korekcie lub wyczyszczeniu wyniku:** Testy jednostkowe kalkulatora tabeli obejmujące wygraną, remis, porażkę, poprawienie wcześniej wpisanego wyniku, wyczyszczenie wyniku oraz rozstrzyganie remisów punktowych.
- **Naruszenie spójności stanu po starcie turnieju oraz izolacja kont:** Test E2E weryfikujący kluczową ścieżkę użytkownika (logowanie → utworzenie turnieju → dodanie 5 uczestników → wygenerowanie terminarza → wpisanie i korekta wyników → sprawdzenie aktualnej tabeli) oraz weryfikację, że drugie zalogowane konto nie ma dostępu do cudzego turnieju (ani w UI, ani przez API).

### Kryteria sukcesu

- Wygenerowany terminarz dla dowolnej liczby graczy z zakresu 3–16 przechodzi wszystkie testy poprawności (kompletność par, brak duplikatów, poprawna pauza przy nieparzystej liczbie).
- Organizator może założyć turniej, wygenerować terminarz i wpisać wynik pierwszego meczu w mniej niż 2 minuty, bez konieczności otwierania Excela.
- Każda zmiana lub wyczyszczenie wyniku natychmiast i poprawnie aktualizuje tabelę ligową (w 100% zgodną z testami jednostkowymi).
