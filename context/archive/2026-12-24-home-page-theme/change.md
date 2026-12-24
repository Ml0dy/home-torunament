---
change_id: home-page-theme
title: Szaro-zielona strona główna
status: archived
created: 2026-12-24
updated: 2026-12-24
archived_at: 2026-12-24T09:54:26Z
---

## Notes

- **Widok:** strona główna (`src/components/Welcome.astro`), z zalogowaniem i bez.
- **Źródło tokenów:** `src/styles/global.css` i `context/foundation/design.md`; komponenty z `src/components/ui/`.
- **Skrócona ścieżka:** mała zmiana jednego pliku, uzgodniona z użytkownikiem, bez osobnego researchu i planu.
- **Poza zakresem:** treść strony, ekrany logowania (S-07), strona turnieju (S-02).

## Charges

Numery linii dotyczą pliku sprzed zmiany (`779e73b`).

1. **Brakujące tokeny:** `Welcome.astro:7-17`, gradient, poświaty i gwiazdy. Po zalogowaniu wygląd nagle się zmienia, jakby to była inna aplikacja.
2. **Brakujący wspólny komponent:** `Welcome.astro:32-51`, własne przyciski. Nie mają zielonej ramki fokusu, więc przy obsłudze klawiaturą słabo widać, gdzie się jest.
3. **Brakujący wspólny komponent:** `Welcome.astro:59-127`, trzy kopie tej samej karty. Każda poprawka wyglądu musiałaby powstać trzy razy.
