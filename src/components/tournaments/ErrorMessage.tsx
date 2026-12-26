import { CircleAlert } from "lucide-react";

export default function ErrorMessage({ id, message }: { id?: string; message: string }) {
  return (
    <p id={id} role="alert" className="text-destructive flex items-center gap-2 text-sm">
      <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 wrap-anywhere">{message}</span>
    </p>
  );
}
