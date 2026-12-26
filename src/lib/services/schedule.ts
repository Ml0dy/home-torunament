// Pure schedule logic. scripts/schedule.test.mjs runs this file directly in Node, so import only types through "@/".

/** Ids of the two players. */
export type Pairing = [first: string, second: string];

/** Returns an integer from 0 up to, but not including, `limit`. */
export type RandomInt = (limit: number) => number;

const MIN_PLAYERS = 3;
const MAX_PLAYERS = 16;
/** With 3 or 4 players, someone always has to play the last match of a round and the first one of the next. */
const MIN_PLAYERS_FOR_REST = 5;

const cryptoRandomInt: RandomInt = (limit) => crypto.getRandomValues(new Uint32Array(1))[0] % limit;

function shuffle<T>(items: T[], randomInt: RandomInt): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/** Circle method: the first seat stays, the others move by one each round, and seats facing each other play. */
function pairUp(players: string[]): Pairing[][] {
  // With an odd number of players one seat is empty, and whoever faces it pauses.
  let seats: (string | null)[] = players.length % 2 === 0 ? players : [...players, null];
  const rounds: Pairing[][] = [];
  for (let round = 1; round < seats.length; round++) {
    const matches: Pairing[] = [];
    for (let i = 0; i < seats.length / 2; i++) {
      const first = seats[i];
      const second = seats[seats.length - 1 - i];
      if (first !== null && second !== null) matches.push([first, second]);
    }
    rounds.push(matches);
    seats = [seats[0], seats[seats.length - 1], ...seats.slice(1, -1)];
  }
  return rounds;
}

/**
 * Lists everyone first in half of their matches, give or take one. By drawn number, the lower one is first when the
 * numbers differ by an odd amount, and the higher one otherwise.
 */
function balanceSides([a, b]: Pairing, players: string[]): Pairing {
  const difference = players.indexOf(b) - players.indexOf(a);
  const isLowerFirst = difference % 2 !== 0;
  return difference > 0 === isLowerFirst ? [a, b] : [b, a];
}

function sharePlayer(a: Pairing, b: Pairing): boolean {
  return a.some((player) => b.includes(player));
}

/**
 * Reorders matches inside rounds, so that nobody opens every round and, with `needsRest`, nobody plays twice in a row
 * at one table. Null when it is impossible. `openers` played in the first match of all the rounds before.
 */
function orderMatches(
  rounds: Pairing[][],
  needsRest: boolean,
  previous?: Pairing,
  openers?: string[],
): Pairing[][] | null {
  if (rounds.length === 0) return openers?.length ? null : [];
  const [matches, ...later] = rounds;
  for (const first of matches) {
    if (needsRest && previous && sharePlayer(previous, first)) continue;
    const stillOpening = openers ? openers.filter((player) => first.includes(player)) : first;
    const rest = matches.filter((match) => match !== first);
    // With 3 players a round has one match, which is the first and the last one.
    for (const last of rest.length > 0 ? rest.toReversed() : [first]) {
      const orderedLater = orderMatches(later, needsRest, last, stillOpening);
      if (orderedLater) {
        const middle = rest.filter((match) => match !== last);
        return [last === first ? [first] : [first, ...middle, last], ...orderedLater];
      }
    }
  }
  return null;
}

/**
 * Draws a round-robin schedule: everyone plays everyone once, nobody plays twice in a round, and with an odd number
 * of players everyone pauses exactly once. Matches are in playing order.
 */
export function drawSchedule(players: string[], randomInt: RandomInt = cryptoRandomInt): Pairing[][] {
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new RangeError(`A schedule needs ${MIN_PLAYERS} to ${MAX_PLAYERS} players, got ${players.length}`);
  }
  if (new Set(players).size !== players.length) throw new RangeError("A player is listed twice");

  const drawn = shuffle(players, randomInt);
  // Matches are shuffled too, because the player in the first seat would otherwise open most rounds.
  const rounds = pairUp(drawn).map((matches) =>
    shuffle(
      matches.map((match) => balanceSides(match, drawn)),
      randomInt,
    ),
  );
  const ordered = orderMatches(rounds, players.length >= MIN_PLAYERS_FOR_REST);
  if (!ordered) throw new Error(`No order of matches found for ${players.length} players`);
  return ordered;
}

/** The player without a match in the round, or null when everyone plays. */
export function findPausing(players: string[], round: Pairing[]): string | null {
  const playing = new Set(round.flat());
  return players.find((player) => !playing.has(player)) ?? null;
}
