// Separate from services/auth.ts, so the browser does not download the validation library with these rules.

export const PASSWORD_MIN_LENGTH = 6;
/** Supabase limit. A Polish letter takes two bytes. */
export const PASSWORD_MAX_BYTES = 72;

export const AUTH_ERROR_MESSAGES = {
  "email-empty": "Podaj adres e-mail.",
  "email-invalid": "Podaj poprawny adres e-mail, np. jan@example.com.",
  "password-empty": "Podaj hasło.",
  "password-too-short": `Hasło musi mieć co najmniej ${PASSWORD_MIN_LENGTH} znaków.`,
  "password-too-long": "Hasło jest za długie. Wybierz krótsze.",
  "password-weak": "Hasło jest za słabe. Wybierz dłuższe.",
  "account-exists": "Konto z tym adresem już istnieje.",
  "invalid-credentials": "Nieprawidłowy e-mail lub hasło.",
  "too-many-attempts": "Zbyt wiele prób. Odczekaj kilka minut i spróbuj ponownie.",
  "signed-up-not-in": "Konto zostało założone. Zaloguj się, aby kontynuować.",
  "email-not-confirmed": "To konto czeka na potwierdzenie adresu e-mail.",
  "not-configured": "Logowanie jest teraz niedostępne.",
  failed: "Coś poszło nie tak. Spróbuj ponownie.",
};

export type AuthErrorCode = keyof typeof AUTH_ERROR_MESSAGES;

/** Returns null for codes the app never produces, so text from the URL is never shown. */
export function toKnownAuthError(code: string | null): AuthErrorCode | null {
  return code !== null && Object.hasOwn(AUTH_ERROR_MESSAGES, code) ? (code as AuthErrorCode) : null;
}

export function isPasswordTooLong(password: string) {
  return new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES;
}

export type AuthMode = "signin" | "signup";

/** Quick check before sending; the server repeats it with stricter rules. */
export function findCredentialsError(mode: AuthMode, email: string, password: string): AuthErrorCode | null {
  if (!email.trim()) return "email-empty";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return "email-invalid";
  if (!password) return "password-empty";
  // Only for new passwords: these rules must never lock out an existing account.
  if (mode === "signup" && password.length < PASSWORD_MIN_LENGTH) return "password-too-short";
  if (mode === "signup" && isPasswordTooLong(password)) return "password-too-long";
  return null;
}
