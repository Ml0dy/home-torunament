import { useId, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { flushSync } from "react-dom";
import type { SaveResult } from "@/components/hooks/useParticipants";
import { Button } from "@/components/ui/button";
import { PARTICIPANTS_MIN } from "@/lib/participant-rules";

/** The confirming button can appear right under the finger, so the second tap of a double tap must not count. */
const DOUBLE_TAP_MS = 500;

interface Props {
  count: number;
  /** The roster is being saved, so its final shape is not known yet. */
  busy: boolean;
  /** While the question is open, the roster must not change. */
  confirming: boolean;
  onConfirmingChange: (confirming: boolean) => void;
  /** Settles only on failure: after a start the page reloads. */
  onStart: () => Promise<SaveResult>;
}

/** The start cannot be undone, hence the question. */
export default function StartTournament({ count, busy, confirming, onConfirmingChange, onStart }: Props) {
  const questionId = useId();
  const startButton = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const askedAt = useRef(0);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function ask() {
    askedAt.current = performance.now();
    flushSync(() => {
      onConfirmingChange(true);
    });
    // The question, not a button: a second Enter must not confirm by accident.
    question.current?.focus();
    // The question is taller than the button it replaces, so its buttons could end up below the screen.
    question.current?.parentElement?.scrollIntoView({ block: "nearest" });
  }

  function cancel() {
    flushSync(() => {
      setError(null);
      onConfirmingChange(false);
    });
    startButton.current?.focus();
  }

  async function start() {
    if (performance.now() - askedAt.current < DOUBLE_TAP_MS) return;
    setStarting(true);
    setError(null);
    const result = await onStart();
    setStarting(false);
    if (!result.ok) setError(result.message);
  }

  if (!confirming) {
    return (
      <Button ref={startButton} size="lg" className="w-full" disabled={busy || count < PARTICIPANTS_MIN} onClick={ask}>
        Rozpocznij turniej
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-labelledby={questionId}
      className="space-y-4"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !starting) cancel();
      }}
    >
      <p ref={question} id={questionId} tabIndex={-1} className="font-medium outline-none">
        Rozpocząć z {count} uczestnikami? Składu nie będzie można zmienić.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button disabled={starting} onClick={start}>
          {starting ? "Rozpoczynam…" : "Rozpocznij"}
        </Button>
        <Button variant="outline" disabled={starting} onClick={cancel}>
          Anuluj
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive flex items-center gap-2 text-sm">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
