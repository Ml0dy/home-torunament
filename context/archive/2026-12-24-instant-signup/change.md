---
change_id: instant-signup
title: Rejestracja z natychmiastowym zalogowaniem
status: archived
created: 2026-12-24
updated: 2026-12-26
archived_at: 2026-12-26T08:12:46Z
---

## Notes

Zmiany względem planu, wprowadzone w trakcie prac:

- **„Wstecz” na każdej stronie:** po dwóch kliknięciach „Wstecz” strona główna wyglądała jak przed zalogowaniem. Zakaz zapamiętywania i ponowne wczytanie dotyczą dlatego wszystkich stron (`src/middleware.ts`, `src/layouts/Layout.astro`), a nie tylko ekranów logowania.
- **Dwa dodatkowe kody błędów:** `password-weak`, gdy Supabase wymaga mocniejszego hasła niż aplikacja, i `email-not-confirmed`, gdyby włączono potwierdzanie e-maila.
