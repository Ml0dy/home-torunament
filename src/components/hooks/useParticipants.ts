import { useRef, useState, useSyncExternalStore } from "react";
import { PARTICIPANTS_MAX } from "@/lib/participant-rules";
import { reloadPage, sendRequest } from "@/lib/send-request";
import type { Participant } from "@/types";

export type SaveResult = { ok: true; count: number } | { ok: false; message: string };

/** The start was refused, because the roster shown here is outdated: the button needs enough participants. */
const OUTDATED_ROSTER = ["roster-changed", "too-few"];
const ROSTER_CHANGED = "Skład zmienił się w międzyczasie. Sprawdź go i rozpocznij turniej ponownie.";

function sameName(a: string, b: string) {
  const normalize = (name: string) => name.trim().normalize("NFC").toLowerCase();
  return normalize(a) === normalize(b);
}

let refusedStart: boolean | undefined;

/** Read once per page load, so the next reload no longer shows the message. */
function takeRefusedStart(key: string) {
  if (refusedStart === undefined) {
    refusedStart = sessionStorage.getItem(key) !== null;
    sessionStorage.removeItem(key);
  }
  return refusedStart;
}

const subscribeToNothing = () => () => undefined;

/** Keeps the roster shown on the page in step with what the server has confirmed. */
export function useParticipants(tournamentId: string, initial: Participant[]) {
  const [participants, setParticipants] = useState(initial);
  // The newest list, also for operations that started before the last render.
  const latest = useRef(initial);
  const tournamentUrl = `/api/tournaments/${tournamentId}`;
  const url = `${tournamentUrl}/participants`;
  const noticeKey = `roster-changed:${tournamentId}`;
  /** Why the last start was refused, carried over the reload that followed. */
  const notice = useSyncExternalStore(
    subscribeToNothing,
    () => (takeRefusedStart(noticeKey) ? ROSTER_CHANGED : null),
    () => null,
  );

  function update(next: Participant[]): SaveResult {
    latest.current = next;
    setParticipants(next);
    return { ok: true, count: next.length };
  }

  /** The server refuses for a reason this page does not show, e.g. an earlier answer was lost: show the real roster. */
  async function refuse(answer: { message: string; code?: string }, name: string, ownId?: string): Promise<SaveResult> {
    const { message, code } = answer;
    const others = latest.current.filter((participant) => participant.id !== ownId);
    const outdated =
      (code === "duplicate" && !others.some((participant) => sameName(participant.name, name))) ||
      (code === "limit-reached" && latest.current.length < PARTICIPANTS_MAX);
    if (outdated) return reloadPage();
    return { ok: false, message };
  }

  async function add(name: string): Promise<SaveResult> {
    const answer = await sendRequest<Participant>(url, "POST", { name });
    if (!answer.ok) return refuse(answer, name);
    return update([...latest.current, answer.data]);
  }

  async function rename(id: string, name: string): Promise<SaveResult> {
    const answer = await sendRequest<Participant>(`${url}/${id}`, "PATCH", { name });
    if (!answer.ok) return refuse(answer, name, id);
    return update(latest.current.map((participant) => (participant.id === id ? answer.data : participant)));
  }

  async function remove(id: string): Promise<SaveResult> {
    const answer = await sendRequest<undefined>(`${url}/${id}`, "DELETE");
    if (!answer.ok) return { ok: false, message: answer.message };
    return update(latest.current.filter((participant) => participant.id !== id));
  }

  /**
   * Sends the ids shown on the page, so nobody starts a tournament with other people than they have seen.
   * Names are not compared: a rename made on another device a moment earlier goes unnoticed.
   */
  async function start(): Promise<SaveResult> {
    const participantIds = latest.current.map((participant) => participant.id);
    const answer = await sendRequest<undefined>(`${tournamentUrl}/start`, "POST", { participantIds });
    if (!answer.ok) {
      if (!answer.code || !OUTDATED_ROSTER.includes(answer.code)) return { ok: false, message: answer.message };
      sessionStorage.setItem(noticeKey, "1");
      return reloadPage();
    }
    // The server renders the schedule; show it from the top.
    window.scrollTo(0, 0);
    return reloadPage();
  }

  return { participants, add, rename, remove, start, notice };
}
