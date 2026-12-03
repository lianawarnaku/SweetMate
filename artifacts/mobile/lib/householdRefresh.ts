/** A known household may stay visible during temporary read failures. Access
 * denial and a successful empty membership result must still close that scope.
 */
export function isTransientHouseholdReadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as { status?: number; statusCode?: number; code?: string; message?: string };
  const status = value.status ?? value.statusCode;
  const code = String(value.code ?? "").toUpperCase();
  if (status === 401 || status === 403 || ["42501", "PGRST301", "PGRST302", "PGRST303"].includes(code)) return false;
  if (/permission denied|not authori[sz]ed|unauthori[sz]ed|row.level security|invalid (?:jwt|token)|jwt (?:expired|invalid)/i.test(value.message ?? "")) return false;
  if (status === 0 || status === 408 || status === 429 || (status !== undefined && status >= 500)) return true;
  if (/^08/.test(code) || ["53300", "57P01", "57P02", "57P03", "ECONNRESET", "ECONNREFUSED", "ETIMEDOUT", "ENOTFOUND", "NETWORK_ERROR"].includes(code)) return true;
  return /network request failed|failed to fetch|fetch failed|networkerror|network error|timed? ?out|offline|internet connection/i.test(value.message ?? "");
}
