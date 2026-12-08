/** Keep the system browser's initial auth host aligned with Supabase's callback.
 * Do not change the singleton URL/storage key: existing device sessions must survive.
 * Only this production project's authorize endpoint is mapped; other projects,
 * development hosts and third-party URLs are left alone. Preserve the query verbatim.
 */
export function oauthBrowserUrl(url: string): string {
  const original = "https://eqnogaftebuqfwwelbdx.supabase.co/auth/v1/authorize";
  if (url !== original && !url.startsWith(`${original}?`)) return url;
  return "https://auth.sweetmate.info/auth/v1/authorize" + url.slice(original.length);
}
