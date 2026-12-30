---
change_id: board-save-flow
title: "M4L3: analiza zapisu zmiany na tablicy tldraw.com"
status: preparing
created: 2026-12-30
updated: 2026-12-30
archived_at: null
---

## Notes

Zadanie z modułu 4, lekcji 3 (M4L3). Badam, jak zmiana na tablicy tldraw.com trafia z przeglądarki przez serwer do trwałego zapisu i do drugiej osoby, zaczynając od `TLSyncClient.ts`, `TLSyncRoom.ts` i `TLFileDurableObject.ts`, bo mapa (`context/map/repo-map.md`) wskazuje ten obszar jako pierwszą strefę ryzyka: błąd może zgubić czyjąś tablicę.

- Badany kod: repozytorium `tldraw/tldraw`, commit `4ef85f27`. Ścieżki `packages/…` i `apps/…` dotyczą jego, a nie tego projektu.
- Poza zakresem: komentarze, MCP, miniatury oraz projektowanie refaktoru.
