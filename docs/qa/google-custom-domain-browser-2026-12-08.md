# Google custom-domain authentication window investigation

## Report and comparison

The owner reports privacy opens in standalone Safari but both privacy and
`auth.sweetmate.info` are blocked inside Calendar setup, on the same network.
The exact iOS version and device diagnostics remain unavailable. Do not conclude
that Screen Time is configured or that an iOS update caused it.

Compared pre-domain release 65 source (`0fae8a0`) and release 68 (`01ccb06`):
`openAuthSessionAsync(data.url, redirectTo)` and `sweetmate://auth/callback`
are unchanged. The write scope removal and connection-status reuse do not
configure browser site restrictions. Build 68 Info.plist contains no
WKAppBoundDomains/website allowlist. Expo uses ASWebAuthenticationSession,
with custom-scheme interception and a non-ephemeral session by default.

The server change activated the custom callback globally, while the app
still starts at the old project's `/auth/v1/authorize`. Supabase documents that
both endpoints are supported, so this mixed-host path alone does **not** prove
the cause of the blocked-page UI.

## Prepared mitigation

`oauthBrowserUrl` maps only the exact production project's HTTPS authorize
endpoint to the activated custom host before opening the system sign-in window.
It preserves the original query byte-for-byte, including redirect, PKCE challenge,
scopes, consent and offline parameters. Used by Calendar connect, Google/Apple
sign-in, and Apple reconfirmation for account deletion. Unrelated endpoints,
projects and development URLs remain unchanged. The singleton Supabase base URL
and session storage key remain unchanged to preserve installed sessions.

Do not describe this as a reproduced or phone-verified fix. It removes the
identified cross-domain start/return inconsistency and ensures the initial
system auth prompt names the custom domain. It might not resolve the restriction.

## Validation

- Workspace typecheck passed; full mobile suite 155/155 passed.
- URL tests cover exact query preservation and unrelated-host/path isolation.
- Calendar and social callback tests exercise custom-domain browser starts.
- Live verified-TLS calls to both authorize hosts return 302 to accounts.google.com,
  same Calendar Server client ID, custom callback and same read-only scopes.
- No OAuth credentials or live callback codes logged. No native build, backend
  auth configuration change, grant revocation or domain rollback performed.

## Required phone acceptance

An explicitly requested updated TestFlight build is required before testing
this change on the owner's phone. Verify privacy opens from consent, the return
to auth.sweetmate.info is not blocked, the session returns to SweetMate, and
selected Calendar/Tasks imports load. Also test ordinary Google/Apple sign-in
and cancellation. Do not perform actual account deletion just to test its
shared authentication URL helper. If the restriction persists, collect device
logs at reproduction and compare the exact failing URL in the system auth
window versus Safari before making further changes.

Reference: https://supabase.com/docs/guides/platform/custom-domains

## Owner phone result

After installing TestFlight 69, the owner reported “it works now.” This is
positive phone acceptance of the custom-domain start change for the reported
authentication block. It does not establish the internal iOS blocking mechanism.
The subsequent disconnect-display delay is tracked separately.
