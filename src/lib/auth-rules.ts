// Separate from services/auth.ts, so the browser does not download the validation library with these rules.

export const PASSWORD_MIN_LENGTH = 6;
/** Supabase limit. A Polish letter takes two bytes. */
export const PASSWORD_MAX_BYTES = 72;

const AUTH_ERROR_MESSAGES = {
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
  "not-configured": "Logowanie jest teraz niedostępne.",
  failed: "Coś poszło nie tak. Spróbuj ponownie.",
};

export type AuthErrorCode = keyof typeof AUTH_ERROR_MESSAGES;

/** Returns null for codes the app never produces, so text from the URL is never shown. */
export function getAuthErrorMessage(code: string | null) {
  return code !== null && Object.hasOwn(AUTH_ERROR_MESSAGES, code) ? AUTH_ERROR_MESSAGES[code as AuthErrorCode] : null;
}
