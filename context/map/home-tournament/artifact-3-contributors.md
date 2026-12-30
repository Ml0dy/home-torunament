# Współtwórcy: kto zna kontekst

Raport roboczy do `repo-map.md`. Stan: `e041f04`, 2026-12-30.

**Źródło:** `git log --no-merges`, cała historia (22–29 grudnia 2026).

## Kto pracował

| Autor     | Commity | Tematy                                         |
| --------- | ------- | ---------------------------------------------- |
| `Ml0dy`   | 90      | wszystkie obszary                              |
| `jwosiak` | 1       | prawdopodobnie ta sama osoba, do potwierdzenia |

- Każdy z 91 commitów ma agenta (Claude) jako współautora. Autorem jest zawsze człowiek.
- To projekt jednej osoby, więc wiedza w jednej głowie jest tu normą. Ranking autorów niczego nie wnosi.

## Gdzie zapisano decyzje

Zamiast drugiej osoby zapytaj dokumenty. Dla pięciu wrażliwych obszarów:

| Obszar                  | Najpierw przeczytaj                                                                                                | PR-y         |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ | ------------ |
| start i zamrożony skład | `context/archive/2026-12-24-start-tournament-schedule/`                                                            | #26          |
| zapis i poprawa wyniku  | `context/archive/2026-12-26-first-result-live-standings/`, `context/archive/2026-12-27-correct-and-clear-results/` | #36, #37     |
| skład i błędy API       | `context/archive/2026-12-24-tournament-participants/`                                                              | #23          |
| izolacja kont           | `context/archive/2026-12-23-own-tournaments/`                                                                      | #13, #15     |
| wdrożenie i migracje    | `context/deployment/deploy-plan.md`                                                                                | #2, #15, #34 |

Reguły produktu rozstrzyga `context/foundation/prd.md`, a powtarzające się pułapki opisuje `context/foundation/lessons.md`.

## Niewiadome

- Decyzje podjęte tylko w rozmowie z agentem i niezapisane w `context/` są nie do odtworzenia.
- Dokumenty w archiwum opisują stan z dnia zmiany. Przed użyciem porównaj je z kodem.
