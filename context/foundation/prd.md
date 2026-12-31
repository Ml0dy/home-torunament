---
project: "Domowy Turniej (Liga)"
version: 1
status: draft
created: 2026-12-22
context_type: greenfield
product_type: web-app
target_scale:
  users: small
  qps: low
  data_volume: small
timeline_budget:
  mvp_weeks: 2
  hard_deadline: 2027-01-04
  after_hours_only: true
---

# Domowy Turniej (Liga) — PRD

## Vision & Problem Statement

Organizacja małego turnieju ze znajomymi (np. wieczorny ping-pong) wymaga dziś skakania między dwoma narzędziami: osobną aplikacją do wygenerowania terminarza, w której nie da się wygodnie wpisywać wyników, oraz ręcznie utrzymywaną tabelą w Excelu. Każda korekta wyniku albo nieparzysta liczba graczy oznacza ręczne przeliczanie punktów i bilansu oraz pilnowanie, żeby każdy zagrał z każdym dokładnie raz.

Wgląd: dla małej grupy przy stole wartością jest połączenie terminarza i wyników w jednym miejscu — istniejące narzędzia robią jedno albo drugie. Druga rzecz, której status quo nie zapewnia: korekty są częste, więc poprawienie lub wyczyszczenie wyniku musi bezpiecznie i natychmiast dać poprawną tabelę, bez ręcznego przeliczania.

## User & Persona

**Główna persona: organizator domowego turnieju** — na start sam autor, prowadzący wieczorne rozgrywki ping-ponga ze znajomymi. Obsługuje aplikację z telefonu lub laptopa przy stole; uczestnicy nie mają kont. Sięga po aplikację w momencie startu wieczoru (skład, terminarz) i po każdym rozegranym meczu (wpisanie / korekta wyniku). Inni organizatorzy mogą założyć własne konta i prowadzić własne turnieje, ale produkt jest projektowany pod tę jedną personę.

## Success Criteria

Przepływ MVP:

1. Organizator loguje się (lub zakłada konto).
2. Tworzy turniej (nazwa).
3. Dodaje uczestników (np. 5 — imię/ksywa).
4. Klika „Rozpocznij turniej” → losowanie rozstawienia i terminarz w kolejkach (z pauzą przy nieparzystej liczbie).
5. Wpisuje wynik pierwszego meczu → tabela przelicza się natychmiast.
6. Poprawia lub czyści wynik → tabela ponownie poprawna.

### Primary

- Organizator zakłada turniej, generuje terminarz i wpisuje wynik pierwszego meczu w mniej niż 2 minuty, bez otwierania Excela.

### Secondary

- Cały prawdziwy wieczorny turniej ze znajomymi zostaje poprowadzony od początku do końca w aplikacji, bez żadnego innego narzędzia.

### Guardrails

- Poprawność terminarza: dla każdej liczby graczy 3–16 każdy gra z każdym dokładnie raz (n(n−1)/2 meczów), nikt nie gra dwa razy w tej samej kolejce, przy nieparzystym n każdy pauzuje dokładnie raz.
- Tabela zawsze zgodna z wynikami: po zapisaniu, korekcie lub wyczyszczeniu wyniku tabela nigdy nie pokazuje stanu nieaktualnego ani błędnie przeliczonego. Dotyczy to ekranu, na którym zapisano zmianę; drugi otwarty ekran pokazuje ją dopiero po odświeżeniu strony lub przy własnym zapisie (decyzja użytkownika z 2026-12-31).

## User Stories

### US-01: Organizator prowadzi turniej od składu do aktualnej tabeli

- **Given** zalogowany organizator z nowo utworzonym turniejem i 5 dodanymi uczestnikami
- **When** klika „Rozpocznij turniej”, wpisuje wynik pierwszego meczu, a potem go poprawia
- **Then** widzi terminarz w kolejkach (z jedną pauzą na kolejkę), a tabela po każdej zmianie pokazuje poprawnie przeliczone punkty i bilans

