# Do zrobienia po przeglądzie S-04

- **S-05 (F6):** `saveResult` w `src/lib/services/results.ts` zakłada, że mecz, którego nie udało się zapisać, ma wynik. Gdy S-05 doda czyszczenie, inne urządzenie może wyczyścić wynik między zapisem a odczytem i komunikat pokaże „null : null”. Pusty wynik po nieudanym zapisie trzeba ponowić albo zwrócić `save-failed`. Wzorzec testu: `scripts/results.test.mjs`.
- **Przy okazji (F7):** `ParticipantsEditor.tsx` i `StartTournament.tsx` mają własne kopie komponentu `ErrorMessage.tsx`.
