import { useEffect, useId, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { CircleAlert, Eye, EyeOff, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AUTH_ERROR_MESSAGES,
  findCredentialsError,
  PASSWORD_MIN_LENGTH,
  type AuthErrorCode,
  type AuthMode,
} from "@/lib/auth-rules";

const SUBMITTED_EMAIL = "auth-submitted-email";
const CARRIED_EMAIL = "auth-carried-email";

const LABELS = {
  signin: { submit: "Zaloguj się", pending: "Loguję…" },
  signup: { submit: "Załóż konto", pending: "Zakładam konto…" },
};

// Storage can be blocked by browser settings; the form must work without it.
function remember(key: string, email: string) {
  try {
    window.sessionStorage.setItem(key, email);
  } catch {
    // The e-mail has to be typed again.
  }
}

function takeRemembered(key: string) {
  try {
    const email = window.sessionStorage.getItem(key);
    window.sessionStorage.removeItem(key);
    return email;
  } catch {
    return null;
  }
}

function fieldOf(code: AuthErrorCode | null) {
  if (code === null) return null;
  if (code === "account-exists" || code.startsWith("email-")) return "email";
  return code.startsWith("password-") ? "password" : "form";
}

function Message({ id, isInfo = false, children }: { id: string; isInfo?: boolean; children: ReactNode }) {
  const Icon = isInfo ? Info : CircleAlert;
  return (
    <p id={id} role="alert" className={`mt-2 flex items-start gap-2 text-sm ${isInfo ? "" : "text-destructive"}`}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

interface Props {
  mode: AuthMode;
  errorCode: AuthErrorCode | null;
  /** Only for the preview page: a fixed state that does not take over focus. */
  preview?: "idle" | "pending";
}

export default function AuthForm({ mode, errorCode, preview }: Props) {
  const id = useId();
  const emailField = useRef<HTMLInputElement>(null);
  const passwordField = useRef<HTMLInputElement>(null);
  const [error, setError] = useState(errorCode);
  const [pending, setPending] = useState(preview === "pending");
  const [passwordVisible, setPasswordVisible] = useState(false);

  const errorField = fieldOf(error);
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const labels = LABELS[mode];
  const showsHint = mode === "signup" && errorField !== "password";

  useEffect(() => {
    if (preview) return;
    const submitted = takeRemembered(SUBMITTED_EMAIL);
    const carried = takeRemembered(CARRIED_EMAIL);
    const email = errorCode ? submitted : carried;
    // On a slow phone the user may already be correcting the form; leave the text and the cursor alone.
    const field = emailField.current;
    if (field && email && !field.value && field !== document.activeElement) field.value = email;
    if (!errorCode && !email) return;

    if (!field?.form?.contains(document.activeElement)) {
      const needsEmail = !field?.value || fieldOf(errorCode) === "email";
      (needsEmail ? emailField : passwordField).current?.focus();
    }
    // Otherwise "back" would show the old error again.
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [errorCode, preview]);

  function submit(event: SyntheticEvent) {
    const email = emailField.current?.value ?? "";
    const problem = findCredentialsError(mode, email, passwordField.current?.value ?? "");
    setError(problem);
    if (problem) {
      event.preventDefault();
      (fieldOf(problem) === "email" ? emailField : passwordField).current?.focus();
      return;
    }
    remember(SUBMITTED_EMAIL, email.trim());
    // Browsers save the content of visible text fields for later suggestions.
    setPasswordVisible(false);
    setPending(true);
  }

  function clearError() {
    setError(null);
  }

  const message = error && (
    <Message id={errorId} isInfo={error === "signed-up-not-in"}>
      {AUTH_ERROR_MESSAGES[error]}
      {error === "account-exists" && (
        <>
          {" "}
          <a
            href="/auth/signin"
            className="text-primary focus-visible:ring-ring rounded-lg underline underline-offset-4 outline-none focus-visible:ring-2"
            onClick={() => {
              remember(CARRIED_EMAIL, emailField.current?.value.trim() ?? "");
            }}
          >
            Zaloguj się
          </a>
        </>
      )}
    </Message>
  );

  return (
    <form method="POST" action={`/api/auth/${mode}`} noValidate className="space-y-4" onSubmit={submit}>
      <div>
        <label htmlFor={`${id}-email`} className="mb-1 block text-sm font-medium">
          E-mail
        </label>
        <Input
          ref={emailField}
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="email"
          placeholder="np. jan@example.com"
          aria-invalid={errorField === "email" ? "true" : undefined}
          aria-describedby={errorField === "email" || errorField === "form" ? errorId : undefined}
          onChange={clearError}
        />
        {errorField === "email" && message}
      </div>

      <div>
        <label htmlFor={`${id}-password`} className="mb-1 block text-sm font-medium">
          Hasło
        </label>
        <div className="relative">
          <Input
            ref={passwordField}
            id={`${id}-password`}
            name="password"
            type={passwordVisible ? "text" : "password"}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            autoCapitalize="none"
            spellCheck={false}
            className="pr-12"
            aria-invalid={errorField === "password" ? "true" : undefined}
            aria-describedby={
              errorField === "password" || errorField === "form" ? errorId : showsHint ? hintId : undefined
            }
            onChange={clearError}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground absolute top-0 right-0"
            aria-label={passwordVisible ? "Ukryj hasło" : "Pokaż hasło"}
            onClick={() => {
              setPasswordVisible(!passwordVisible);
            }}
          >
            {passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
        {showsHint && (
          <p id={hintId} className="text-muted-foreground mt-2 text-sm">
            Co najmniej {PASSWORD_MIN_LENGTH} znaków
          </p>
        )}
        {errorField === "password" && message}
      </div>

      {errorField === "form" && message}

      {/* Both labels share one grid cell, so the button keeps its width. */}
      <Button type="submit" className="grid w-full" disabled={pending}>
        <span className={`col-start-1 row-start-1 ${pending ? "invisible" : ""}`}>{labels.submit}</span>
        <span className={`col-start-1 row-start-1 ${pending ? "" : "invisible"}`}>{labels.pending}</span>
      </Button>
      {/* Screen readers do not announce the label of a button that gets disabled. */}
      <p role="status" className="sr-only">
        {pending && labels.pending}
      </p>
    </form>
  );
}
