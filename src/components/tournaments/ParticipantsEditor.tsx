import { useId, useRef, useState, type SyntheticEvent } from "react";
import { CircleAlert, Pencil, Trash2 } from "lucide-react";
import { flushSync } from "react-dom";
import { useParticipants, type SaveResult } from "@/components/hooks/useParticipants";
import StartTournament from "@/components/tournaments/StartTournament";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PARTICIPANT_NAME_MAX_LENGTH, PARTICIPANTS_MAX, PARTICIPANTS_MIN } from "@/lib/participant-rules";
import type { Participant } from "@/types";

const NAME_EMPTY = "Podaj imię uczestnika.";
const NAME_NOT_ADDED = "Przed startem dodaj to imię albo wyczyść pole.";
const RENAME_NOT_SAVED = "Przed startem zapisz albo anuluj tę zmianę.";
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

/** After a slow save the user may already be typing elsewhere; focus must stay there. */
function hasMovedOn(from: Element | null) {
  const active = document.activeElement;
  return active !== null && active !== document.body && !from?.contains(active);
}

interface RowProps {
  participant: Participant;
  position: number;
  onEditingChange: (editing: boolean) => void;
  /** The start waits for this row's unsaved edit. */
  blocksStart: boolean;
  onRename: (name: string) => Promise<SaveResult>;
  onRemove: () => Promise<SaveResult>;
  /** The pressed button is gone, so focus needs another place. */
  onFocusLost: () => void;
}