#### Acceptance Criteria

- Terminarz dla 5 graczy ma 10 meczów, każdy gracz pauzuje dokładnie raz.
- Po starcie nie da się dodać ani usunąć uczestnika ani ponownie wylosować terminarza.
- Wynik równy (np. 2 : 2) jest odrzucony z komunikatem.
- Po wyczyszczeniu wyniku tabela wraca do stanu sprzed jego zapisania.

## Functional Requirements

### Konto i dostęp

- FR-001: Organizator może założyć konto krótkim formularzem (e-mail + hasło) i od razu zostaje zalogowany; może się później logować e-mailem i hasłem. Priority: must-have
  > Socrates: Counter-argument considered: "rejestracja spowalnia pierwsze użycie przy stole". Resolution: kept; krótki formularz, bez potwierdzania e-maila w MVP, natychmiastowe zalogowanie po rejestracji.
- FR-002: Organizator widzi i modyfikuje wyłącznie własne turnieje, uczestników i wyniki. Priority: must-have
  > Socrates: Counter-argument considered: "przy jednym użytkowniku izolacja to nadmiar". Resolution: kept as must-have; rejestracja jest otwarta, więc obce konta mogą istnieć.

### Turnieje

- FR-003: Organizator może utworzyć turniej z nazwą. Priority: must-have
  > Socrates: No counter-argument; it stands as written.
- FR-004: Organizator może przeglądać listę własnych turniejów. Priority: must-have
  > Socrates: No counter-argument; it stands as written.
- FR-005: Organizator może edytować nazwę turnieju. Priority: nice-to-have
  > Socrates: Counter-argument considered: "opis to pole bez użycia". Resolution: opis usunięty z zakresu; zostaje tylko edycja nazwy (nice-to-have).
- FR-006: Organizator może usunąć turniej, także w trakcie; usunięcie kasuje terminarz, wyniki i uczestników. Turniej przed startem wymaga zwykłego potwierdzenia, turniej w trakcie — wpisania jego nazwy. Priority: must-have
  > Socrates: Counter-argument considered: "przypadkowe usunięcie w trakcie wieczoru". Resolution: kept; dla turnieju w trakcie potwierdzenie przez wpisanie nazwy.

### Uczestnicy

- FR-007: Organizator może przed startem dodawać, edytować i usuwać uczestników (imię/ksywa), z limitem 3–16 osób; imię musi być unikalne w turnieju (bez względu na wielkość liter i spacje na brzegach), duplikat jest odrzucany z komunikatem. Priority: must-have
  > Socrates: Counter-argument considered: "duplikaty imion psują czytelność tabeli i rozstrzyganie alfabetyczne". Resolution: unikalne imię w obrębie turnieju.

### Terminarz

- FR-008: Organizator może rozpocząć turniej — losowanie rozstawienia i wygenerowanie terminarza każdy-z-każdym w kolejkach z pauzą przy nieparzystej liczbie graczy; po starcie skład i terminarz są zablokowane. Priority: must-have
  > Socrates: No counter-argument; it stands as written.
- FR-009: Organizator może przeglądać terminarz podzielony na kolejki, z informacją, kto pauzuje. Priority: must-have
  > Socrates: Counter-argument considered: "przy stole liczy się 'kto teraz gra', pełny terminarz to przewijanie". Resolution: kept; dodany FR-014 (wyróżnienie najbliższego meczu) jako must-have.
- FR-014: Organizator widzi wyróżniony najbliższy nierozegrany mecz — pierwszy nierozegrany wg terminarza (najniższa kolejka, potem kolejność w kolejce). Priority: must-have
  > Socrates: Counter-argument considered: "'najbliższy' jest niejednoznaczny, gdy mecze grane są poza kolejnością". Resolution: deterministyczna reguła — pierwszy nierozegrany w kolejności terminarza.

