import assert from "node:assert/strict";
import { oauthBrowserUrl } from "./oauthBrowserUrl.ts";

const old = "https://eqnogaftebuqfwwelbdx.supabase.co/auth/v1/authorize";
const custom = "https://auth.sweetmate.info/auth/v1/authorize";
const query = "?provider=google&redirect_to=sweetmate%3A%2F%2Fauth%2Fcallback&scopes=openid%20email&code_challenge=a%2Bb%2Fc%3D&code_challenge_method=s256&prompt=consent&access_type=offline";
assert.equal(oauthBrowserUrl(old + query), custom + query, "PKCE, callback and scope parameters must survive byte-for-byte");
assert.equal(oauthBrowserUrl(old + "?provider=apple"), custom + "?provider=apple");
for (const url of [custom + query, "http://localhost:54321/auth/v1/authorize" + query,
  "https://staging.supabase.co/auth/v1/authorize" + query,
  "https://eqnogaftebuqfwwelbdx.supabase.co.evil.test/auth/v1/authorize",
  "https://eqnogaftebuqfwwelbdx.supabase.co/auth/v1/authorize-extra",
  "https://accounts.google.com/o/oauth2/v2/auth",
  "https://eqnogaftebuqfwwelbdx.supabase.co/auth/v1/token"]) {
  assert.equal(oauthBrowserUrl(url), url, "Do not reroute unrelated hosts or endpoints");
}