function ParticipantRow({
  participant,
  position,
  onEditingChange,
  blocksStart,
  onRename,
  onRemove,
  onFocusLost,
}: RowProps) {
  const errorId = useId();
  const row = useRef<HTMLLIElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const editError = error ?? (blocksStart ? RENAME_NOT_SAVED : null);

  function startEditing() {
    // Rendered at once, because phones open the keyboard only when focus moves during the tap itself.
    flushSync(() => {
      setDraft(participant.name);
      setError(null);
      onEditingChange(true);
    });
    field.current?.focus();
  }

  function stopEditing() {
    flushSync(() => {
      setDraft(null);
      setError(null);
      onEditingChange(false);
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
    if (!result.ok) setError(result.message);
    else if (hasMovedOn(row.current)) {
      setDraft(null);
      onEditingChange(false);
    } else stopEditing();
  }

  async function remove() {
    const element = row.current;
    setPending(true);
    setError(null);
    const result = await onRemove();
    if (result.ok) {
      if (!hasMovedOn(element)) onFocusLost();
      return;
    }
    setPending(false);
    setError(result.message);
  }

  return (
    <li ref={row} className="px-4 py-2 sm:px-6">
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
            <div className="min-w-0 flex-1">
              <Input
                {...nameFieldProps}
                ref={field}
                value={draft}
                aria-label={`Nowe imię dla: ${participant.name}`}
                aria-invalid={editError ? "true" : undefined}
                aria-describedby={editError ? errorId : undefined}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setError(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !pending) stopEditing();
                }}
              />
              {editError && <ErrorMessage id={errorId} message={editError} />}
            </div>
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
      {error && draft === null && (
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
  const { participants, add, rename, remove, start, notice } = useParticipants(tournamentId, initialParticipants);
  const id = useId();
  const nameId = `${id}-name`;
  const errorId = `${id}-error`;
  const heading = useRef<HTMLHeadingElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** Submitted names that the server has not confirmed yet, in order. */
  const [saving, setSaving] = useState<string[]>([]);
  const queue = useRef<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  /** Renames and removals that the server has not confirmed yet. */
  const [changes, setChanges] = useState(0);
  const [confirmingStart, setConfirmingStart] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  /** Rows open for editing. */
  const editing = useRef(new Set<string>());
  const [blockingRow, setBlockingRow] = useState<string | null>(null);

  const count = participants.length;
  const missing = PARTICIPANTS_MIN - count;

  function focusHeading() {
    // Without scrolling, so the next tap does not land on another row.
    heading.current?.focus({ preventScroll: true });
  }

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    // Now, not after saving: phones keep the keyboard open only when focus moves during the tap itself.
    field.current?.focus();
    const added = name.trim();
    const isSaving = queue.current.length > 0;
    if (!added) {
      // A second tap right after the first one is not a mistake worth a message.
      if (!isSaving) setError(NAME_EMPTY);
      return;
    }

    // Cleared at once, so the next name can be typed while this one is being saved.
    setName("");
    setError(null);
    queue.current = [...queue.current, added];
    setSaving(queue.current);
    if (!isSaving) void saveQueue();
  }

  /** One at a time, so the roster keeps the order in which the names were typed. */
  async function saveQueue() {
    const failed: string[] = [];
    while (queue.current.length > 0) {
      const added = queue.current[0];
      setAnnouncement("");
      const result = await add(added);
      queue.current = queue.current.slice(1);
      setSaving(queue.current);

      if (result.ok) {
        setAnnouncement(`Dodano: ${added}.`);
        // The 16th participant replaces the field with a message, so focus needs another place.
        if (result.count >= PARTICIPANTS_MAX && !hasMovedOn(field.current?.form ?? null)) focusHeading();
        continue;
      }

      failed.push(added);
      const canGiveBack = failed.length === 1 && queue.current.length === 0 && field.current?.value === "";
      if (canGiveBack) setName(added);
      setError(canGiveBack ? result.message : `Nie dodano: ${failed.join(", ")}. ${result.message}`);
    }
  }

  async function track(change: Promise<SaveResult>) {
    setChanges((current) => current + 1);
    const result = await change;
    setChanges((current) => current - 1);
    return result;
  }

  async function removeAndAnnounce(participant: Participant) {
    setAnnouncement("");
    const result = await track(remove(participant.id));
    if (result.ok) setAnnouncement(`Usunięto: ${participant.name}.`);
    return result;
  }

  /** Nothing typed may be left out silently, because names cannot be changed after the start. */
  function checkUnsaved() {
    const row = participants.find((participant) => editing.current.has(participant.id));
    if (row) {
      setBlockingRow(row.id);
      list.current?.querySelector("input")?.focus();
      return false;
    }
    if (field.current && name.trim()) {
      setError(NAME_NOT_ADDED);
      field.current.focus();
      return false;
    }
    return true;
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      {/* The question about the start names this roster, so it must not change while the question is open. */}
      <fieldset disabled={confirmingStart} className="min-w-0">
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
                <Button type="submit">Dodaj</Button>
              </div>
            </form>
          )}
          {error && <ErrorMessage id={errorId} message={error} />}

          {missing > 0 && (
            <p className="text-muted-foreground text-sm">
              Turniej wymaga co najmniej {PARTICIPANTS_MIN} uczestników. Brakuje: {missing}.
            </p>
          )}
        </div>
        <p role="status" className="sr-only">
          {announcement}
        </p>

        {count + saving.length > 0 && (
          <ol ref={list} className="border-border divide-border divide-y border-t">
            {participants.map((participant, index) => (
              <ParticipantRow
                key={participant.id}
                participant={participant}
                position={index + 1}
                blocksStart={blockingRow === participant.id}
                onEditingChange={(isEditing) => {
                  setBlockingRow(null);
                  if (isEditing) {
                    editing.current.add(participant.id);
                    setError(null);
                  } else editing.current.delete(participant.id);
                }}
                onRename={(newName) => track(rename(participant.id, newName))}
                onRemove={() => removeAndAnnounce(participant)}
                onFocusLost={focusHeading}
              />
            ))}
            {saving.map((savedName, index) => (
              <li key={`${index}-${savedName}`} className="text-muted-foreground flex gap-3 px-4 py-2 sm:px-6">
                <span className="w-5 shrink-0" />
                <span className="min-w-0 flex-1 py-2.5 wrap-anywhere">{savedName}</span>
                <span className="shrink-0 py-3 text-sm">Zapisuję…</span>
              </li>
            ))}
          </ol>
        )}
      </fieldset>

      <div className="border-border border-t p-4 sm:p-6">
        <StartTournament
          count={count}
          busy={saving.length > 0 || changes > 0}
          confirming={confirmingStart}
          onConfirmingChange={setConfirmingStart}
          onBeforeAsk={checkUnsaved}
          notice={notice}
          onStart={start}
        />
      </div>
    </section>
  );
}