### Wyniki i tabela

- FR-010: Organizator może zapisać wynik meczu w formacie a : b (liczby całkowite nieujemne, a ≠ b — wynik równy odrzucany z komunikatem). Priority: must-have
  > Socrates: Counter-argument considered: "małe punkty nie zawsze są znane". Resolution: kept; zawsze pełny wynik (przy nieznanych małych punktach organizator wpisuje np. 1 : 0). Koszt zaakceptowany.
- FR-011: Organizator może poprawić zapisany wynik (korekta nadpisuje wynik). Priority: must-have
  > Socrates: Counter-argument considered: "nie wiadomo, że wynik był zmieniany". Resolution: kept; historia zmian poza MVP (Non-Goals).
- FR-012: Organizator może wyczyścić wynik po potwierdzeniu (mecz wraca do stanu nierozegranego). Priority: must-have
  > Socrates: Counter-argument considered: "przypadkowe wyczyszczenie jednym kliknięciem". Resolution: kept; wymagane potwierdzenie.
- FR-013: Organizator widzi tabelę ligową przeliczaną automatycznie po każdej zmianie wyniku. Priority: must-have
  > Socrates: Counter-argument considered: "bezpośredni mecz komplikuje sortowanie przy 3+ graczach z równą liczbą punktów (możliwy cykl A>B>C>A)". Resolution: kept; reguła doprecyzowana w Business Logic.
- FR-015: Po rozegraniu wszystkich meczów organizator może przyciskiem uruchomić dogrywkę każdy-z-każdym dla grupy 3+ graczy z równą liczbą punktów; wyniki dogrywki ustalają wyłącznie kolejność tej grupy (nie zmieniają punktów ani bilansu w tabeli głównej); po starcie dogrywki korekty wyników głównego terminarza są zablokowane. Priority: nice-to-have
  > Socrates: Counter-argument considered: "dogrywka też może się zapętlić (cykl A>B>C>A)". Resolution: kept; przy cyklu w dogrywce decyduje bilans dogrywki, potem kryteria ogólne.

## Non-Functional Requirements

- Cały przepływ organizatora (logowanie → turniej → uczestnicy → start → wyniki → tabela) da się obsłużyć na ekranie telefonu bez poziomego przewijania, w aktualnych wersjach głównych przeglądarek mobilnych i desktopowych.
- Zapisany wynik, skład i terminarz przetrwają odświeżenie strony, zamknięcie przeglądarki i zalogowanie na innym urządzeniu — organizator nigdy nie traci potwierdzonego zapisu.

## Business Logic

Dla listy 3–16 uczestników aplikacja losuje rozstawienie i generuje kompletny terminarz każdy-z-każdym w kolejkach (z dokładnie jedną pauzą na gracza przy nieparzystej liczbie), a po każdym zapisie, korekcie lub wyczyszczeniu wyniku przelicza tabelę ligową (wygrana 1 pkt, porażka 0 pkt) z ustalonymi kryteriami rozstrzygania równej liczby punktów.

**Terminarz.** Wejście: zatwierdzona lista uczestników (3–16, unikalne imiona). Wynik: n(n−1)/2 meczów podzielonych na kolejki; w każdej kolejce nikt nie gra dwa razy; przy nieparzystym n w każdej kolejce dokładnie jeden gracz pauzuje i nikt nie pauzuje dwa razy. Rozstawienie jest losowane przy „Rozpocznij turniej”; od tej chwili skład i terminarz są niezmienne. Organizator widzi terminarz po kliknięciu „Rozpocznij turniej”, a najbliższy nierozegrany mecz (pierwszy wg kolejki, potem kolejności w kolejce) jest wyróżniony.

