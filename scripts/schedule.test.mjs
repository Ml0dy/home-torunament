// Schedule test: a started tournament cannot be redrawn, so every rule is checked for every allowed number of players.
// Zero dependencies on purpose: Node runs the TypeScript file directly.

import assert from "node:assert/strict";
import { test } from "node:test";
import { drawSchedule, findPausing } from "../src/lib/services/schedule.ts";

const DRAWS = 200;
const createPlayers = (count) => Array.from({ length: count }, (_, i) => `player-${i + 1}`);
const pairKey = (match) => [...match].sort().join(" ");

function checkSchedule(players, rounds) {
  const count = players.length;
  const isOdd = count % 2 === 1;
  const matches = rounds.flat();

  assert.equal(rounds.length, isOdd ? count : count - 1, "number of rounds");
  assert.equal(matches.length, (count * (count - 1)) / 2, "number of matches");
  assert.equal(new Set(matches.map(pairKey)).size, matches.length, "every pair plays once");
  assert.ok(
    matches.every(([a, b]) => a !== b && players.includes(a) && players.includes(b)),
    "only listed players play, never against themselves",
  );

  const pausing = [];
  for (const round of rounds) {
    assert.equal(new Set(round.flat()).size, round.length * 2, "nobody plays twice in a round");
    const idle = players.filter((player) => !round.flat().includes(player));
    assert.equal(idle.length, isOdd ? 1 : 0, "players pausing in a round");
    assert.equal(findPausing(players, round), idle[0] ?? null, "findPausing names the idle player");
    pausing.push(...idle);
  }
  assert.equal(new Set(pausing).size, isOdd ? count : 0, "with an odd number everyone pauses once");

  if (count >= 5) {
    for (let i = 1; i < matches.length; i++) {
      assert.ok(!matches[i].some((player) => matches[i - 1].includes(player)), "nobody plays twice in a row");
    }
  }
}

for (let count = 3; count <= 16; count++) {
  test(`${count} players: ${DRAWS} draws follow all the rules`, () => {
    const players = createPlayers(count);
    for (let i = 0; i < DRAWS; i++) checkSchedule(players, drawSchedule(players));
    assert.deepEqual(players, createPlayers(count), "the given list stays unchanged");
  });
}

test("5 players: 10 matches in 5 rounds", () => {
  const rounds = drawSchedule(createPlayers(5));
  assert.deepEqual(
    rounds.map((round) => round.length),
    [2, 2, 2, 2, 2],
  );
});

test("the draw is random and gives every player the same chance of the first match", () => {
  const players = createPlayers(5);
  const draws = 5000;
  const openings = new Map(players.map((player) => [player, 0]));
  for (let i = 0; i < draws; i++) {
    for (const player of drawSchedule(players)[0][0]) openings.set(player, openings.get(player) + 1);
  }
  // Expected 2000 each, standard deviation about 35: a fair draw practically never leaves this range.
  for (const [player, times] of openings) {
    assert.ok(times > 1750 && times < 2250, `${player} opens ${times} of ${draws} draws`);
  }
});

for (let count = 3; count <= 16; count++) {
  test(`${count} players: everyone is listed first in half of their matches`, () => {
    const players = createPlayers(count);
    for (let i = 0; i < DRAWS; i++) {
      const matches = drawSchedule(players).flat();
      for (const player of players) {
        const first = matches.filter((match) => match[0] === player).length;
        // Everyone plays count - 1 matches; when that is odd, the halves differ by one.
        const second = count - 1 - first;
        assert.ok(Math.abs(first - second) <= 1, `${player} is first ${first} times and second ${second} times`);
      }
    }
  });
}

test("the first matches of the rounds do not all belong to the same player", () => {
  const players = createPlayers(8);
  let repeated = 0;
  for (let i = 0; i < DRAWS; i++) {
    const openings = drawSchedule(players).map((round) => round[0]);
    if (players.some((player) => openings.every((match) => match.includes(player)))) repeated++;
  }
  // By chance: 8 players * (1/4)^7 rounds, about once in 2000 draws.
  assert.ok(repeated <= 5, `one player opens every round in ${repeated} of ${DRAWS} draws`);
});

test("the same random numbers give the same schedule", () => {
  const players = createPlayers(8);
  assert.deepEqual(
    drawSchedule(players, () => 0),
    drawSchedule(players, () => 0),
  );
});

for (const count of [0, 2, 17]) {
  test(`${count} players are rejected`, () => {
    assert.throws(() => drawSchedule(createPlayers(count)), RangeError);
  });
}

test("a player listed twice is rejected", () => {
  assert.throws(() => drawSchedule(["a", "b", "a"]), RangeError);
});
