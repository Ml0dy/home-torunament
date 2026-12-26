---
change_id: delete-tournament
title: Usuwanie własnego turnieju z testami izolacji i blokad (S-06, etap 4)
status: archived
created: 2026-12-26
updated: 2026-12-26
archived_at: 2026-12-26T17:44:47Z
---

## Notes

S-06 z roadmapy razem z etapem 4 z context/foundation/test-plan.md (ryzyka 5, 6 i 7). Najpierw git fetch i branch feat/delete-tournament od origin/master. Pierwsza faza to mała migracja z prawem do usuwania własnego turnieju i testem w scripts/rls.mjs (TDD), wysłana na master osobnym małym PR-em, bo równolegle pierwszy terminal robi S-04 i czeka na nią ze swoją migracją. Zachowaj kolejność blokad z funkcji start_tournament. Na stronie turnieju dodaj tylko własny komponent na dole; terminarza, tabeli i wyników nie zmieniaj.
