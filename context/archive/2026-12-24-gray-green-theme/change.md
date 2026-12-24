---
change_id: gray-green-theme
title: Szaro-zielony wygląd panelu i wspólne komponenty
status: archived
created: 2026-12-24
updated: 2026-12-24
archived_at: 2026-12-24T09:33:50Z
---

## Notes

- **Widok:** panel (`src/pages/dashboard.astro`) z `Topbar` i `Banner`.
- **Źródło tokenów:** `src/styles/global.css`; wartości i czcionki z `context/foundation/design.md`.
- **Wariant kontraktu:** starter z martwym plikiem tokenów. Rozszerzamy istniejące tokeny shadcn, bez drugiego `shadcn init`.
- **Poza zakresem:** strona turnieju (S-02), ekrany logowania i strona główna (S-07).
- **Bez `research.md`:** `/10x-research` nie był uruchomiony. Zarzuty z audytu `/10x-ui` są w `plan.md`, sekcja „Charges”.
- **Dodane w fazie 4 na prośbę użytkownika:** puste pole nazwy pokazuje polski komunikat aplikacji zamiast dymka przeglądarki (`novalidate`).
