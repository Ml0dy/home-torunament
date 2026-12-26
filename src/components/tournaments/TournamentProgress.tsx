import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useResults } from "@/components/hooks/useResults";
import MatchResultForm, {
  EMPTY_DRAFT,
  type ResultDraft,
  type TypedResult,
} from "@/components/tournaments/MatchResultForm";
import ResultNotice, { type Notice } from "@/components/tournaments/ResultNotice";
import Schedule from "@/components/tournaments/Schedule";
import Standings from "@/components/tournaments/Standings";
import { cardClass } from "@/components/ui/card-class";
import { checkResult, parseScore, RESULT_RULE_MESSAGES } from "@/lib/result-rules";
import { findNextMatch } from "@/lib/services/standings";
import { cn } from "@/lib/utils";
import type { Match, Participant } from "@/types";

interface Props {
  tournamentId: string;
  participants: Participant[];
  /** In playing order. */
  initialMatches: Match[];
}

/** The next match, the standings and the schedule, all from the same confirmed matches. */
export default function TournamentProgress({ tournamentId, participants, initialMatches }: Props) {
  const { matches, savingId, save, isDoubleTap } = useResults(tournamentId, initialMatches);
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

  function openForm(matchId: string) {
    if (isDoubleTap()) return;
    // Rendered at once, because phones open the keyboard only when focus moves during the tap itself.
    flushSync(() => {
      setDraft(matchId, EMPTY_DRAFT);
    });
  }

  function closeForm(matchId: string) {
    flushSync(() => {
      updateDrafts({ ...latestDrafts.current, [matchId]: undefined });
    });
    document.getElementById(`match-${matchId}`)?.querySelector("button")?.focus();
  }

  /** Typed numbers of a match that turned out to have another result. */
  function findUnsaved(current: Match[]): Notice[] {
    return current.flatMap((match) => {
      const draft = latestDrafts.current[match.id];
      if (!draft || match.firstScore === null) return [];
      const first = draft.first.trim();
      const second = draft.second.trim();
      const isSaved = parseScore(first) === match.firstScore && parseScore(second) === match.secondScore;
      if (isSaved || (!first && !second)) return [];
      // Hard spaces keep each result in one line.
      const actual = `${match.firstScore}\u00a0:\u00a0${match.secondScore}`;
      const typed = `${first || "–"}\u00a0:\u00a0${second || "–"}`;
      const text = `Mecz ${nameMatch(match)} ma już wynik ${actual}. Nie zapisano ${typed}.`;
      return [{ matchId: match.id, text, atTop: match.id === nextMatch?.id }];
    });
  }

  async function submit(match: Match, form: HTMLFormElement) {
    if (savingId !== null || isDoubleTap()) return;
    const draft = latestDrafts.current[match.id] ?? EMPTY_DRAFT;
    const first = parseScore(draft.first);
    const second = parseScore(draft.second);
    const ruleError = checkResult(first, second);
    if (ruleError || first === null || second === null) {
      const error = ruleError ?? "score-invalid";
      setDraft(match.id, { ...draft, error: RESULT_RULE_MESSAGES[error], invalid: true });
      // A number compared with itself is at worst a draw, so this says whether the first one is correct.
      const isFirstCorrect = checkResult(first, first) !== "score-invalid";
      form.querySelectorAll("input")[error === "score-invalid" && isFirstCorrect ? 1 : 0].focus();
      return;
    }

    setDraft(match.id, { ...draft, error: null, invalid: false });
    setAnnouncement("");
    const answer = await save(match.id, first, second);
    if (!answer) return;
    if ("message" in answer) {
      setDraft(match.id, { ...draft, error: answer.message, invalid: false });
      return;
    }

    const unsaved = findUnsaved(answer.matches);
    const played = new Set(answer.matches.filter(({ firstScore }) => firstScore !== null).map(({ id }) => id));
    flushSync(() => {
      setNotices((current) => [...current, ...unsaved]);
      updateDrafts(Object.fromEntries(Object.entries(latestDrafts.current).filter(([id]) => !played.has(id))));
      if (answer.saved) setAnnouncement(`Zapisano wynik: ${nameMatch(match)} ${first} : ${second}.`);
    });
    // Focus was in a form that is gone. Someone already typing in another form keeps it.
    if (document.activeElement === null || document.activeElement === document.body) focusHeading();
  }

  function change(matchId: string, typed: TypedResult) {
    setDraft(matchId, { ...typed, error: null, invalid: false });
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
              onSubmit={(form) => void submit(nextMatch, form)}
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
        onCloseForm={closeForm}
        onChange={change}
        onSubmit={(match, form) => void submit(match, form)}
        onCloseNotice={closeNotice}
      />
    </div>
  );
}
