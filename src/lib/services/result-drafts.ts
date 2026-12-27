// Pure logic of the open result forms. scripts/result-drafts.test.mjs runs this file directly in Node, so import only
// types through "@/".

import { parseScore } from "../result-rules.ts";
import type { Match } from "@/types";

/** Texts exactly as typed. */
export interface TypedResult {
  first: string;
  second: string;
}

export interface Score {
  firstScore: number;
  secondScore: number;
}

export interface Draft extends TypedResult {
  /** The result when the form was opened, null for an unplayed match. */
  expected: Score | null;
  /** The last change got no clear answer, so the database may already hold it. */
  unconfirmed?: boolean;
}

/** Numbers that were not saved, because another device changed the match. */
export interface UnsavedResult extends TypedResult {
  matchId: string;
  actual: Score | null;
}

function isTyped({ first, second }: TypedResult, score: Score | null): boolean {
  if (!score) return !first.trim() && !second.trim();
  return parseScore(first) === score.firstScore && parseScore(second) === score.secondScore;
}

/** The numbers are the ones that the match is known to have. */
export function hasNothingToSend(draft: Draft): boolean {
  return !draft.unconfirmed && draft.expected !== null && isTyped(draft, draft.expected);
}

/**
 * Decides after every answer of the server which open forms stay. A form stays while its match has the result that the
 * organizer saw when opening it. Otherwise it closes, and numbers that differ from both results count as unsaved.
 */
export function reconcileDrafts<T extends Draft>(
  drafts: Partial<Record<string, T>>,
  matches: Pick<Match, "id" | "firstScore" | "secondScore">[],
): { kept: Record<string, T>; unsaved: UnsavedResult[] } {
  const kept: Record<string, T> = {};
  const unsaved: UnsavedResult[] = [];
  for (const { id, firstScore, secondScore } of matches) {
    const draft = drafts[id];
    if (!draft) continue;
    const actual = firstScore === null || secondScore === null ? null : { firstScore, secondScore };
    if (draft.expected?.firstScore === actual?.firstScore && draft.expected?.secondScore === actual?.secondScore) {
      kept[id] = draft;
    } else if (!isTyped(draft, null) && !isTyped(draft, actual) && !hasNothingToSend(draft)) {
      unsaved.push({ matchId: id, first: draft.first.trim(), second: draft.second.trim(), actual });
    }
  }
  return { kept, unsaved };
}
