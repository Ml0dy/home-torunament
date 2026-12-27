import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useResults } from "@/components/hooks/useResults";
import MatchResultForm, { EMPTY_DRAFT, type ResultDraft } from "@/components/tournaments/MatchResultForm";
import ResultNotice, { type Notice } from "@/components/tournaments/ResultNotice";
import Schedule from "@/components/tournaments/Schedule";
import Standings from "@/components/tournaments/Standings";
import { cardClass } from "@/components/ui/card-class";
import { reloadWhenConnected } from "@/lib/send-request";
import { checkResult, parseScore, RESULT_RULE_MESSAGES } from "@/lib/result-rules";
import {
  hasNothingToSend,
  reconcileDrafts,
  type Score,
  type TypedResult,
  type UnsavedResult,
} from "@/lib/services/result-drafts";
import { findNextMatch } from "@/lib/services/standings";
import { cn } from "@/lib/utils";
import type { Match, Participant } from "@/types";

interface Props {
  tournamentId: string;
  participants: Participant[];
  /** In playing order. */
  initialMatches: Match[];
}

/** A field left empty. */
const orDash = (text = "") => (text === "" ? "–" : text);

/** The next match, the standings and the schedule, all from the same confirmed matches. */
export default function TournamentProgress({ tournamentId, participants, initialMatches }: Props) {
  const {
    matches,
    savingId,
    change: changeResult,
    markReplaced,
    isDoubleTap,
  } = useResults(tournamentId, initialMatches);
  /**
   * By match id, because a match open in the schedule can move to the top of the page and must keep its numbers.
   * A match in the schedule has its form open when it has a draft.
   */
  const [drafts, setDrafts] = useState<Partial<Record<string, ResultDraft>>>({});
  // The newest drafts, also for a save that started before the last render.
  const latestDrafts = useRef(drafts);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);

  const nextMatch = findNextMatch(matches);
  const names = new Map(participants.map(({ id, name }) => [id, name]));
  const nameOf = (id: string) => names.get(id) ?? "";
  const nameMatch = (match: Match) => `${nameOf(match.firstId)} – ${nameOf(match.secondId)}`;

  function updateDrafts(next: Partial<Record<string, ResultDraft>>) {
    latestDrafts.current = next;
    setDrafts(next);
  }

  function setDraft(matchId: string, draft: ResultDraft) {
    updateDrafts({ ...latestDrafts.current, [matchId]: draft });
  }

  function focusHeading() {
    // Without scrolling, so the next tap does not land on something else.
    heading.current?.focus({ preventScroll: true });
  }

  const findInRow = (matchId: string, selector: string) =>
    document.getElementById(`match-${matchId}`)?.querySelector<HTMLElement>(selector);

  function openForm({ id, firstScore, secondScore }: Match) {
    if (isDoubleTap()) return;
    const isPlayed = firstScore !== null && secondScore !== null;
    // Rendered at once, because phones open the keyboard only when focus moves during the tap itself.
    flushSync(() => {
      setDraft(
        id,
        isPlayed
          ? {
              ...EMPTY_DRAFT,
              first: String(firstScore),
              second: String(secondScore),
              expected: { firstScore, secondScore },
            }
          : EMPTY_DRAFT,
      );
    });
    if (isPlayed) markReplaced();
    const field = findInRow(id, "input") as HTMLInputElement | null | undefined;
    field?.focus();
    // The first digit replaces the old number.
    field?.select();
  }

  function closeForm(matchId: string) {
    flushSync(() => {
      updateDrafts({ ...latestDrafts.current, [matchId]: undefined });
    });
    markReplaced();
    findInRow(matchId, "button[name=open]")?.focus();
  }

  async function cancelForm(matchId: string) {
    if (isDoubleTap()) return;
    const findDraft = () => latestDrafts.current[matchId];
    if (findDraft()?.unconfirmed) {
      // The page may show a result that is no longer true, and only the server knows.
      const error = await reloadWhenConnected();
      // An answer for another match can close this form in the meantime.
      const draft = findDraft();
      if (draft) setDraft(matchId, { ...draft, error, invalid: false });
      return;
    }
    closeForm(matchId);
  }

  /** Shows the question before clearing, or the form again. */
  function setClearing(matchId: string, clearing: boolean) {
    const draft = latestDrafts.current[matchId];
    if (!draft || isDoubleTap()) return;
    flushSync(() => {
      setDraft(matchId, { ...draft, error: null, invalid: false, clearing });
    });
    markReplaced();
    // The question takes focus on its own. Back in the form a field would open the keyboard.
    if (!clearing) findInRow(matchId, "button[name=clear]")?.focus();
  }

  /** Explains every change that was given up, because the match is no longer as the organizer saw it. */
  function toNotices(before: typeof drafts, kept: typeof drafts, unsaved: UnsavedResult[], current: Match[]): Notice[] {
    return current.flatMap((match) => {
      const { id, firstScore, secondScore } = match;
      const draft = before[id];
      if (!draft || kept[id]) return [];
      const isPlayed = firstScore !== null;
      const typed = unsaved.find(({ matchId }) => matchId === id);
      // Clearing a match that another device has already cleared is done, not refused.
      if (draft.clearing ? !isPlayed : !typed) return [];
      // Hard spaces keep each result in one line.
      const state = isPlayed
        ? `ma ${draft.expected ? "teraz" : "już"} wynik ${firstScore}\u00a0:\u00a0${secondScore}`
        : "nie ma już wyniku";
      const refusal = draft.clearing
        ? "Nie wyczyszczono go."
        : `Nie zapisano ${orDash(typed?.first)}\u00a0:\u00a0${orDash(typed?.second)}.`;
      return [{ matchId: id, text: `Mecz ${nameMatch(match)} ${state}. ${refusal}`, atTop: id === nextMatch?.id }];
    });
  }

  function submit(match: Match, form: HTMLFormElement) {
    if (savingId !== null || isDoubleTap()) return;
    const draft = latestDrafts.current[match.id] ?? EMPTY_DRAFT;
    const firstScore = parseScore(draft.first);
    const secondScore = parseScore(draft.second);
    const ruleError = checkResult(firstScore, secondScore);
    if (ruleError || firstScore === null || secondScore === null) {
      const error = ruleError ?? "score-invalid";
      setDraft(match.id, { ...draft, error: RESULT_RULE_MESSAGES[error], invalid: true });
      // A number compared with itself is at worst a draw, so this says whether the first one is correct.
      const isFirstCorrect = checkResult(firstScore, firstScore) !== "score-invalid";
      form.querySelectorAll("input")[error === "score-invalid" && isFirstCorrect ? 1 : 0].focus();
      return;
    }
    if (hasNothingToSend(draft)) {
      closeForm(match.id);
      return;
    }
    void send(match, draft, { firstScore, secondScore });
  }

  function clear(match: Match) {
    const draft = latestDrafts.current[match.id];
    if (!draft || savingId !== null || isDoubleTap()) return;
    void send(match, draft, null);
  }

  async function send(match: Match, draft: ResultDraft, wanted: Score | null) {
    setDraft(match.id, { ...draft, error: null, invalid: false });
    setAnnouncement("");
    const answer = await changeResult(match.id, draft.expected, wanted);
    if (!answer) return;
    if ("message" in answer) {
      setDraft(match.id, { ...draft, error: answer.message, invalid: false, unconfirmed: true });
      return;
    }

    // A saved change is done, even when another device has already replaced it.
    const before = answer.saved ? { ...latestDrafts.current, [match.id]: undefined } : latestDrafts.current;
    const { kept, unsaved } = reconcileDrafts(before, answer.matches);
    const added = toNotices(before, kept, unsaved, answer.matches);
    const outdated = new Set(added.map(({ matchId }) => matchId));
    if (answer.saved) outdated.add(match.id);
    flushSync(() => {
      setNotices((current) => [...current.filter(({ matchId }) => !outdated.has(matchId)), ...added]);
      updateDrafts(kept);
      if (answer.saved) setAnnouncement(describeChange(match, draft.expected, wanted));
    });
    // Focus was in a form that is gone. Someone already typing in another form keeps it.
    if (document.activeElement !== null && document.activeElement !== document.body) return;
    const button = draft.expected && findInRow(match.id, "button[name=open]");
    // A cleared match can be the next one, which has no button in the schedule.
    if (button) button.focus({ preventScroll: true });
    else focusHeading();
  }

  function describeChange(match: Match, expected: Score | null, wanted: Score | null) {
    if (!wanted) return `Wyczyszczono wynik: ${nameMatch(match)}.`;
    const result = `${nameOf(match.firstId)} ${wanted.firstScore} : ${wanted.secondScore} ${nameOf(match.secondId)}`;
    return `${expected ? "Poprawiono" : "Zapisano"} wynik: ${result}.`;
  }

  function change(matchId: string, typed: TypedResult) {
    setDraft(matchId, { ...EMPTY_DRAFT, ...latestDrafts.current[matchId], ...typed, error: null, invalid: false });
  }

  function closeNotice(matchId: string) {
    flushSync(() => {
      setNotices((current) => current.filter((notice) => notice.matchId !== matchId));
    });
    focusHeading();
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="next-match-heading" className="space-y-4">
        {notices
          .filter(({ atTop }) => atTop)
          .map(({ matchId, text }) => (
            <ResultNotice
              key={matchId}
              text={text}
              onClose={() => {
                closeNotice(matchId);
              }}
            />
          ))}
        <div className={cn(cardClass, nextMatch && "border-primary", "space-y-4 p-4 sm:p-6")}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h2
              ref={heading}
              id="next-match-heading"
              tabIndex={-1}
              className={cn("text-xl font-semibold outline-none", nextMatch && "text-primary")}
            >
              {nextMatch ? "Najbliższy mecz" : "Wszystkie mecze rozegrane."}
            </h2>
            {nextMatch && (
              <p className="font-heading text-lg font-semibold tabular-nums">{`Kolejka ${nextMatch.round}`}</p>
            )}
          </div>
          {nextMatch && (
            <MatchResultForm
              key={nextMatch.id}
              firstName={nameOf(nextMatch.firstId)}
              secondName={nameOf(nextMatch.secondId)}
              draft={drafts[nextMatch.id] ?? EMPTY_DRAFT}
              pending={savingId === nextMatch.id}
              busy={savingId !== null}
              onChange={(typed) => {
                change(nextMatch.id, typed);
              }}
              onSubmit={(form) => {
                submit(nextMatch, form);
              }}
            />
          )}
        </div>
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </section>

      <Standings participants={participants} matches={matches} />

      <Schedule
        participants={participants}
        matches={matches}
        nextMatchId={nextMatch?.id ?? null}
        drafts={drafts}
        savingId={savingId}
        notices={notices.filter(({ atTop }) => !atTop)}
        onOpenForm={openForm}
        onCloseForm={(matchId) => void cancelForm(matchId)}
        onChange={change}
        onSubmit={submit}
        onAskToClear={(matchId) => {
          setClearing(matchId, true);
        }}
        onCancelClearing={(matchId) => {
          setClearing(matchId, false);
        }}
        onClear={clear}
        onCloseNotice={closeNotice}
      />
    </div>
  );
}
