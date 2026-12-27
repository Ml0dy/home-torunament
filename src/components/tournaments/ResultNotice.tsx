import ErrorMessage from "@/components/tournaments/ErrorMessage";
import { Button } from "@/components/ui/button";

/** A change that was not saved, because another device changed the result first. */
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
