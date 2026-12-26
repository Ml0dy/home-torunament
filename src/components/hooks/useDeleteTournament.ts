export interface DeleteFailure {
  /** True when the tournament has started and the name is missing or different. */
  needsName: boolean;
  message: string;
}

const CONNECTION_ERROR = "Brak połączenia. Sprawdź internet i spróbuj ponownie.";
const UNKNOWN_ERROR = "Nie udało się usunąć turnieju. Spróbuj ponownie.";

/** Never settles, so nothing else happens on the page until the browser leaves it. */
function leaveTo(path: string) {
  // Replaced, so "back" does not lead to a tournament that no longer exists.
  window.location.replace(path);
  return new Promise<never>(() => undefined);
}

export function useDeleteTournament(tournamentId: string) {
  /** Settles only on failure: after a deletion the browser opens the list. */
  return async function deleteTournament(name?: string): Promise<DeleteFailure> {
    try {
      const response = await fetch(`/api/tournaments/${tournamentId}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (response.ok) return await leaveTo("/dashboard?notice=tournament-deleted");
      // Already deleted, on another device or by a request whose answer was lost.
      if (response.status === 404) return await leaveTo("/dashboard");
      if (response.status === 401) return await leaveTo("/auth/signin");

      const body = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
      // The API speaks about saving a change, so its message fits only this one refusal.
      if (body?.error === "name-mismatch") return { needsName: true, message: body.message ?? UNKNOWN_ERROR };
      return { needsName: false, message: UNKNOWN_ERROR };
    } catch {
      return { needsName: false, message: CONNECTION_ERROR };
    }
  };
}
