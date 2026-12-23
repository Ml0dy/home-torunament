---
name: merge-message
description: Przygotowuje commit message dla merge'a PR-a oraz schludny, jasny opis PR-a po polsku, a po zgodzie zapisuje opis na GitHubie. Użyj zawsze, gdy użytkownik uznaje etap, wycinek roadmapy albo PR za skończony i zbliża się merge do master, np. "etap skończony", "zamykamy S-02", "mergujemy", "PR gotowy", "zrób opis PR-a", "commit message do merge'a", także gdy nie prosi wprost o tekst. Użyj też tuż przed każdym poleceniem gh pr merge. Nie używaj do zwykłych commitów w trakcie pracy ani do przeglądu kodu.
---

# Commit message i opis PR-a na koniec etapu

Wynikiem są dwa teksty dla jednego PR-a: wiadomość merge commita i opis PR-a. Wiadomość zostaje na stałe w `git log` i ma po miesiącach powiedzieć jednym spojrzeniem, co etap wniósł. Opis czyta się teraz, przed decyzją o merge'u: co się zmienia, co się stanie po merge'u i co trzeba jeszcze zrobić.

## 1. Zbierz fakty

Ustal PR: podany numer albo PR bieżącego brancha (`gh pr view`). Gdy PR-a nie ma, przygotuj oba teksty i zaproponuj jego otwarcie; bez zgody nie wypychaj brancha i nie otwieraj PR-a.

```bash
gh pr view <N> --json number,title,body,state,baseRefName,headRefName,headRefOid,url
gh pr checks <N>
git fetch -q && git log --format='%h %s%n%b' origin/<base>..<headRefOid>
git diff --stat origin/<base>...<headRefOid>
git status -sb
gh issue list --state open --search "S-<NN> in:title"   # issue wycinka, potem gh issue view <issue>
```

Jeśli branch odpowiada zmianie w `context/changes/<change-id>/`, przeczytaj `change.md`, `plan-brief.md`, sekcję `## Progress` w `plan.md` i `reviews/`. Numer wycinka (`S-NN`) znajdziesz w `context/foundation/roadmap.md`, a jego kryteria akceptacji w issue o tytule `[S-NN] …`.

Opieraj się na diffie, a nie na planie czy starym opisie: plan mówi, co miało powstać, a opis mógł się zestarzeć po poprawkach. Przeczytaj diff wszędzie tam, gdzie z nazw plików i commitów nie wynika jasno skutek.

Zauważ i powiedz użytkownikowi, zanim pokażesz teksty, jeśli:

- CI jest czerwone, trwa albo dotyczy starszego commita,
- lokalnie są niewypchnięte commity lub niezacommitowane pliki należące do etapu,
- w planie zostały otwarte kroki, które powinny być zrobione przed merge'em,
- PR jest już zmergowany. Wtedy wiadomości merge commita nie zmieniaj, bo wymagałoby to przepisania historii `master`; zaproponuj tylko opis.

## 2. Napisz commit message

```
Merge pull request #<N>: <co wniósł etap> (<S-NN>)

<1–3 zdania: co można teraz zrobić i ważne skutki, np. migracja bazy lub zmiana wdrożenia>

<Closes #<issue> albo Refs #<issue>>
```

- Pierwszy wiersz ma do 72 znaków i nazywa wynik, a nie czynność: „własne turnieje organizatora”, nie „zmiany w dashboard.astro”. Początek `Merge pull request #<N>:` zostaje, bo tak wygląda cała historia `master`, a z numeru łatwo wrócić do PR-a.
- Wycinek z roadmapy (`S-NN`) podaj, jeśli etap go dotyczy.
- Bez listy plików i commitów: są w historii.

**Przykład**

```
Merge pull request #21: skład turnieju przed startem (S-02)

Organizator dodaje, edytuje i usuwa uczestników (3–16, unikalne imiona).
Wdrożenie nakłada migrację tworzącą tabelę participants.

Closes #6
```

## 3. Napisz opis PR-a

```markdown
<1–2 zdania: co ten etap daje organizatorowi albo projektowi>

## Co się zmienia

- <3–6 punktów; najpierw to, co widać w aplikacji, potem baza, CI i dokumentacja>

## Przed merge'em

- [ ] <to, co musi zrobić lub potwierdzić człowiek>

## Po merge'u

- <skutki: migracja produkcyjnej bazy, wdrożenie, kroki ręczne>

## Sprawdzone

- <co faktycznie przeszło i gdzie: CI, lokalnie, ręcznie przez użytkownika>
- Niesprawdzone: <co zostało, jeśli coś takiego jest>

<Closes #<issue> albo Refs #<issue>>
<link do planu: `context/changes/<change-id>/`>
```

- Pomiń sekcję, w której nie ma nic do powiedzenia. Mały PR to często dwa zdania i lista.
- Pisz prostym językiem i pełnymi zdaniami. Czytelnik nie był przy pracy, więc wyjaśnij skutek, a nie nazwę mechanizmu, i nie używaj etykiet z rozmowy ani z przeglądu (np. „F3”).
- W „Sprawdzone” podawaj tylko to, na co masz dowód w CI, planie lub rozmowie. Jeśli kroku nie dało się sprawdzić przed merge'em, napisz to wprost, bo od tego zależy decyzja.
- Zachowaj z obecnego opisu to, co dodał człowiek: zaznaczone pola, zrzuty ekranu, linki, powiązane issue. Pola nie odhaczaj, dopóki użytkownik nie potwierdzi.
- `Closes #<issue>` dodaj tylko wtedy, gdy merge naprawdę kończy to issue. Zamyka się ono automatycznie, więc gdy jakieś kryterium da się potwierdzić dopiero po wdrożeniu, napisz `Refs #<issue>` i przypomnij o zamknięciu issue po sprawdzeniu. W obu tekstach użyj tego samego słowa.
- Nie wpisuj sekretów, adresów e-mail ani innych danych osobowych: opis i historia mogą być publiczne.
- Dodaj wiersze atrybucji, jeśli wymagają ich instrukcje sesji.

## 4. Pokaż, zapytaj, zapisz

Pokaż oba teksty w całości w blokach kodu, a przy zmianie istniejącego opisu dodaj zdanie o tym, co się w nim zmieniło. Potem zapytaj o zgodę na zapisanie opisu (i nowego tytułu PR-a, jeśli go proponujesz). Poprawki wprowadź i pokaż ponownie.

Po zgodzie pobierz opis jeszcze raz. Jeśli zmienił się od kroku 1, nie nadpisuj go: połącz zmiany i pokaż wynik. Zapisz teksty do plików tymczasowych poza repo i użyj ich, bo wklejanie do polecenia psuje cudzysłowy i polskie znaki:

```bash
gh pr edit <N> --body-file <opis.md>
```

Na koniec podaj gotowe polecenie:

```bash
gh pr merge <N> --merge --match-head-commit <headRefOid> --subject "<pierwszy wiersz>" --body-file <tresc.md>
```

`--match-head-commit` zatrzyma merge, jeśli po przygotowaniu tekstu ktoś coś dopchnął.

Ten skill nie merguje. W tym repo merge do `master` nakłada migracje na produkcyjną bazę i wdraża aplikację, więc zgoda na opis nie jest zgodą na merge. Merge wykonaj tylko na osobne, wyraźne polecenie użytkownika.
