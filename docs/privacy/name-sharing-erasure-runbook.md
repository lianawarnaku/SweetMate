# Optional analytics erasure operations

Prepared November 28, 2026. Operator procedure, not automatic global erasure.
Preserve real history unless the exact request has been verified and authorized.
Do not commit request identities, private correspondence, tokens or raw content.

## Receive and identify

1. Receive the request through the published support contact. Verify control of
   the relevant app account with the established private support process. Do not
   request passwords, recovery links or broad access to a device.
2. Record a private case ID, scope, date, operator and verified identifiers. Account
   deletion queues the deleting device's analytics ID in the service-only
   `vendor_erasure_requests` table. That row is a work request, not completion.
   Ordinary clients cannot read it. Access it only through the existing approved
   administrator workflow, never by adding a public client grant.
3. Account IDs/emails are not sent as analytics identity. Other devices have
   independent random IDs and no central mapping. Do not guess a match by chore
   text, household membership or a person's name. Establish each additional
   identifier privately with the requester and a supported device/support
   workflow; the app currently has no general self-service multi-device ID export.
   If unavailable, record the coverage gap and escalate rather than claiming all
   devices were erased. Do not scan unrelated profiles to infer identity.

## Execute only the verified scope

4. Use PostHog's supported person **and associated events** deletion workflow for
   only the verified target(s). Check linked distinct IDs/aliases in the supported
   UI/API, without broadening to unrelated people. Capture the acceptance receipt
   and exact flags privately. Do not send another delete because the first is
   still pending. Provider docs: https://posthog.com/docs/privacy/data-storage#data-deletion
   and https://posthog.com/docs/api/persons.
5. Record separate states: received → identity verified → submitted/accepted →
   provider pending → live-data verification. A person 404 proves only that lookup
   failed. Use the supported deletion-status tool when available and narrow
   aggregate event counts for the verified IDs and relevant date windows. Check
   the full requested time range in bounded windows, not just the last day. An
   unknown alias or failed query is an unresolved gap, not zero remaining data.
6. When events remain queryable, retain pending status and the count/date range.
   Escalate through the vendor's supported privacy/support channel as needed;
   do not promise a time not supported by the vendor. Do not contact anyone from
   this runbook without the owner's explicit messaging instruction.

## Close honestly

7. `completed_at` has no field distinguishing submission from physical purge.
   Do not set it merely because a request was queued or a person returned 404.
   Retain provider confirmation and live-data verification in private case
   evidence before marking operational completion. Record backup/log retention
   limitations separately; no query proves all physical copies were destroyed.
8. Tell the requester exactly which identifiers/devices were covered and which
   remain unresolved. Suggested status text: "We submitted deletion for the
   verified analytics identifier(s). The provider is still processing associated
   events. Profile removal does not confirm removal from events or backups."
   Use a completed message only with evidence, stating remaining backup limits.
9. Turning analytics/name sharing off stops new capture; it does not erase prior
   telemetry. Account deletion, shared household history and optional vendor
   erasure are distinct operations. Do not delete households to satisfy telemetry
   erasure. Previously queued SDK delivery must be evaluated on the candidate.

Current synthetic rehearsal: original request accepted, prior person lookup 404,
**two events still queryable on November 28**. No new deletion is warranted solely
by that pending result. Recheck read-only after provider processing; do not create
a reminder or send a vendor message unless requested.
