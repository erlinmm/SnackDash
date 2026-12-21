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
sessions in sibling tabs. Handle server deletion separately. Live PlayFab storage,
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

## Cloud save contract and local simulator

The tour now has a provider-independent save client. Real account authentication,
cloud authorization UI and the PlayFab storage adapter remain separate work.
The public URL and standalone HTML ship with no provider attached. No mock
credentials, endpoints, server code or account prompts are bundled.

Run the synthetic two-device suite with:

    node --test tests/test_cloud.cjs

Run the in-memory simulator by itself with:

    node tools/mock_cloud.cjs

It listens on a random loopback port and prints one synthetic ticket and URL.
Send POST JSON to that URL using Authorization Bearer followed by the token.
For example, use the Node client in the test suite. No real credentials or
customer data belong in this process. Stopping it discards all mock data.
Separate tickets for the same account share one cloud record. The mock checks
account scope, generation, version and data shape. It does not authenticate
real users or implement verified scoring.

### Account integration

After an adult explicitly selects a profile, pass the following to
window.SnackCloudSave.connect. Call without awaiting it in the game boot path.

- profile holds the exact current SnackProfile object and confirmed is true.
- account is a stable opaque provider-scoped identifier distinct from research
  and display identifiers. generation is a positive server-issued integer.
- policy() returns the current adult capability policy with cloudSave enabled
  independently for region, platform, audiencePolicy and consent.
- request(body, signal) returns a promise for a normalized response. Bind
  credentials to that session in memory and honor AbortSignal. The provider
  must independently authorize the caller and validate the deletion generation.

A false connect result can mean offline. Check status() for pending, denied,
invalid, deleted or local. A pending session retries automatically. Call
flush() to explicitly refresh from the server. The game calls it at five
unacknowledged races, important rewards, backgrounding and network recovery.
Progress is saved locally first. Unique race IDs and the local tour records
survive reload. Reconnect with the same authorized identity after reload.
No automatic account restoration occurs from a matching avatar.

Each read, write or delete sends op, account and generation. A successful
response returns status ok, account, generation, integer version and data.
Writes also send expected version, ids (up to 50) and a nullable progress
patch. Apply the patch and deduplicate IDs atomically under the version check.
Return conflict on version mismatch. The client reads again and merges.
Reject stale generations with deleted and unauthorized callers with denied.
A confirmed deletion returns deleted with the requested account and generation.
Keep a tombstone so old clients cannot recreate a deleted record.

The medals-v1 schema reconciles best scores, regular and podium stamps,
souvenirs, cities, invitations, editions and boss wins. Scores alone never
create new stamps. Practice, daily puzzles, endless mode, device preferences,
avatar appearance, local counters and research events are excluded.
Cloud scores are personal records only.

- disconnect() stops this session while preserving the binding and queue.
- unlink() stops sync, drops queued race IDs and preserves local progress.
  The slot retains origin metadata to prevent sending another player's progress
  to a different account. Choose a fresh slot or explicitly erase it to reuse.
- The existing delete-profile button erases local data only.
- removeCloud(true) requests deletion of the remote save only after confirmation.
  Failure returns false. Check delete-unconfirmed and verify before retrying.
  Account deletion and research-data deletion must be handled separately.

## Local World Tour replay

The production five-city tour records accepted actions in memory. It keeps
only the current race. Returning to the menu, restarting or reloading drops
the recording. No account, upload, extra storage or player prompt is involved.
The guide, debug, practice, arcade modes and experimental rule sets are outside
this protocol. A scored race after the guide records its special opening.

Complete a race and run these in the browser console while still on its results
screen. The first call returns a detached JSON-compatible object. The second
runs a separate simulation synchronously without changing the displayed game.

    const tape = SnackDashDebug.exportReplay()
    const report = SnackDashDebug.simulateReplay(tape, 30)

An unfinished or unsupported race returns null on export. A replay returns
matches and the recomputed result. A changed score produces a mismatch.
Incompatible versions, unknown actions, out-of-order ticks, unavailable
targets and actions after the finish throw an error. No replay grants awards,
records learning, changes local counters, syncs progress or emits research
events. Use the console between races because the simulation runs on the
browser's main thread.

### Version 1

- The header includes the simulation version, medal rules version, level,
  unsigned 32-bit seed, opening variant and input buffer setting. Increment
  the simulation version when physics, draws, scoring or action semantics change.
- The game runs 60 fixed steps per second. A slow display processes multiple
  steps. Countdown takes 90 steps and normal racing takes 3,600. Mega Hit
  freezes race time for 120 steps. Pause and background time consume no steps.
  A final throw already in flight can settle after the buzzer.
- Each action is an ordered triple of completed tick, operation and argument.
  Swap uses the zero-based tray slot. Target uses a runner ID for throws,
  buffered choices or Mega toggles. Mega and cancel use zero. Cancel records
  the effect of pausing with a queued throw. Automatic releases and removals
  are simulated. No coordinates, timestamps, practice records or identifiers
  for profiles or accounts are required.
- Screen layout resolves the original tap only. Fixed track geometry drives
  bib exits. Official draws ignore previous practice history. Live learning
  records remain local. The summary compares scores, hits, misses, streaks,
  reward eligibility, timing, final supplies and runner numbers.
- More than 4,096 actions disables export for that race without interrupting
  play. Replay is bounded to 7,200 ticks and accepts integer frame rates
  from 1 to 240. This is a consistency check on local data. A public leaderboard
  still needs a server-issued challenge, trusted rules and independent
  verification. Never accept a client-provided matches flag as proof.

After building production HTML, run `python tests/race_replay.py` with
Chromium and WebKit installed. It checks the same recordings on two screen
sizes at 12, 30, 60 and 120 fps with synthetic cloud and research sessions.
For a longer sweep, `python scripts/race_sample.py dist/Snack_Dash.html 2`
samples two seeds per level and verifies every official recording at 30 fps.
