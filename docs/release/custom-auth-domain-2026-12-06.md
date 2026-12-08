# SweetMate custom authentication domain

December 6, 2026. Supabase project `eqnogaftebuqfwwelbdx`.

## Completed configuration

- Owner explicitly approved the custom-domain add-on: $10/month plus tax,
  prorated hourly, in addition to the existing Pro subscription.
- Cloudflare CNAME `auth` points to `eqnogaftebuqfwwelbdx.supabase.co`, DNS only,
  TTL Auto. ACME TXT `_acme-challenge.auth` was added and verified.
- Supabase reports `auth.sweetmate.info` active and serving traffic.
- Google client **SweetMate Calendar Server** retains its existing redirects and
  also allows `https://auth.sweetmate.info/auth/v1/callback`.
- Apple Services ID `com.homieapplication.homie.web` retains its original domain
  and callback and adds `auth.sweetmate.info` and the custom callback. Apple saved
  the configuration with four website URL entries.
- Existing secrets, Supabase client URL, native builds and other DNS records were
  preserved. No native release was started.

## Live checks

HTTPS requests with certificate validation to `/auth/v1/authorize?provider=google`
and `?provider=apple` returned HTTP 302 on **both** the original Supabase hostname
and `auth.sweetmate.info`. All four responses advertise the custom callback.
Google selects the expected client below; Apple selects the existing web Services
ID. These checks cover TLS and provider redirect configuration, not completion of
an interactive sign-in on the owner's iPhone. Test Google connect/reconnect and
Apple sign-in on the current TestFlight app next.

## Google branding and evidence walkthrough

1. Open Google Cloud project `homie-502522` → Google Auth Platform → Branding.
   App name is SweetMate; homepage is `https://sweetmate.info`; privacy policy is
   `https://sweetmate.info/privacy`; `sweetmate.info` is an authorized domain.
2. Branding currently says it is not shown to users. **View issues** identifies a
   logo-identity finding. Request additional review using the truthful appeal in
   [the review package](google-review-package-2026-12-05.md), or provide a revised
   original logo if desired. No appeal was submitted during domain setup.
3. After branding approval, follow any publish control Google presents. Domain
   activation alone does not constitute Google's approval of the app name/logo.
4. Open Clients → **SweetMate Calendar Server**. Capture the app/client name and
   full public client ID, keeping client secrets outside the recording frame:
   `653392398023-33rp4a9o7dhnrk9gabibl4jg9lit1j59.apps.googleusercontent.com`.
5. Record the real app Google connection flow in English, including the actual
   Google authorization URL with that client ID visible in the browser address
   bar. A console screenshot is supporting evidence, not a substitute for the
   authorization URL. Use a desktop recording segment if the phone hides the URL.
6. Show calendar/list selection, imported calendar events and Google Tasks, and
   local-only completion. December 7: Google exports were removed at the owner's request. Use dummy data. Keep
   credentials, MFA codes, tokens and unrelated personal information out of view.
7. Upload the reviewed recording as an accessible unlisted YouTube video. Finish
   the scope justification and actual video URL in Verification Center, following
   [the owner handoff](owner-launch-handoff-2026-12-05.md). Do not submit placeholder
   evidence. Resolve the other registered client's supported-flow coverage before
   claiming all clients are demonstrated.

References: [Supabase custom domains](https://supabase.com/docs/guides/platform/custom-domains),
[Google brand verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification),
[Google sensitive-scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification).

December 8 update: optional calendar Busy sharing has been retired. Do not look
for its toggle or include it in the verification video. Private imports remain.