**Wynik i punktacja.** Wynik to para liczb całkowitych nieujemnych a : b, a ≠ b — remisów nie ma, wynik równy jest odrzucany z komunikatem. Zwycięzca dostaje 1 pkt, przegrany 0 pkt. Tabela pokazuje: punkty, rozegrane mecze, wygrane, porażki, małe punkty zdobyte / stracone i bilans (zdobyte − stracone). Uwzględniane są wyłącznie rozegrane mecze; wyczyszczony wynik nie liczy się w ogóle.

**Kolejność przy równej liczbie punktów:** (1) punkty; (2) mini-tabela — punkty zdobyte wyłącznie w rozegranych meczach między graczami z równą liczbą punktów (przy dwóch graczach = bezpośredni mecz); (3) bilans małych punktów w mini-tabeli, która jest liczona raz dla całej grupy, także gdy rozdzieli tylko część graczy; (4) ogólny bilans małych punktów; (5) ogólna liczba zdobytych małych punktów; (6) alfabetycznie po imieniu. Jeśli żaden mecz w grupie nie był jeszcze rozegrany, kryteria (2)–(3) są pomijane. Rozszerzenie (nice-to-have, FR-015): po rozegraniu wszystkich meczów organizator może rozstrzygnąć grupę 3+ graczy dogrywką każdy-z-każdym; jej wyniki porządkują tylko tę grupę (przy cyklu decyduje bilans dogrywki, potem kryteria ogólne), a po jej starcie główny terminarz jest zablokowany do korekt.

## Access Control

- **Model:** logowanie e-mail + hasło, samodzielna rejestracja. Jedna płaska rola: organizator. Brak ról admin/member/guest.
- **Własność danych:** każdy organizator widzi, edytuje i usuwa wyłącznie własne turnieje, uczestników i wyniki.
- **Uczestnicy turnieju** nie mają kont i nie logują się.
- **Niezalogowany użytkownik** wchodzący na chronioną stronę → przekierowanie do logowania.
- **Inne zalogowane konto** próbujące otworzyć cudzy turniej (UI lub API) → odpowiedź „nie znaleziono”; nie ujawnia, że zasób istnieje.
- **Po MVP:** link podglądu tylko do odczytu z tokenem w URL, dostępny bez logowania (decyzja użytkownika: odłożone, w MVP tylko izolacja).

## Non-Goals

- **Inne formaty i dyscypliny** — brak trybu pucharowego / drabinki, fazy grupowej, trybu mieszanego, zasad setowych ping-ponga i pola „dyscyplina”; MVP to wyłącznie liga każdy-z-każdym z uniwersalnym wynikiem a : b.
- **Konta uczestników i publiczny podgląd** — uczestnicy nie mają kont; link podglądu tylko do odczytu z tokenem (i kod QR) dopiero po MVP.
- **Historia i statystyki** — brak historii zmian wyników, rankingu między turniejami (np. Elo) i statystyk graczy; korekta nadpisuje wynik.
- **Funkcje AI w produkcie** — świadoma decyzja: wartością jest niezawodność terminarza i tabeli; np. parser wyników z czatu może pojawić się później.
- **Natywna aplikacja mobilna** — tylko web, obsługiwalny na telefonie.
- **Turnieje powyżej 16 graczy** — wymagałyby faz grupowych.
- **Potwierdzanie e-maila i reset hasła** — poza MVP; rejestracja to krótki formularz z natychmiastowym zalogowaniem.
- **Odświeżanie na żywo** — drugi otwarty ekran nie aktualizuje się sam; przydatne przy kilku meczach naraz, ale dopiero po MVP.
- **Ogłoszenie końca turnieju** — zwycięzcę pokazuje tabela; nie ma osobnego stanu „zakończony”.

## Open Questions

Brak nierozstrzygniętych pytań. Oba pytania z opisu pomysłu zostały rozstrzygnięte podczas kształtowania: remis jest niedozwolony (wynik równy odrzucany); usunięcie turnieju w trakcie jest dozwolone po potwierdzeniu wpisaniem jego nazwy. Kontrola jakości kształtowania: accepted, bez luk.
