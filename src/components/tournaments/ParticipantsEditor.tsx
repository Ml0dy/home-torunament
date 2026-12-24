import { useId, useRef, useState, type SyntheticEvent } from "react";
import { CircleAlert, Pencil, Trash2 } from "lucide-react";
import { flushSync } from "react-dom";
import { useParticipants, type SaveResult } from "@/components/hooks/useParticipants";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PARTICIPANT_NAME_MAX_LENGTH, PARTICIPANTS_MAX, PARTICIPANTS_MIN } from "@/lib/participant-rules";
import type { Participant } from "@/types";

const NAME_EMPTY = "Podaj imię uczestnika.";
const nameFieldProps = {
  type: "text",
  maxLength: PARTICIPANT_NAME_MAX_LENGTH,
  autoComplete: "off",
  autoCapitalize: "words",
  spellCheck: false,
} as const;

function ErrorMessage({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} role="alert" className="text-destructive mt-2 flex items-center gap-2 text-sm">
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      {message}
    </p>
  );
}

interface RowProps {
  participant: Participant;
  position: number;
  onEdit: () => void;
  onRename: (name: string) => Promise<SaveResult>;
  onRemove: () => Promise<SaveResult>;
}

function ParticipantRow({ participant, position, onEdit, onRename, onRemove }: RowProps) {
  const errorId = useId();
  const editButton = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function startEditing() {
    // Rendered at once, because phones open the keyboard only when focus moves during the tap itself.
    flushSync(() => {
      setDraft(participant.name);
      setError(null);
      onEdit();
    });
    field.current?.focus();
  }

  function stopEditing() {
    flushSync(() => {
      setDraft(null);
      setError(null);
    });
    editButton.current?.focus();
  }

  async function save(event: SyntheticEvent) {
    event.preventDefault();
    if (pending || draft === null) return;
    const name = draft.trim();
    if (name === participant.name) {
      stopEditing();
      return;
    }
    field.current?.focus();
    if (!name) {
      setError(NAME_EMPTY);
      return;
    }

    setPending(true);
    setError(null);
    const result = await onRename(name);
    setPending(false);
    if (result.ok) stopEditing();
    else setError(result.message);
  }

  async function remove() {
    setPending(true);
    setError(null);
    const result = await onRemove();
    if (result.ok) return; // The row is gone.
    setPending(false);
    setError(result.message);
  }

  return (
    <li className="px-4 py-2 sm:px-6">
      <div className="flex items-start gap-3">
        <span className="text-muted-foreground font-heading w-5 shrink-0 text-right text-lg leading-11 font-semibold tabular-nums">
          {position}
        </span>
        {draft === null ? (
          <>
            <span className="min-w-0 flex-1 py-2.5 font-medium wrap-anywhere">{participant.name}</span>
            <div className="flex shrink-0">
              <Button
                ref={editButton}
                variant="ghost"
                className="text-muted-foreground min-w-11 px-3"
                aria-label={`Edytuj: ${participant.name}`}
                disabled={pending}
                onClick={startEditing}
              >
                <Pencil aria-hidden="true" />
                <span className="hidden sm:inline">Edytuj</span>
              </Button>
              <Button
                variant="ghost"
                className="text-muted-foreground hover:text-destructive min-w-11 px-3"
                aria-label={`Usuń: ${participant.name}`}
                disabled={pending}
                onClick={remove}
              >
                <Trash2 aria-hidden="true" />
                <span className="hidden sm:inline">Usuń</span>
              </Button>
            </div>
          </>
        ) : (
          <form noValidate onSubmit={save} className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row">
            <Input
              {...nameFieldProps}
              ref={field}
              value={draft}
              aria-label={`Nowe imię dla: ${participant.name}`}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setDraft(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape" && !pending) stopEditing();
              }}
            />
            <div className="flex gap-2">
              <Button type="submit" disabled={pending}>
                {pending ? "Zapisuję…" : "Zapisz"}
              </Button>
              <Button type="button" variant="ghost" disabled={pending} onClick={stopEditing}>
                Anuluj
              </Button>
            </div>
          </form>
        )}
      </div>
      {error && (
        <div className="pb-2 pl-8">
          <ErrorMessage id={errorId} message={error} />
        </div>
      )}
    </li>
  );
}

interface Props {
  tournamentId: string;
  initialParticipants: Participant[];
}

export default function ParticipantsEditor({ tournamentId, initialParticipants }: Props) {
  const { participants, add, rename, remove } = useParticipants(tournamentId, initialParticipants);
  const id = useId();
  const nameId = `${id}-name`;
  const errorId = `${id}-error`;
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [announcement, setAnnouncement] = useState("");

  const count = participants.length;
  const missing = PARTICIPANTS_MIN - count;

  async function submit(event: SyntheticEvent) {
    event.preventDefault();
    // Now, not after saving: phones keep the keyboard open only when focus moves during the tap itself.
    field.current?.focus();
    if (pending) return;
    const added = name.trim();
    if (!added) {
      setError(NAME_EMPTY);
      return;
    }

    setPending(true);
    setError(null);
    setAnnouncement("");
    const result = await add(added);
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    // Keeps what was typed while saving.
    setName((current) => (current === name ? "" : current));
    setAnnouncement(`Dodano: ${added}.`);
    // The 16th participant replaces the field with a message, so focus needs another place.
    if (count + 1 >= PARTICIPANTS_MAX) heading.current?.focus();
  }

  async function removeAndAnnounce(participant: Participant) {
    setAnnouncement("");
    const result = await remove(participant.id);
    if (result.ok) {
      setAnnouncement(`Usunięto: ${participant.name}.`);
      // The pressed button is gone. The heading takes focus, because the field would open the keyboard.
      heading.current?.focus();
    }
    return result;
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      <div className="space-y-4 p-4 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 ref={heading} id={`${id}-heading`} tabIndex={-1} className="text-xl font-semibold outline-none">
            Uczestnicy
          </h2>
          <p className="font-heading text-lg font-semibold tabular-nums">
            {count} z {PARTICIPANTS_MAX}
          </p>
        </div>

        {count >= PARTICIPANTS_MAX ? (
          <p className="text-muted-foreground">Skład jest pełny. Aby dodać kogoś innego, najpierw usuń uczestnika.</p>
        ) : (
          <form noValidate onSubmit={submit}>
            <label htmlFor={nameId} className="mb-1 block text-sm font-medium">
              Imię lub ksywa
            </label>
            <div className="flex gap-3">
              <Input
                {...nameFieldProps}
                ref={field}
                id={nameId}
                value={name}
                placeholder="np. Tomek"
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? errorId : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  setError(null);
                }}
              />
              <Button type="submit" disabled={pending}>
                Dodaj
              </Button>
            </div>
            {error && <ErrorMessage id={errorId} message={error} />}
          </form>
        )}

        {missing > 0 && (
          <p className="text-muted-foreground text-sm">
            Turniej wymaga co najmniej {PARTICIPANTS_MIN} uczestników. Brakuje: {missing}.
          </p>
        )}
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>

      {count > 0 && (
        <ol className="border-border divide-border divide-y border-t">
          {participants.map((participant, index) => (
            <ParticipantRow
              key={participant.id}
              participant={participant}
              position={index + 1}
              onEdit={() => {
                setError(null);
              }}
              onRename={(newName) => rename(participant.id, newName)}
              onRemove={() => removeAndAnnounce(participant)}
            />
          ))}
        </ol>
      )}
    </section>
  );
}
