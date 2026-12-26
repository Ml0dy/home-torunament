export interface Tournament {
  id: string;
  name: string;
  /** ISO 8601 timestamp set by the database. */
  createdAt: string;
  /** ISO 8601 timestamp. Null before the start; afterwards the roster and the schedule never change. */
  startedAt: string | null;
}

export interface Participant {
  id: string;
  name: string;
}

export interface Match {
  id: string;
  /** Counted from 1, like `position`, the place in playing order within the round. */
  round: number;
  position: number;
  /** Ids of the two participants. */
  firstId: string;
  secondId: string;
  /** Both are null until the match is played. */
  firstScore: number | null;
  secondScore: number | null;
}
