import { cardClass } from "@/components/ui/card-class";
import { calculateStandings } from "@/lib/services/standings";
import { cn } from "@/lib/utils";
import type { Match, Participant } from "@/types";

const COLUMNS = [
  { short: "Pkt", full: "Punkty" },
  { short: "M", full: "Mecze" },
  { short: "W", full: "Wygrane" },
  { short: "P", full: "Porażki" },
  { short: "MP", full: "Małe punkty, zdobyte i stracone" },
  { short: "+/−", full: "Bilans małych punktów" },
];
const cell = "px-1 py-3 sm:px-2";
const number = cn(cell, "text-center");

function formatBalance(balance: number) {
  if (balance === 0) return "0";
  return balance > 0 ? `+${balance}` : `−${-balance}`;
}

interface Props {
  participants: Participant[];
  matches: Match[];
}

/** Always counted from all matches, so no trace of an earlier state can stay. */
export default function Standings({ participants, matches }: Props) {
  return (
    <section aria-labelledby="standings-heading" className="space-y-4">
      <h2 id="standings-heading" className="text-xl font-semibold">
        Tabela
      </h2>
      <div className={cardClass}>
        <table aria-labelledby="standings-heading" className="w-full">
          <thead className="text-muted-foreground text-sm">
            <tr>
              <th scope="col" className={cn(cell, "relative pl-2 font-medium sm:pl-6")}>
                <span aria-hidden="true">#</span>
                <span className="sr-only">Miejsce</span>
              </th>
              <th scope="col" className={cn(cell, "text-left font-medium sm:w-1/2")}>
                Gracz
              </th>
              {COLUMNS.map(({ short, full }) => (
                <th
                  key={short}
                  scope="col"
                  title={full}
                  className={cn(number, "relative font-medium whitespace-nowrap last:pr-2 sm:last:pr-6")}
                >
                  <span aria-hidden="true">{short}</span>
                  <span className="sr-only">{full}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="font-heading font-semibold tabular-nums sm:text-lg">
            {calculateStandings(participants, matches).map(
              ({ participant, points, played, won, lost, scored, conceded, balance }, index) => (
                <tr key={participant.id} className="border-border border-t">
                  <td className={cn(number, "text-muted-foreground pl-2 sm:pl-6")}>{index + 1}</td>
                  <th scope="row" className={cn(cell, "text-left font-sans text-base font-medium wrap-anywhere")}>
                    {participant.name}
                  </th>
                  <td className={number}>{points}</td>
                  <td className={cn(number, "text-muted-foreground")}>{played}</td>
                  <td className={cn(number, "text-muted-foreground")}>{won}</td>
                  <td className={cn(number, "text-muted-foreground")}>{lost}</td>
                  {/* Breaks after the colon on a narrow screen, when the numbers are long. */}
                  <td className={cn(number, "text-muted-foreground")}>{`${scored}\u00a0: ${conceded}`}</td>
                  <td className={cn(number, "pr-2 whitespace-nowrap sm:pr-6")}>{formatBalance(balance)}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
