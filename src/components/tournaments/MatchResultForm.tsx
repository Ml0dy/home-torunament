import { useEffect, useId, useRef } from "react";
import ErrorMessage from "@/components/tournaments/ErrorMessage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Texts exactly as typed. */
export interface TypedResult {
  first: string;
  second: string;
}

export interface ResultDraft extends TypedResult {
  error: string | null;
  /** The error is about the typed numbers, not about saving them. */
  invalid: boolean;
}

export const EMPTY_DRAFT: ResultDraft = { first: "", second: "", error: null, invalid: false };

interface Props {
  firstName: string;
  secondName: string;
  draft: ResultDraft;
  /** This result is being saved. */
  pending: boolean;
  /** Any result is being saved; only one can be at a time. */
  busy: boolean;
  /** For a form opened with a tap, so the phone shows its keyboard. */
  autoFocus?: boolean;
  onChange: (typed: TypedResult) => void;
  onSubmit: (form: HTMLFormElement) => void;
  onCancel?: () => void;
}

export default function MatchResultForm({
  firstName,
  secondName,
  draft,
  pending,
  busy,
  autoFocus,
  onChange,
  onSubmit,
  onCancel,
}: Props) {
  const id = useId();
  const errorId = `${id}-error`;
  const firstField = useRef<HTMLInputElement>(null);
  const secondField = useRef<HTMLInputElement>(null);

  // On a slow phone something can be typed before React takes over the page. Later both sides are always equal.
  useEffect(() => {
    const first = firstField.current?.value ?? draft.first;
    const second = secondField.current?.value ?? draft.second;
    if (first !== draft.first || second !== draft.second) onChange({ first, second });
  });

  const fields = [
    { side: "first", name: firstName, ref: firstField },
    { side: "second", name: secondName, ref: secondField },
  ] as const;

  return (
    <form
      noValidate
      aria-label={`Wynik meczu: ${firstName} – ${secondName}`}
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(event.currentTarget);
      }}
    >
      {/* Aligned to the bottom, so the fields stay level when one name takes more lines. */}
      <div className="flex items-end gap-3">
        {fields.map(({ side, name, ref }) => (
          <div key={side} className="min-w-0 flex-1">
            <label htmlFor={`${id}-${side}`} className="mb-1 block text-center font-medium wrap-anywhere">
              {name}
            </label>
            <Input
              ref={ref}
              id={`${id}-${side}`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              autoFocus={autoFocus && side === "first"}
              className="font-heading text-center text-2xl font-semibold tabular-nums"
              value={draft[side]}
              // The numbers being sent must stay the ones on the screen.
              readOnly={pending}
              aria-invalid={draft.invalid ? "true" : undefined}
              aria-describedby={draft.error ? errorId : undefined}
              onChange={(event) => {
                onChange({ first: draft.first, second: draft.second, [side]: event.target.value });
              }}
            />
          </div>
        ))}
      </div>
      {draft.error && <ErrorMessage id={errorId} message={draft.error} />}
      <div className="flex gap-3">
        {/* Not `disabled`: that would drop focus from the pressed button. */}
        <Button type="submit" className="flex-1 aria-disabled:opacity-50" aria-disabled={busy ? "true" : undefined}>
          {pending ? "Zapisuję…" : "Zapisz wynik"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>
            Anuluj
          </Button>
        )}
      </div>
    </form>
  );
}
