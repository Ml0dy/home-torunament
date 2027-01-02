# Mapa okazji

## Kontekst

- **Projekt:** Domowy Turniej (Liga). Jeden organizator-programista i sesje Claude Code na dwóch torach (`context/foundation/git-workflow.md`).
- **Ograniczenie danych:** tylko treść publicznego repozytorium i jego PR-ów. Bez danych z produkcyjnej bazy, sekretów i danych firmowych.
- **Data:** 2027-01-02. Liczby pochodzą z 43 zmergowanych PR-ów i z `context/archive/`.

## Mapa

| Nr  | Sygnał                                                            | Gotowa odpowiedź                                                          | Cienki helper                                       | Pierwsza użyteczna wersja                              | Ryzyko danych                             | Kierunek                | Ocena użytkownika |
| --- | ----------------------------------------------------------------- | ------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------- | ----------------------- | ----------------- |
| 1   | Przegląd trzeba uruchomić ręcznie, a na PR-ze nie ma po nim śladu | `/10x-impl-review`, `/code-review --comment`, Claude Code Action, Copilot | Recenzent, który zna zasady projektu i komentuje PR | Lokalny skrypt: diff na wejściu, ocena na wyjściu      | Publiczny kod, tylko odczyt               | Review / CI gate        | must-have         |
| 2   | Zmiana samych dokumentów uruchamia pełne wdrożenie                | Warunki w GitHub Actions                                                  | Niepotrzebny                                        | Pominięcie wdrożenia, gdy zmieniły się tylko dokumenty | Brak danych, ale zmiana dotyczy produkcji | Zmiana w istniejącym CI | ważne             |
| 3   | Rzeczy niesprawdzone zostają w opisach PR-ów                      | Checkboxy i issues na GitHubie                                            | Jedna lista zebrana z opisów PR-ów                  | Skrypt tworzący listę w Markdown z linkami             | Publiczne opisy, tylko odczyt             | Narzędzie wewnętrzne    | ważne             |
| 4   | Skille kursu różnią się od oryginału                              | `10x sync`, ręczne porównanie                                             | Niepotrzebny                                        | Brak                                                   | Brak                                      | Czekamy                 | nie przeszkadza   |

### Dowody

1. **Review.** Żaden z 43 PR-ów nie ma komentarza ani review na GitHubie. W archiwum 8 z 10 zmian ma raport z przeglądu. Nie mają go `home-page-theme` i `app-logo`, a `app-logo` (#44) dodało 737 linii. Gdy przegląd się odbywa, znajduje prawdziwe problemy, np. podwójne odświeżanie sesji w S-01.
2. **Wdrożenia.** 22 z 43 PR-ów zmieniły tylko dokumenty, instrukcje lub narzędzia agenta. Ostatnie przebiegi na `master` trwały od 3,5 do prawie 6 minut, a według `git-workflow.md` następny PR czeka na koniec wdrożenia.
3. **Sprawdzenia.** 19 z 43 opisów ma punkt „Niesprawdzone”, a #13, #36 i #37 mają razem 5 pustych checkboxów. Nie wiadomo, co sprawdzono później bez odznaczenia. Część punktów to świadomie przyjęte ograniczenia, a nie zaległości.
4. **Skille.** Przy aktualizacji do M5L1 CLI pominęłoby 67 plików, które różnią się od oryginału. Użytkownikowi to nie przeszkadza.

## Wybrany kandydat

**Helper:** Recenzent PR-ów

**Czyta:** tytuł, opis i diff PR-a oraz zasady projektu: `CLAUDE.md` i `context/foundation/lessons.md`.

**Zwraca:** krótką ocenę po polsku: werdykt oraz listę problemów z wagą, plikiem i uzasadnieniem. Pierwsza wersja wypisuje ją w terminalu. Następna umieszcza ją jako komentarz pod PR-em.

**Nie robi:** nie blokuje merge'a, nie poprawia kodu, nie zatwierdza PR-ów i nie zastępuje testów ani `/10x-impl-review`, który porównuje kod z planem. Nie ma własnej bazy ani panelu.

**Ryzyko danych:** kod i opisy PR-ów są publiczne, ale trafiają do dostawcy modelu. Skrypt nie czyta `.env` ani `.dev.vars`. W CI klucz API ma limit wydatków, a treść PR-a jest danymi, nie poleceniami dla agenta.

**Po czym poznamy, że działa:** uruchamiamy go na kilku starych PR-ach i porównujemy z raportami z `context/archive/*/reviews/`. Liczymy trafione ostrzeżenia, fałszywe alarmy i koszt jednego przeglądu. Porównanie wymaga diffu sprzed poprawek z przeglądu, bo zmergowany kod już je zawiera.

## Dlaczego ten

- Powtarza się przy każdym PR-ze, a użytkownik uznał go za konieczny.
- Łączy dwa źródła: PR na GitHubie i zasady zapisane w repozytorium.
- Da się go sprawdzić lokalnie, bez zmian w CI.
- Gotowe narzędzia też to potrafią. Własna wersja ma sens tylko wtedy, gdy znajomość zasad projektu daje lepsze uwagi, oraz jako projekt z lekcji M5L2 i M5L3. Jeśli nie wypadnie lepiej, używamy gotowego.

## Co z pozostałymi

- **Sygnał 2: osobna mała zmiana w CI, bez helpera.** Kontrole PR-a zostają, pomijamy tylko wdrożenie. Uwaga: CI traktuje ostatni zielony przebieg na `master` jako ostatnie wdrożenie i z nim porównuje migracje. Pominięcie nie może ukryć zmian, które czekają na wdrożenie.
- **Sygnał 3: po recenzencie.** Najpierw jednorazowa lista i decyzja przy każdym punkcie: sprawdzić, założyć issue albo przyjąć. Skrypt tylko wtedy, gdy lista znów urośnie.
- **Sygnał 4: nic nie robimy.** Wracamy, jeśli pojawi się drugie repozytorium z tymi samymi skillami.

## Następny kierunek

Review / CI gate: lokalny agent (M5L2), potem komentarz w GitHub Actions (M5L3). Blokowanie merge'a rozważamy dopiero po porównaniu wyników na prawdziwych PR-ach.
