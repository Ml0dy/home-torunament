import ErrorMessage from "@/components/tournaments/ErrorMessage";
import { Button } from "@/components/ui/button";

/** Typed numbers that were not saved, because the match got another result on a different device. */
export interface Notice {
  matchId: string;
  text: string;
  /** Shown where the form was, because that is where the organizer looks. */
  atTop: boolean;
}

/** Stays until closed: the form with the typed numbers is already gone. */
export default function ResultNotice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <ErrorMessage message={text} />
      <Button variant="ghost" className="text-muted-foreground" onClick={onClose}>
        Zamknij
      </Button>
    </div>
  );
}
