import { useState } from "react";
import type { Participant } from "@/types";

export type SaveResult = { ok: true } | { ok: false; message: string };

const CONNECTION_ERROR = "Brak połączenia. Sprawdź internet i spróbuj ponownie.";
const UNKNOWN_ERROR = "Nie udało się zapisać zmiany. Spróbuj ponownie.";

async function readMessage(response: Response) {
  const body = (await response.json().catch(() => null)) as { message?: string } | null;
  return body?.message ?? UNKNOWN_ERROR;
}

async function send(url: string, method: string, name?: string): Promise<Response | { message: string }> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: name === undefined ? undefined : JSON.stringify({ name }),
    });
  } catch {
    return { message: CONNECTION_ERROR };
  }

  if (response.status === 401 || response.status === 404) {
    // Signed out, or the roster changed on another device: only a new page can show the truth.
    if (response.status === 401) window.location.assign("/auth/signin");
    else window.location.reload();
    // Never settles, so the form stays locked until the browser leaves this page.
    return new Promise<never>(() => undefined);
  }
  return response.ok ? response : { message: await readMessage(response) };
}

/** Keeps the roster shown on the page in step with what the server has confirmed. */
export function useParticipants(tournamentId: string, initial: Participant[]) {
  const [participants, setParticipants] = useState(initial);
  const url = `/api/tournaments/${tournamentId}/participants`;

  async function add(name: string): Promise<SaveResult> {
    const result = await send(url, "POST", name);
    if ("message" in result) return { ok: false, message: result.message };
    const added = (await result.json()) as Participant;
    setParticipants((current) => [...current, added]);
    return { ok: true };
  }

  async function rename(id: string, name: string): Promise<SaveResult> {
    const result = await send(`${url}/${id}`, "PATCH", name);
    if ("message" in result) return { ok: false, message: result.message };
    const renamed = (await result.json()) as Participant;
    setParticipants((current) => current.map((participant) => (participant.id === id ? renamed : participant)));
    return { ok: true };
  }

  async function remove(id: string): Promise<SaveResult> {
    const result = await send(`${url}/${id}`, "DELETE");
    if ("message" in result) return { ok: false, message: result.message };
    setParticipants((current) => current.filter((participant) => participant.id !== id));
    return { ok: true };
  }

  return { participants, add, rename, remove };
}
