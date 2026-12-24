export interface Tournament {
  id: string;
  name: string;
  /** ISO 8601 timestamp set by the database. */
  createdAt: string;
}

export interface Participant {
  id: string;
  name: string;
}
