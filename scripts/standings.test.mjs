// Standings test: the expected order comes from the PRD rules, worked out by hand, never from the function's output.
// Zero dependencies on purpose: Node runs the TypeScript file directly.

import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateStandings, findNextMatch } from "../src/lib/services/standings.ts";

/** The name doubles as the id. */
const createPlayers = (names) => names.split(" ").map((name) => ({ id: name, name }));

/** "A-B 1:0, B-C 9:0" becomes a list of played matches. */
const createMatches = (text) =>
  text.split(", ").map((match) => {
    const [, firstId, secondId, first, second] = /^(\S+)-(\S+) (\d+):(\d+)$/.exec(match);
    return { firstId, secondId, firstScore: Number(first), secondScore: Number(second) };
  });

const orderOf = (standings) => standings.map(({ participant }) => participant.name).join(" ");

test("two players level on points: their own match comes before the balance", () => {
  // A and B have 1 point each. Overall balance: A +1, B +8, but A beat B.
  const standings = calculateStandings(createPlayers("C B A"), createMatches("A-B 1:0, B-C 9:0"));
  assert.equal(orderOf(standings), "A B C");
});

// Participants are always listed in an order other than the expected one.
for (const { name, players, matches, expected } of [
  {
    // Mini-table: A 2 points (+2), B 1 point (+8), C 0 points (-10). E and D have none: balance -1 and -10.
    name: "three players level on points: mini-table points come before its balance",
    players: "D E C B A",
    matches: "A-B 1:0, A-C 1:0, B-C 9:0, B-D 9:0, C-D 1:0, C-E 1:0",
    expected: "A B C E D",
  },
  {
    // Mini-table: 1 point each, balance A +2, B -1, C -1. B and C stay level, and the mini-table is not counted
    // again for the two of them: the overall balance decides, C +4 and B 0, although B beat C.
    name: "cycle A>B>C>A: the mini-table balance decides, counted once for the whole group",
    players: "D B C A",
    matches: "A-B 3:0, B-C 2:0, C-A 1:0, A-D 1:0, B-D 1:0, C-D 5:0",
    expected: "A C B D",
  },
  {
    // The mini-table is level. Overall balance: C +6, A and B +5. Overall points scored: B 8, A 6.
    name: "cycle level in the mini-table: the overall balance, then points scored",
    players: "A B D C",
    matches: "A-B 1:0, B-C 1:0, C-A 1:0, A-D 5:0, B-D 7:2, C-D 6:0",
    expected: "C B A D",
  },
  {
    // A and C have 1 point: balance +2 and +9. B and D have none: -2 and -9.
    name: "no match played inside the group: the overall balance decides",
    players: "D B A C",
    matches: "A-B 3:1, C-D 9:0",
    expected: "C A B D",
  },
  {
    // Mini-table of A, B, C from the single match A-B: A 1 point, C 0 points (0), B 0 points (-2).
    // The overall balance of B, +7, no longer matters.
    name: "some matches played inside the group: only those count in the mini-table",
    players: "D B C A",
    matches: "A-B 2:0, B-D 9:0, C-D 1:0",
    expected: "A C B D",
  },
  {
    name: "level on everything: the Polish alphabet, regardless of letter case",
    players: "Żaneta Ćma cyryl",
    matches: "Żaneta-Ćma 1:0, Ćma-cyryl 1:0, cyryl-Żaneta 1:0",
    expected: "cyryl Ćma Żaneta",
  },
]) {
  test(name, () => {
    assert.equal(orderOf(calculateStandings(createPlayers(players), createMatches(matches))), expected);
  });
}

const CYCLE = "A-B 3:0, B-C 2:0, C-A 1:0, A-D 1:0, B-D 1:0, C-D 5:0";

test("a row shows points, matches, wins, losses, points scored and lost, and the balance", () => {
  const [first] = calculateStandings(createPlayers("D C B A"), createMatches(CYCLE));
  assert.deepEqual(first, {
    participant: { id: "A", name: "A" },
    points: 2,
    played: 3,
    won: 2,
    lost: 1,
    scored: 4,
    conceded: 1,
    balance: 3,
  });
});

test("before the first result everyone has zeros, in alphabetical order", () => {
  const matches = createMatches("Ola-Łukasz 1:0, Ola-Lena 1:0, Łukasz-Lena 1:0").map((match) => ({
    ...match,
    firstScore: null,
    secondScore: null,
  }));
  const standings = calculateStandings(createPlayers("Ola Łukasz Lena"), matches);
  assert.equal(orderOf(standings), "Lena Łukasz Ola");
  for (const { participant, ...numbers } of standings) {
    assert.deepEqual(
      numbers,
      { points: 0, played: 0, won: 0, lost: 0, scored: 0, conceded: 0, balance: 0 },
      participant.name,
    );
  }
});

test("the order of the lists and the sides of a match do not matter", () => {
  const players = createPlayers("A B C D");
  const matches = createMatches(CYCLE);
  const expected = calculateStandings(players, matches);
  const swapped = matches.map(({ firstId, secondId, firstScore, secondScore }) => ({
    firstId: secondId,
    secondId: firstId,
    firstScore: secondScore,
    secondScore: firstScore,
  }));
  assert.deepEqual(calculateStandings(players.toReversed(), matches.toReversed()), expected);
  assert.deepEqual(calculateStandings(players, swapped), expected);
});

test("a cleared result leaves no trace", () => {
  const players = createPlayers("A B C D");
  const matches = createMatches(CYCLE);
  const cleared = matches.map((match, i) => (i === 0 ? { ...match, firstScore: null, secondScore: null } : match));
  assert.deepEqual(calculateStandings(players, cleared), calculateStandings(players, matches.slice(1)));
});

test("the next match is the first unplayed one: the lowest round, then the position in it", () => {
  const unplayed = { firstScore: null, secondScore: null };
  const played = { firstScore: 11, secondScore: 7 };
  // Round 3 was played early, out of order, and the list itself is not in playing order.
  const matches = [
    { id: "3.1", round: 3, position: 1, ...played },
    { id: "2.2", round: 2, position: 2, ...unplayed },
    { id: "2.1", round: 2, position: 1, ...unplayed },
    { id: "1.2", round: 1, position: 2, ...unplayed },
    { id: "1.1", round: 1, position: 1, ...played },
  ];
  const order = [];
  for (let next = findNextMatch(matches); next; next = findNextMatch(matches)) {
    order.push(next.id);
    assert.ok(order.length <= 3, "a played match is never next");
    Object.assign(next, played);
  }
  assert.deepEqual(order, ["1.2", "2.1", "2.2"]);
  assert.equal(findNextMatch(matches), null, "nothing is next after the last match");
});
