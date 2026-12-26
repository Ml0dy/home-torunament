import { useId, useRef, useState, type SyntheticEvent } from "react";
import { CircleAlert, Trash2 } from "lucide-react";
import { flushSync } from "react-dom";
import { useDeleteTournament } from "@/components/hooks/useDeleteTournament";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const NAME_EMPTY = "Wpisz nazwę turnieju.";
const NAME_DIFFERENT = "Nazwa się nie zgadza. Wpisz ją tak, jak widać wyżej.";
/** The confirming button can appear right under the finger, so the second tap of a double tap must not count. */
const DOUBLE_TAP_MS = 500;

interface Props {
  tournamentId: string;
  name: string;
  /** A started tournament has to be confirmed with its name. */
  started: boolean;
  /** Shows a state that otherwise needs a click or a slow server; only the preview page uses this. */
  preview?: "question" | "mismatch" | "pending";
}

function ErrorMessage({ id, text }: { id: string; text: string }) {
  return (
    <p id={id} role="alert" className="text-destructive flex items-center gap-2 text-sm">
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      {text}
    </p>
  );
}

/** A deletion cannot be undone, hence the question. */
export default function DeleteTournament({ tournamentId, name, started, preview }: Props) {
  const deleteTournament = useDeleteTournament(tournamentId);
  const id = useId();
  const questionId = `${id}-question`;
  const nameId = `${id}-name`;
  const errorId = `${id}-error`;
  const openButton = useRef<HTMLButtonElement>(null);
  const question = useRef<HTMLParagraphElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const askedAt = useRef(0);
  const [asking, setAsking] = useState(preview !== undefined);
  /** Also true when another device started the tournament while this page was open. */
  const [needsName, setNeedsName] = useState(started);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<{ text: string; isAboutName: boolean } | null>(
    preview === "mismatch" ? { text: NAME_DIFFERENT, isAboutName: true } : null,
  );
  const [pending, setPending] = useState(preview === "pending");
  const isNameWrong = error?.isAboutName ?? false;

  function ask() {
    askedAt.current = performance.now();
    flushSync(() => {
      setAsking(true);
    });
    // The question, not a button: a second Enter must not confirm by accident.
    question.current?.focus();
    // This is the end of the page, so the buttons would open below the screen.
    question.current?.closest("form")?.scrollIntoView({ block: "nearest" });
  }

  function cancel() {
    flushSync(() => {
      setAsking(false);
      setTyped("");
      setError(null);
    });
    openButton.current?.focus();
  }

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    if (pending || preview || performance.now() - askedAt.current < DOUBLE_TAP_MS) return;
    if (needsName && !typed.trim()) {
      setError({ text: NAME_EMPTY, isAboutName: true });
      field.current?.focus();
      return;
    }

    // A pressed button gets disabled and would drop focus, and with it Escape.
    if (document.activeElement !== field.current) question.current?.focus({ preventScroll: true });
    setPending(true);
    setError(null);
    const failure = await deleteTournament(needsName ? typed : undefined);
    flushSync(() => {
      setPending(false);
      setNeedsName(needsName || failure.needsName);
      setError({
        // Without a name sent, the server explains that the tournament has started in the meantime.
        text: failure.needsName && needsName ? NAME_DIFFERENT : failure.message,
        isAboutName: failure.needsName,
      });
    });
    if (failure.needsName) field.current?.focus();
  }

  if (!asking) {
    return (
      <Button
        ref={openButton}
        variant="outline"
        className="text-destructive hover:text-destructive w-full sm:w-auto"
        onClick={ask}
      >
        <Trash2 aria-hidden="true" />
        Usuń turniej
      </Button>
    );
  }

  return (
    <form
      noValidate
      aria-labelledby={questionId}
      className="border-destructive bg-card text-card-foreground space-y-4 rounded-lg border p-4 sm:p-6"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !pending) cancel();
      }}
    >
      <p ref={question} id={questionId} tabIndex={-1} className="font-medium wrap-anywhere outline-none">
        Usunąć turniej „{name}”? {needsName ? "Znikną też skład, terminarz i wyniki." : "Zniknie też jego skład."} Nie
        da się tego cofnąć.
      </p>
      {needsName && (
        <div>
          <label htmlFor={nameId} className="mb-1 block text-sm font-medium">
            Aby potwierdzić, wpisz nazwę turnieju
          </label>
          <Input
            ref={field}
            id={nameId}
            type="text"
            value={typed}
            readOnly={pending}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={isNameWrong ? "true" : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setTyped(event.target.value);
              setError(null);
            }}
          />
        </div>
      )}
      {error && <ErrorMessage id={errorId} text={error.text} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="destructive" disabled={pending}>
          {pending ? "Usuwam…" : "Usuń"}
        </Button>
        <Button type="button" variant="outline" disabled={pending} onClick={cancel}>
          Anuluj
        </Button>
        {/* Screen readers do not announce the label of a button that gets disabled. */}
        <p role="status" className="sr-only">
          {pending && "Usuwam…"}
        </p>
      </div>
    </form>
  );
}
