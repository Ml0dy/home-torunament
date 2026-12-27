import { useEffect, useId, useRef } from "react";
import ErrorMessage from "@/components/tournaments/ErrorMessage";
import { Button } from "@/components/ui/button";
import type { Score } from "@/lib/services/result-drafts";

interface Props {
  /** The saved result, not the typed one. */
  result: Score;
  error: string | null;
  /** This result is being cleared. */
  pending: boolean;
  /** Any result is being changed; only one can be at a time. */
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ClearResultQuestion({ result, error, pending, busy, onConfirm, onCancel }: Props) {
  const id = useId();
  const question = useRef<HTMLParagraphElement>(null);

  // The question, not a button: a second Enter must not confirm by accident.
  useEffect(() => {
    question.current?.focus();
  }, []);

  return (
    <form
      aria-labelledby={id}
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onConfirm();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) onCancel();
      }}
    >
      <p ref={question} id={id} tabIndex={-1} className="text-center font-medium outline-none">
        {/* Hard spaces keep the result in one line. */}
        {`Wyczyścić wynik ${result.firstScore}\u00a0:\u00a0${result.secondScore}? Mecz wróci do nierozegranych.`}
      </p>
      {error && <ErrorMessage message={error} />}
      <div className="flex gap-3">
        {/* Not `disabled`: that would drop focus from the pressed button. */}
        <Button
          type="submit"
          variant="destructive"
          className="flex-1 aria-disabled:opacity-50"
          aria-disabled={busy ? "true" : undefined}
        >
          {pending ? "Czyszczę…" : "Wyczyść"}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>
          Anuluj
        </Button>
      </div>
    </form>
  );
}
