---
change_id: refactor-opportunities
title: Które problemy zapisu tablicy tldraw warto naprawić i w jakiej kolejności
status: plan_reviewed
created: 2026-12-30
updated: 2026-12-31
archived_at: null
---

## Notes

Zadanie z modułu 4, lekcji 4 (M4L4). Badany kod to publiczne repozytorium [tldraw/tldraw](https://github.com/tldraw/tldraw), commit `4ef85f27`. Ścieżki `packages/…` i `apps/…` dotyczą jego, a nie projektu, w którym leży ten plik.

Intencja: mamy analizę tego repozytorium, która dokumentuje dług techniczny i ryzyka strukturalne: `context/changes/board-save-flow/research.md`. Ta zmiana odpowiada na pytanie, które tamta analiza celowo zostawiła otwarte: KTÓRE z tych problemów warto naprawić, w jakim docelowym kształcie i w jakiej kolejności.

- Eksplorujemy każdy zapisany problem w kodzie i historii, a potem porządkujemy je jako refactor opportunities.
- Zmiana przebiega etapami: eksploracja → decyzja i plan → implementacja.
- Na etapie eksploracji nie dzieje się żaden refaktor i nie zapada żadna decyzja.
- Wynik eksploracji: `research.md` tej zmiany, zakończony rankingiem opcji z trade-offami.
- Najpierw lektura raportu. Decyzja, co realizujemy, zapada na etapie planowania, a refaktor rusza dopiero według przyjętego planu.
