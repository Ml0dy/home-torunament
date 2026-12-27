export type Answer<T> =
  | { ok: true; data: T }
  /** `body` is the whole answer of the server, when it sent one. */
  | { ok: false; message: string; code?: string; body?: unknown };

const CONNECTION_ERROR = "Brak połączenia. Sprawdź internet i spróbuj ponownie.";
const UNKNOWN_ERROR = "Nie udało się zapisać zmiany. Spróbuj ponownie.";

/** Never settles, so nothing else happens on the page until the browser leaves it. */
function leavePage(leave: () => void) {
  leave();
  return new Promise<never>(() => undefined);
}

export function reloadPage() {
  return leavePage(() => {
    window.location.reload();
  });
}

/** Reloads only when the server answers, because without a connection the browser would lose the page. */
export async function reloadWhenConnected(timeoutMs = 15_000): Promise<string> {
  try {
    await fetch(window.location.href, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  } catch {
    return CONNECTION_ERROR;
  }
  return reloadPage();
}

/**
 * Calls the app's own API from the browser. After `timeoutMs` it gives up like without a connection, although the
 * server may have saved the change, so set it only when repeating the request is safe.
 */
export async function sendRequest<T>(
  url: string,
  method: string,
  payload?: object,
  timeoutMs?: number,
): Promise<Answer<T>> {
  try {
    const response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: payload && JSON.stringify(payload),
      signal: timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs),
    });

    // Signed out, or the data changed on another device: only a new page can show the truth.
    if (response.status === 404) return await reloadPage();
    if (response.status === 401) {
      return await leavePage(() => {
        window.location.assign("/auth/signin");
      });
    }

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string; message?: string } | null;
      // Started on another device: the new page shows the schedule.
      if (body?.error === "tournament-started") return await reloadPage();
      return { ok: false, message: body?.message ?? UNKNOWN_ERROR, code: body?.error, body };
    }
    // Reading the body can fail too, when the connection drops halfway.
    return { ok: true, data: (response.status === 204 ? undefined : await response.json()) as T };
  } catch {
    return { ok: false, message: CONNECTION_ERROR };
  }
}
