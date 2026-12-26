// Pure standings logic. scripts/standings.test.mjs runs this file directly in Node, so import only types through "@/".

import type { Participant } from "@/types";

/** Scores are null until the match is played. */
export interface MatchResult {
  firstId: string;
  secondId: string;
  firstScore: number | null;
  secondScore: number | null;
}

interface Tally {
  /** A win is worth 1 point, a loss 0. */
  points: number;
  played: number;
  won: number;
  lost: number;
  /** Small points, as in the match results. */
  scored: number;
  conceded: number;
  balance: number;
}

export interface Standing extends Tally {
  participant: Participant;
}

const alphabet = new Intl.Collator("pl");

/** Counts only played matches in which both players are among the given ones. */
function countResults(ids: string[], matches: MatchResult[]): Map<string, Tally> {
  const tallies = new Map(
    ids.map((id) => [id, { points: 0, played: 0, won: 0, lost: 0, scored: 0, conceded: 0, balance: 0 }]),
  );
  const add = (tally: Tally, scored: number, conceded: number) => {
    const won = scored > conceded;
    tally.points += won ? 1 : 0;
    tally.played += 1;
    tally.won += won ? 1 : 0;
    tally.lost += won ? 0 : 1;
    tally.scored += scored;
    tally.conceded += conceded;
    tally.balance += scored - conceded;
  };
  for (const { firstId, secondId, firstScore, secondScore } of matches) {
    const first = tallies.get(firstId);
    const second = tallies.get(secondId);
    if (!first || !second || firstScore === null || secondScore === null) continue;
    add(first, firstScore, secondScore);
    add(second, secondScore, firstScore);
  }
  return tallies;
}

/**
 * The league table, best first. Players level on points are ordered by a mini-table of the matches between them
 * (points, then balance), then by the overall balance, points scored and the name. The mini-table is counted once
 * for the whole group: when it separates only some of the players, the rest move on to the overall balance.
 */
export function calculateStandings(participants: Participant[], matches: MatchResult[]): Standing[] {
  const overall = countResults(
    participants.map(({ id }) => id),
    matches,
  );
  const standings = participants.flatMap((participant) => {
    const tally = overall.get(participant.id);
    return tally ? [{ participant, ...tally }] : [];
  });

  // Not `Map.groupBy`: phones with iOS 16 do not have it, and this also runs in the browser.
  return [...new Set(standings.map(({ points }) => points))]
    .sort((a, b) => b - a)
    .flatMap((level) => {
      const group = standings.filter(({ points }) => points === level);
      // Without a played match inside the group everyone has zeros here, so these criteria decide nothing.
      const mini = countResults(
        group.map(({ participant }) => participant.id),
        matches,
      );
      const compareMini = (a: Standing, b: Standing) => {
        const first = mini.get(a.participant.id);
        const second = mini.get(b.participant.id);
        return first && second ? second.points - first.points || second.balance - first.balance : 0;
      };
      return group.sort(
        (a, b) =>
          compareMini(a, b) ||
          b.balance - a.balance ||
          b.scored - a.scored ||
          alphabet.compare(a.participant.name, b.participant.name),
      );
    });
}

/** The first unplayed match in playing order, or null when all are played. */
export function findNextMatch<T extends Pick<MatchResult, "firstScore"> & { round: number; position: number }>(
  matches: T[],
): T | null {
  const unplayed = matches
    .filter(({ firstScore }) => firstScore === null)
    .sort((a, b) => a.round - b.round || a.position - b.position);
  return unplayed.at(0) ?? null;
}
