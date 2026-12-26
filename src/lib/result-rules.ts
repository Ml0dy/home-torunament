// Shared by the browser and the server. scripts/result-rules.test.mjs runs this file directly in Node.

export const SCORE_MAX = 999;

export type ResultRuleError = "score-invalid" | "score-draw";

export const RESULT_RULE_MESSAGES: Record<ResultRuleError, string> = {
  "score-invalid": `Podaj dwie liczby całkowite od 0 do ${SCORE_MAX}.`,
  "score-draw": "Wynik nie może być równy. Ktoś musi wygrać.",
};

function isScore(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= SCORE_MAX;
}

/** Returns null for a correct result. */
export function checkResult(first: unknown, second: unknown): ResultRuleError | null {
  if (!isScore(first) || !isScore(second)) return "score-invalid";
  return first === second ? "score-draw" : null;
}

/** Reads a number typed into a field. Null when it is empty or not a whole number; the range is not checked here. */
export function parseScore(text: string): number | null {
  const digits = text.trim();
  return /^\d+$/.test(digits) ? Number(digits) : null;
}
