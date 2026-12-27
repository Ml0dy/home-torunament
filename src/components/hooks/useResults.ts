import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { sendRequest } from "@/lib/send-request";
import type { Score } from "@/lib/services/result-drafts";
import type { Match } from "@/types";

/** Something else can appear right under the finger, so the second tap of a double tap must not count. */
const DOUBLE_TAP_MS = 500;
/** A stalled save blocks all others. Repeating it is safe, because the server accepts the same result again. */
const SAVE_TIMEOUT_MS = 15_000;

/** Either all matches as the server has them now, or the reason why nothing is known to be saved. */
export type ResultAnswer = { saved: boolean; matches: Match[] } | { message: string };

/** Keeps the matches shown on the page in step with what the server has confirmed. */
export function useResults(tournamentId: string, initial: Match[]) {
  const [matches, setMatches] = useState(initial);
  /** The match whose result is being saved or cleared. */
  const [savingId, setSavingId] = useState<string | null>(null);
  const isSaving = useRef(false);
  const replacedAt = useRef(-Infinity);

  /** Call it when other buttons appear in place of the pressed one. */
  function markReplaced() {
    replacedAt.current = performance.now();
  }

  /** The tap was most likely meant for what the page showed a moment ago. */
  function isDoubleTap() {
    return performance.now() - replacedAt.current < DOUBLE_TAP_MS;
  }

  /**
   * Saves the first result, corrects it, or clears it when `wanted` is null. `expected` is the result that the organizer
   * saw. One at a time, so an older answer never replaces a newer one. Null when another change is still running.
   */
  async function change(matchId: string, expected: Score | null, wanted: Score | null): Promise<ResultAnswer | null> {
    if (isSaving.current) return null;
    isSaving.current = true;
    setSavingId(matchId);
    const answer = await sendRequest<{ matches?: Match[] } | null>(
      `/api/tournaments/${tournamentId}/matches/${matchId}/result`,
      expected ? (wanted ? "PUT" : "DELETE") : "POST",
      expected ? { ...wanted, expected } : (wanted ?? {}),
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
      markReplaced();
      return { saved: answer.ok, matches: current };
    }
    return { message: answer.ok ? "Nie udało się zapisać zmiany. Spróbuj ponownie." : answer.message };
  }

  return { matches, savingId, change, markReplaced, isDoubleTap };
}
