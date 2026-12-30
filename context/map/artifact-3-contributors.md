# Współtwórcy: kto zna kontekst

Raport roboczy do `repo-map.md`. Repozytorium: `tldraw/tldraw`, commit `4ef85f27`.

**Źródło:** autorzy commitów z okresu 2025-12-30 – 2026-12-11, bez botów. Liczby to commity w danym obszarze.

**Tło:** w oknie jest 23 autorów, z czego 13 ma ponad 25 commitów. Steve Ruiz ma ich 674, około jednej trzeciej całości.

| Obszar                           | Kogo zapytać           | Commity | W czym się specjalizuje                                            |
| -------------------------------- | ---------------------- | ------- | ------------------------------------------------------------------ |
| zapis i współpraca na tldraw.com | Mitja Bezenšek         | 83      | baza synchronizowana z klientem (Zero), wydajność, utracone zapisy |
|                                  | Niall D                | 31      | przełączanie serwerów replikacji, zapis przez MCP                  |
| miniatury i MCP                  | Niall D                | 45      | renderowanie miniatur i podglądów                                  |
|                                  | Max Drake              | 27      | narzędzia MCP dla agentów                                          |
| rdzeń edytora                    | Steve Ruiz             | 166     | cały rdzeń: wydajność, geometria, API                              |
|                                  | Mime Čuvalo            | 53      | licencja, bezpieczeństwo linków, tłumaczenia                       |
|                                  | Mitja Bezenšek         | 24      | wydajność i indeks przestrzenny                                    |
| silnik synchronizacji SDK        | Steve Ruiz             | 31      | głównie seria poprawek z sierpnia i września                       |
|                                  | Mime Čuvalo            | 12      | zmiany przekrojowe, część połączona z komentarzami                 |
| model danych i migracje          | Steve Ruiz             | 41      | magazyn danych, historia zmian                                     |
|                                  | Jessica Claire Edwards | 7       | rekordy bibliotek i komentarzy                                     |

## Rozproszenie wiedzy

- **Skupiona:** zaznaczanie (64 z 93 commitów), strzałki (28 z 49), model danych (41 z 75) i rdzeń. Prawie wszystko prowadzi do Steve'a Ruiza.
- **Rozproszona:** tldraw.com. Zapis tablic ma 11 autorów, ekrany 15.
- **Krucha:** silnik synchronizacji. Od października powstało tam 5 commitów.

## Co przeczytać przed rozmową

- Zapis i miniatury: `apps/dotcom/README.md`, `apps/dotcom/browser-run-thumbnails.md`.
- MCP: `apps/dotcom/mcp-server-auth.md` i PR `#10977` (wycofane sprawdzanie, dla kogo wydano token).
- Synchronizacja: PR-y `#11067`, `#10997` i `#11914`.

## Niewiadome

- Lista nie mówi, kto nadal pracuje w projekcie ani kto formalnie odpowiada za obszar.
- Klon obejmuje jeden rok. Pierwotnych autorów starszych części może tu nie być.
