import type { AuthError } from "@supabase/supabase-js";
import { z } from "astro/zod";
import { isPasswordTooLong, PASSWORD_MIN_LENGTH, type AuthErrorCode } from "@/lib/auth-rules";

// Each message is an error code; the form shows only the first problem.
const emailSchema = z
  .string("email-empty")
  .trim()
  .min(1, { error: "email-empty", abort: true })
  .pipe(z.email("email-invalid"));

const signInSchema = z.object({
  email: emailSchema,
  // No length rules: they are for new passwords and must never lock out an existing account.
  password: z.string("password-empty").min(1, "password-empty"),
});

const signUpSchema = z.object({
  email: emailSchema,
  password: z
    .string("password-empty")
    .min(1, { error: "password-empty", abort: true })
    .min(PASSWORD_MIN_LENGTH, "password-too-short")
    .refine((value) => !isPasswordTooLong(value), "password-too-long"),
});

type Credentials = z.infer<typeof signInSchema>;

function parse(schema: typeof signInSchema | typeof signUpSchema, form: FormData) {
  const result = schema.safeParse({ email: form.get("email"), password: form.get("password") });
  return result.success ? result.data : { error: result.error.issues[0].message as AuthErrorCode };
}

export function parseSignIn(form: FormData): Credentials | { error: AuthErrorCode } {
  return parse(signInSchema, form);
}

export function parseSignUp(form: FormData): Credentials | { error: AuthErrorCode } {
  return parse(signUpSchema, form);
}

export function toAuthErrorCode(action: string, error: AuthError): AuthErrorCode {
  switch (error.code) {
    case "user_already_exists":
    case "email_exists":
      return "account-exists";
    case "invalid_credentials":
      return "invalid-credentials";
    // The password was checked before the call, so what Supabase rejects here is the address.
    case "validation_failed":
    case "email_address_invalid":
      return "email-invalid";
    // Only when "Confirm email" is turned on in Supabase.
    case "email_not_confirmed":
      return "email-not-confirmed";
    case "weak_password":
      return "password-weak";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "too-many-attempts";
    default:
      // The message is left out, because it can contain the e-mail address.
      // eslint-disable-next-line no-console -- the platform logs are the only place where these errors are visible
      console.error(`Auth: ${action} failed`, error.name, error.status, error.code);
      return "failed";
  }
}
