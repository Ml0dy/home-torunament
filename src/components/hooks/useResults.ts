import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { sendRequest } from "@/lib/send-request";
import type { Match } from "@/types";

/** After a save the form of the next match appears under the finger, so the second tap of a double tap must not count. */
const DOUBLE_TAP_MS = 500;
/** A stalled save blocks all others. Repeating it is safe, because the server accepts the same result again. */
const SAVE_TIMEOUT_MS = 15_000;

/** Either all matches as the server has them now, or the reason why nothing is known to be saved. */
export type ResultAnswer = { saved: boolean; matches: Match[] } | { message: string };

/** Keeps the matches shown on the page in step with what the server has confirmed. */
export function useResults(tournamentId: string, initial: Match[]) {
  const [matches, setMatches] = useState(initial);
  /** The match whose result is being saved. */
  const [savingId, setSavingId] = useState<string | null>(null);
  const isSaving = useRef(false);
  const replacedAt = useRef(-Infinity);

  /** The tap was most likely meant for what the page showed before the last answer. */
  function isDoubleTap() {
    return performance.now() - replacedAt.current < DOUBLE_TAP_MS;
  }

  /** One at a time, so an older answer never replaces a newer one. Null when another save is still running. */
  async function save(matchId: string, firstScore: number, secondScore: number): Promise<ResultAnswer | null> {
    if (isSaving.current) return null;
    isSaving.current = true;
    setSavingId(matchId);
    const answer = await sendRequest<{ matches?: Match[] } | null>(
      `/api/tournaments/${tournamentId}/matches/${matchId}/result`,
      "POST",
      { firstScore, secondScore },
      SAVE_TIMEOUT_MS,
    );
    isSaving.current = false;

    // A refusal also comes with the matches: this one got another result on a different device.
    const current = answer.ok
      ? answer.data?.matches
      : (answer.body as { matches?: Match[] } | null | undefined)?.matches;
    // Rendered at once, so the caller can move focus on the new page.
    flushSync(() => {
      setSavingId(null);
      if (current) setMatches(current);
    });
    if (current) {
      replacedAt.current = performance.now();
      return { saved: answer.ok, matches: current };
    }
    return { message: answer.ok ? "Nie udało się zapisać wyniku. Spróbuj ponownie." : answer.message };
  }

  return { matches, savingId, save, isDoubleTap };
}
