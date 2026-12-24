# Praca z gitem na dwóch torach

Zasady dla każdej sesji Claude i dla użytkownika. Merge do `master` od razu nakłada migracje na produkcyjną bazę i wdraża aplikację, dlatego na `master` trafia tylko gotowa, sprawdzona praca.

## Tory

|                | Tor A: logika                                     | Tor B: wygląd                                                                    |
| -------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| Folder         | `KursAi`                                          | `KursAi-ui`                                                                      |
| Teraz          | S-02, `feat/tournament-participants`              | S-08, `feat/gray-green-theme`                                                    |
| Potem          | S-03 → S-04 → S-05                                | S-07, strona główna, S-06 (po S-03)                                              |
| Własne pliki   | `supabase/`, `src/lib/services/`, strona turnieju | `src/styles/`, `src/components/ui/`, `Layout`, `Topbar`, panel, ekrany logowania |
| Port aplikacji | 4321                                              | 4322                                                                             |

- Jedna sesja pracuje w jednym folderze i na jednym branchu. Nie zmienia plików, commitów ani branchy drugiego toru.
- Potrzebna zmiana w cudzym pliku: powiedz o niej użytkownikowi. Robi ją właściciel albo osobny mały PR.
- Lokalna baza jest wspólna. Bez `supabase db reset` i `supabase stop`. Migracje dodaje jeden tor naraz, teraz A; gdy potrzebuje jej B (np. S-06), najpierw uzgadnia to użytkownik.

## Branch

- Jeden wycinek to jeden branch i jeden PR. Nazwa: `feat/<change-id>`, a dla mniejszych prac `fix/…`, `docs/…` lub `chore/…`.
- Nowy branch powstaje z aktualnego `origin/master`.
- Bez commitów i pushy prosto na `master`.

## Commity

- Format: `<typ>(<change-id>): <co się zmienia>`, po polsku. Typy: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`. Faza planu ma na końcu `(pN)`.
- Pliki dodawaj po nazwie, nigdy `git add -A` ani `git add .`.
- Przed commitem przechodzą kontrole z planu fazy.
- Commit, push i PR wymagają zgody użytkownika. Bez `--no-verify`.

## Aktualizacja brancha

- Dołącz `master` po każdym merge'u drugiego toru oraz tuż przed otwarciem PR-a: `git fetch`, potem `git merge origin/master`.
- Używaj merge, nie rebase, i nigdy `push --force`: plany zapisują numery commitów, a rebase je zmienia.
- Po dołączeniu uruchom `npm ci`, jeśli zmienił się `package-lock.json`, i powtórz kontrole.
- Konflikty:
  - **Kod:** zachowaj obie zmiany. Gdy się wykluczają, zapytaj użytkownika.
  - **`package-lock.json`:** weź wersję z `master` i uruchom `npm install`.
  - **`roadmap.md`:** każdy tor zmienia tylko swój wycinek, więc zachowaj statusy z obu stron.
  - **Własna migracja starsza niż ostatnia na `master`:** zmień jej znacznik czasu, zanim trafi na `master`. W lokalnej bazie jest już zapisana pod starym numerem, więc najpierw ustal z użytkownikiem, jak ją uzgodnić.

## PR i merge

1. Przegląd `/10x-impl-review` i poprawki.
2. Dołączony `master`, zielone `ci` i `smoke` na ostatnim commicie.
3. Opis i commit message ze skilla `merge-message`.
4. Merge dopiero na wyraźne polecenie użytkownika, zawsze jako merge commit, bez squash.
5. Tylko jeden PR naraz. Drugi tor czeka na zakończone wdrożenie, dołącza `master` i czeka na nowe CI.
6. Po wdrożeniu sesja, która mergowała, sprawdza run i działanie strony.

**Obecna kolejność:** S-08 trafia na `master` przed fazą 3 z S-02. Fazy 1 i 2 z S-02 nie czekają.

## Po merge'u

- Archiwizacja `/10x-archive` trafia na `master` osobnym małym PR-em `chore/<change-id>-archive`, zanim powstanie następny branch. Dzięki temu nowy wycinek zaczyna się czysto.
- Tor zostaje w swoim folderze: `git fetch`, potem `git switch -c feat/<następny> origin/master`.
- Zmergowany branch usuwamy za zgodą użytkownika, lokalnie i na GitHubie.

## Gdy coś się zepsuje

- **Czerwone CI:** poprawka na tym samym branchu, bez merge'a.
- **Zepsuta produkcja:** najpierw poprawka lub `git revert -m 1 <merge>` na nowym branchu, przez PR. Rewert nie może usunąć ani zmienić migracji.
- **Nieudane wdrożenie migracji:** README, sekcja „Deployment”.
