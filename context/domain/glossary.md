# Słownik domeny

Krótka ściąga dla ludzi i agentów. Dowody i cytaty: `context/domain/01-domain-distillation.md`.

| Termin          | Co znaczy                                                       | Nazwa w kodzie                 | Nie nazywaj tak                                      |
| --------------- | --------------------------------------------------------------- | ------------------------------ | ---------------------------------------------------- |
| Organizator     | właściciel konta i turniejów                                    | `owner_id`, `user`             | admin, gracz                                         |
| Turniej         | skład, terminarz i wyniki jednej rozgrywki                      | `Tournament`                   | liga, rozgrywka                                      |
| Uczestnik       | osoba w składzie, bez konta                                     | `Participant`                  | użytkownik, zawodnik                                 |
| Gracz           | uczestnik, gdy mowa o meczach, pauzie i tabeli                  | `player`                       | użytkownik                                           |
| Skład           | uczestnicy turnieju, niezmienni od startu                       | `roster`                       | lista, drużyna                                       |
| Start turnieju  | losowanie, zapis terminarza i zamknięcie składu                 | `startTournament`, `startedAt` | utworzenie turnieju                                  |
| Terminarz       | wszystkie mecze każdy z każdym, w kolejkach                     | `schedule`                     | drabinka, plan                                       |
| Kolejka         | mecze, w których nikt nie gra dwa razy                          | `round`                        | runda (tak nazywamy etap drabinki)                   |
| Pauza           | kolejka bez meczu dla jednego gracza                            | `pausing`                      | wolny los (to pojęcie z drabinki)                    |
| Najbliższy mecz | pierwszy nierozegrany według terminarza                         | `nextMatch`                    | bieżący, aktywny                                     |
| Wynik           | dwie różne liczby a : b albo brak wyniku                        | `firstScore`, `secondScore`    | punkty; `SaveResult` to powodzenie zapisu, nie wynik |
| Korekta         | zastąpienie zapisanego wyniku                                   | `correctResult`                | edycja meczu                                         |
| Wyczyszczenie   | powrót meczu do nierozegranych                                  | `clearResult`                  | usunięcie meczu                                      |
| Punkty          | 1 za wygraną, 0 za porażkę                                      | `points`                       | małe punkty, `score`                                 |
| Małe punkty     | liczby z wyników meczów                                         | `scored`, `conceded`           | punkty                                               |
| Bilans          | małe punkty zdobyte minus stracone                              | `balance`                      | różnica bramek                                       |
| Tabela          | kolejność graczy policzona z wyników, nigdy nie zapisywana      | `standings`                    | ranking, wyniki                                      |
| Mini-tabela     | punkty i bilans z meczów między graczami z równą liczbą punktów | `mini`                         | dogrywka                                             |
| Remis           | równy wynik meczu, niedozwolony                                 | `score-draw`                   | równa liczba punktów w tabeli                        |
