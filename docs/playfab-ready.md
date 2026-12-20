# Running the market trial

Main3 publishes the production build through the existing Pages job. No login,
credentials, SDK, consent prompt or network service is required to start a race.
The single-file build includes all art. A first visit to Pages requires access
to the site. Offline reload depends on the worker finishing its asset cache.
Local profiles and race counts stay on that browser. Clearing its data loses them.
Collect qualitative feedback directly during this phase. There is no retrospective
export of guest activity and no central retention dashboard.

## Connecting a future adult study

Keep the public build playable while account setup proceeds independently.
Only a trusted integration may call SnackResearch.connect once per authorized
session after explicit profile selection. Never grant access from URL parameters.
Use a fresh policy callback checking region, platform, audiencePolicy and consent
for telemetry, with adult audience. No grant for unknown or child profiles.
Pass the current SnackProfile object, a stable opaque binding unique to the title,
account and consent epoch, environment (test or live), approved channel code,
release version, coarse region code and approved queueDays (1–31).
Never put names, raw campaign URLs, account credentials or email in these fields.

Supply write via SnackRetention.playFabWriter(send). The injected send function
takes a WriteTelemetryEvents request and AbortSignal, authenticates only the
bound entity, and returns the full REST response envelope. Keep tokens out of
storage. Do not embed title secrets. Verify login, entity attribution, expiry,
consent withdrawal and deletion in a separate test title before enabling live.
Call disconnect on sign-out or session loss and revoke on withdrawal before
switching profiles. Revoke clears pending local events and invalidates active
sessions in sibling tabs. Handle server deletion separately. Cloud save,
account registration and consent UI are independent outstanding work.

Queue entries are per profile and deletion generation. Expired entries are
discarded on the next authorized queue access. At 256 events, lower-priority
entries are dropped first. Clearing site storage, quotas or a closed browser
can lose events. Delayed acknowledgements and concurrent tabs can duplicate
delivery. Deduplicate with the original payload ID. No retry changes event time.
Never treat client events as verified scores.

## Measuring return

Arrange a scheduled authorized export before starting the live study. Keep
access restricted, define raw and aggregate retention periods and apply deletion
requests to all exports. Validate counts against the test title. The report
expects normalized JSONL rows with player (stable pseudonymous entity key from
the authenticated export) and payload (the event Payload object). It does not
download data. Include complete history or preserve first-open attribution
when archiving. Exclude anomalous clocks and incomplete ingestion days upstream.

Run python scripts/retention_report.py history.jsonl --through YYYY-MM-DD
with the last fully ingested UTC date. Recompute after late arrivals.
The first authorized open determines cohort date, release, channel and region.
A return requires an actual throw in an official tour race on exactly day 1,
7 or 30. Each player counts once per day. A page refresh or race start alone
does not qualify. Null means the day is incomplete. Start, followup (another
throw at a previously served runner) and finish events share a race ID for
funnel analysis. Report small cohorts with counts. These rates describe
consenting participants only.
