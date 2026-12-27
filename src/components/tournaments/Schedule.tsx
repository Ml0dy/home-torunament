import ClearResultQuestion from "@/components/tournaments/ClearResultQuestion";
import MatchResultForm, { type ResultDraft } from "@/components/tournaments/MatchResultForm";
import ResultNotice, { type Notice } from "@/components/tournaments/ResultNotice";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/card-class";
import type { TypedResult } from "@/lib/services/result-drafts";
import { findPausing, type Pairing } from "@/lib/services/schedule";
import { cn } from "@/lib/utils";
import type { Match, Participant } from "@/types";

interface Props {
  participants: Participant[];
  /** In playing order. */
  matches: Match[];
  nextMatchId: string | null;
  /** By match id. A match other than the next one has its form open when it has a draft. */
  drafts: Partial<Record<string, ResultDraft>>;
  savingId: string | null;
  notices: Notice[];
  onOpenForm: (match: Match) => void;
  onCloseForm: (matchId: string) => void;
  onChange: (matchId: string, typed: TypedResult) => void;
  onSubmit: (match: Match, form: HTMLFormElement) => void;
  onAskToClear: (matchId: string) => void;
  onCancelClearing: (matchId: string) => void;
  onClear: (match: Match) => void;
  onCloseNotice: (matchId: string) => void;
}

function MatchPlayers({ match, first, second }: { match: Match; first?: string; second?: string }) {
  const { firstScore, secondScore } = match;
  const isPlayed = firstScore !== null && secondScore !== null;
  const nameClass = (won: boolean) =>
    cn("min-w-0 flex-1 wrap-anywhere", isPlayed && (won ? "text-primary font-bold" : "text-muted-foreground"));
  return (
    <div className="flex items-center gap-3 font-medium">
      <span className={cn(nameClass(isPlayed && firstScore > secondScore), "text-right")}>{first}</span>
      {isPlayed ? (
        <span className="font-heading shrink-0 text-xl font-semibold tabular-nums">
          {`${firstScore} : ${secondScore}`}
        </span>
      ) : (
        <span className="text-muted-foreground shrink-0">–</span>
      )}
      <span className={nameClass(isPlayed && secondScore > firstScore)}>{second}</span>
    </div>
  );
}

export default function Schedule({
  participants,
  matches,
  nextMatchId,
  drafts,
  savingId,
  notices,
  onOpenForm,
  onCloseForm,
  onChange,
  onSubmit,
  onAskToClear,
  onCancelClearing,
  onClear,
  onCloseNotice,
}: Props) {
  const names = new Map(participants.map(({ id, name }) => [id, name]));
  const ids = [...names.keys()];
  // Not `Map.groupBy`: phones with iOS 16 do not have it.
  const rounds = [...new Set(matches.map(({ round }) => round))].map((number) => {
    const roundMatches = matches.filter(({ round }) => round === number);
    const pausing = findPausing(
      ids,
      roundMatches.map(({ firstId, secondId }): Pairing => [firstId, secondId]),
    );
    return { number, matches: roundMatches, pausing: pausing && names.get(pausing) };
  });

  function renderEntry(match: Match) {
    const isPlayed = match.firstScore !== null;
    // The next match has its form at the top of the page.
    if (match.id === nextMatchId) {
      return <p className="text-primary text-center text-sm font-medium">Najbliższy mecz</p>;
    }
    const firstName = names.get(match.firstId) ?? "";
    const secondName = names.get(match.secondId) ?? "";
    const draft = drafts[match.id];
    if (draft?.clearing && draft.expected) {
      return (
        <ClearResultQuestion
          result={draft.expected}
          error={draft.error}
          pending={savingId === match.id}
          busy={savingId !== null}
          onConfirm={() => {
            onClear(match);
          }}
          onCancel={() => {
            onCancelClearing(match.id);
          }}
        />
      );
    }
    if (draft) {
      return (
        <MatchResultForm
          firstName={firstName}
          secondName={secondName}
          draft={draft}
          pending={savingId === match.id}
          busy={savingId !== null}
          onChange={(typed) => {
            onChange(match.id, typed);
          }}
          onSubmit={(form) => {
            onSubmit(match, form);
          }}
          onCancel={() => {
            onCloseForm(match.id);
          }}
          onClear={
            isPlayed
              ? () => {
                  onAskToClear(match.id);
                }
              : undefined
          }
        />
      );
    }
    return (
      <div className="flex justify-center">
        <Button
          name="open"
          variant="ghost"
          className="text-muted-foreground"
          aria-label={`${isPlayed ? "Popraw" : "Wpisz"} wynik: ${firstName} – ${secondName}`}
          onClick={() => {
            onOpenForm(match);
          }}
        >
          {isPlayed ? "Popraw" : "Wpisz wynik"}
        </Button>
      </div>
    );
  }

  // Counts and pauses are single texts, and matches the only <li> elements: scripts/smoke.mjs reads them from the HTML.
  return (
    <section aria-labelledby="schedule-heading" className="space-y-4">
      <div>
        <h2 id="schedule-heading" className="text-xl font-semibold">
          Terminarz
        </h2>
        <p className="text-muted-foreground text-sm tabular-nums">
          {`Uczestnicy: ${participants.length} · Mecze: ${matches.length} · Kolejki: ${rounds.length}`}
        </p>
      </div>

      {rounds.map((round) => (
        <div key={round.number} className={cardClass}>
          <h3 className="border-border border-b px-4 py-3 text-lg font-semibold tabular-nums sm:px-6">
            {`Kolejka ${round.number}`}
          </h3>
          <ol className="divide-border divide-y">
            {round.matches.map((match) => (
              <li key={match.id} id={`match-${match.id}`} className="space-y-2 px-4 py-3 sm:px-6">
                <MatchPlayers match={match} first={names.get(match.firstId)} second={names.get(match.secondId)} />
                {renderEntry(match)}
                {notices
                  .filter(({ matchId }) => matchId === match.id)
                  .map(({ matchId, text }) => (
                    <ResultNotice
                      key={matchId}
                      text={text}
                      onClose={() => {
                        onCloseNotice(matchId);
                      }}
                    />
                  ))}
              </li>
            ))}
          </ol>
          {round.pausing && (
            <p className="text-muted-foreground border-border border-t px-4 py-3 text-center text-sm wrap-anywhere sm:px-6">
              {`Pauzuje: ${round.pausing}`}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}
