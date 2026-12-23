# Running the market trial

Main3 publishes the production build through the existing Pages job. No login,
credentials, SDK, consent prompt or network service is required to start a race.
The single-file build includes all art. A first visit to Pages requires access
to the site. Offline reload depends on the worker finishing its asset cache.
Local profiles and race counts stay on that browser. Clearing its data loses them.
Collect qualitative feedback directly during this phase. There is no retrospective
export of guest activity and no central retention dashboard.

Before enabling live services, review the [M5.5 data boundaries and acceptance checks](playfab-security-review.md).
The offline build uses a script hash allowlist. Package the PWA through
`scripts/build_pwa.py` after any script change to recalculate the hashes.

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

Queue entries are per profile, deletion generation and consent revision.
They expire at the earlier of their original deadline and the current policy
limit. Unversioned test entries are discarded on the next authorized access. Expired entries are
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
  A matching tombstone also retires the local binding and clears pending IDs
  on other devices when they sync. A cleanup-failed state requires attention
  to local storage even after the remote deletion was confirmed.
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

## Server verification and the local competition simulator

Normal Play never waits for an account or a challenge. The shipped game
has no score endpoint, credentials or automatic consent. Cloud saves and
retention remain independent. A personal best from a save cannot enter the
verified results store.

### Run locally

Use Node 20 or newer from the repository root.

    node tools/mock_scores.cjs

The process prints a loopback URL and an ephemeral demo ticket. Stop it to
erase the synthetic accounts and results. Keep the ticket in the test adapter.
The mock has no browser CORS grant or public listener. To run the HTTP tests
and the game-to-server flow with synthetic accounts and clocks, use

    node --test tests/test_scores.cjs tests/test_weekly.cjs
    python scripts/build.py
    python tests/score_server.py

The last test needs Playwright with Chromium and WebKit. It uses the real
offline HTML plus a test-only bridge. The server receives complete recordings
through HTTP. A deliberately lost response exercises resubmission after the
server has already committed a score.

### Future provider integration

A trusted account integration can call window.SnackCompetition.connect with
the current profile object, confirmed set to true, a fresh policy callback
and request(body, signal). The existing publicBoard capability must be
granted independently for adult audience, region, platform, audience policy
and consent. The provider must check eligibility and account ownership
itself. Send credentials only through the authenticated transport. Disconnect
immediately on withdrawal, sign-out or loss of authorization. Profile switch,
local erase and entering debug disconnect the game client. On withdrawal,
call SnackCompetition.revoke() to invalidate other tabs for this profile.
Check its return value and revoke the server grant independently.

1. Before the player presses Play, call prepare(level) for an explicitly
   selected competitive race. The adapter sends a start operation with level.
   The server chooses the challenge ID, seed, level, version, rule settings
   and expiry. A new start supersedes an unfinished challenge for that account.
2. Only a matching official tour start consumes the ready challenge. Missing,
   delayed, mismatched or expired preparation leaves normal local play intact.
   Practice, guide openings, debug and other modes cannot submit.
3. After local settlement the client sends a submit operation with id and
   tape. The server binds the ID to the authenticated account. It reconstructs
   the race from its own settings and the ordered actions using the same
   fixed-step engine and track geometry in Node. No canvas or artwork is loaded.
   It checks elapsed server time including countdown, Mega Hit and final flight,
   and compares the entire computed result. Only verified outcomes update
   the simulator's separate best score and count.
4. Check status() and receipt() for the decision. On a lost response the
   session keeps one submission in memory. Call retry() to send it again.
   There is no durable competition queue. Reloading, disconnecting or losing
   authorization discards it. Ordinary offline races remain personal only.
   An identical retry returns the existing receipt. A different payload for a
   decided ID returns conflict. Quarantined submissions stay out of results.
   The simulator keeps a digest and decision without the raw actions.

### Simulator limits

The demo currently allows one unfinished race per account, 12 starts per
minute, three minutes from issuance to submission (including pauses), and
ten minutes to retrieve the original decision. The request limit is 128 KiB.
Expired records are pruned lazily. Each client request times out after eight
seconds. These are test settings. Long pauses can make a race local only.

This single-process simulator uses synthetic tickets and in-memory state.
It has no PlayFab authentication or live leaderboard. A deployed
service needs authenticated server-side eligibility, durable atomic receipt
and score writes, account deletion, version rollout, capacity testing and
abuse monitoring. A valid replay establishes that a sequence was possible
under the rules. It cannot establish that a human supplied the inputs.

## Opt-in weekly leaderboard

The score simulator hosts the board on the same loopback HTTP endpoint.
There is no public write-score operation. Start it with the command above
or use the test bridge in `tests/score_server.py`. For example, from Node
in the project root, run the following against synthetic data.

```js
const {mockScores}=require('./tools/mock_scores.cjs');
const service=mockScores();
await service.listen();
const request=service.client(service.issue('sample',{weekly:true}));
await request({op:'board',level:0,offset:0});
service.close();
```

The normal HTML shows no trophy. An approved adult account adapter must
opt in with `weekly: true` on both the server ticket and the competition
grant, in addition to the publicBoard checks above. Do not embed a test
adapter in a release. No request is made by connecting. Tap the trophy
beside sound to see the top ten and your own place. Choose the active
race or the global board and this week or last week. Tap Compete on the
current week to request a ranked race. A normal Play tap, private verified
race, offline recording or imported best never adds a weekly entry.

### HTTP operations

- `{op:'weeklyStart',level}` binds eligibility to a single ranked challenge.
  The existing submit operation sends its recording. The verifier publishes
  only the recomputed result on the first successful decision. Deduplicated
  retries never republish, even across a week boundary.
- `{op:'board',level,offset}` reads global (0) or a race (1–50) for the
  current (0) or previous (1) week. The interval runs from Monday 00:00 UTC
  inclusive to the next Monday exclusive, by server verification time.
  The top ten rows and a separate personal row use competition ranks
  (1, 1, 3). Earlier achievement then alias determine order within a tie.
  Each account keeps its best single score across races and per race.
  A random alias is shared across scopes for that week. The response has
  no account, profile, session, challenge or analytics identifiers.
- `{op:'appeal',id}` asks for review of your own ranked decision during
  its ten-minute receipt window. The menu uses the latest verified or
  quarantined weekly decision in this session. Repeating an appeal returns
  the same case and its state. No free text or raw replay is stored.

### Operator controls in the simulator

Call `service.board.pause(true)` to stop new ranked starts, reads and
publication. Local play, verification and review continue. Resume with
`service.board.pause(false)`. Scores decided during a pause stay off the
board. Read the review queue with `service.board.cases()` and mark a case
reviewed with `service.board.resolve(ref)`. Review never grants points.
Only the process has these controls. On account erasure call
`service.revoke(account)` to remove tickets, scores and cases. Disconnect
the client separately. Server records for boards and cases are pruned
lazily to this week and the previous week.

This mock sorts in memory on each read and resets on process exit.
Before production, use indexed durable rankings, atomic publication with
verified receipts, authenticated moderation, an appeal evidence policy and
load tests. No live PlayFab data is used in these tests.

## M5.5 integrated checks and load tests

Use Node 20 or newer, Python and the same Playwright browsers as CI. Everything
runs on loopback with fresh synthetic accounts. The build never imports the
simulators, browser bridge, test tickets or recorded inputs. No PlayFab title
or network credentials are needed.

    node --test tests/test_cloud*.cjs tests/test_retention.cjs tests/test_scores.cjs tests/test_weekly.cjs
    python scripts/build.py
    python tests/cloud_flow.py

The integrated browser test uses Chromium as a phone and WebKit as a tablet.
One adult grants three independent capabilities. The bridge holds separate
principals for progress, verified results and research. All three services lose
responses after committing the same race. A retry must drain the queues and
keep one verified decision and one set of events. Then a higher offline score
must survive a reload, sync to the tablet and stay off the weekly board.
Deleting the cloud save must leave the local record, ranking and research
history unchanged. The report test checks D1 and D7 throws and a D30 visit
without a throw. It uses a separate simulated research clock. Test events are
ignored by the report until the test relabels an in-memory copy for aggregation.

The test telemetry receiver checks payload fields, event names, timestamps and
batch size. It rejects live traffic. Redelivery uses the same receipts, keyed
by research principal and event ID. Conflicting duplicate payloads fail the
whole batch. This simulates the deduplication needed in the reporting pipeline.
Actual provider delivery semantics still require a PlayFab test title.

### Reproduce a burst

    node tools/cloud_load.cjs 1024 128 0
    node tools/cloud_load.cjs 1024 128 4
    node tools/cloud_load.cjs 5000 128 4

Arguments are total players (1–5000), simultaneous players (1–128, bounded
by total players) and replay workers (0–8). Defaults are 100, 10 and 4.
Zero runs the baseline verifier on the HTTP event loop. The default starts
up to four lazy workers with a shared limit of 256 waiting jobs. Workers
receive the server-issued race configuration and action list only. The main
thread owns identity, receipt, deduplication and ranking. A pending submission
is shared by identical retries. Queue overflow and worker failure produce a
retryable server error. Verification checks for account removal before commit.

Each wave reads progress and obtains a challenge, then sends save writes,
telemetry and ranked submissions concurrently. Every tenth player repeats both
submission and telemetry. All players read their rank. The test checks all
responses, personal ranks, saved scores, unique counts and retry receipts.
A timeout at eight seconds, an unexpected response or a mismatch fails the run.
CI uses a small 13-player burst. Run the larger commands separately.

The input in `tests/weekly_actions.json` is the action list from the browser
recording in `tests/race_replay.py` for Tokyo 01, seed 42. The test cycles
through 8, 20, 40 and 76 actions. The server replays every unique submission.
Only the server race clock advances by 70 simulated seconds between start and
finish. Timings use elapsed wall time, including worker startup and local HTTP.
Latency percentiles use nearest rank, in milliseconds rounded up. Throughput
covers all stages of the wave, excluding fixture preparation and shutdown.
The load generator and simulators share a host and main event loop.

### Local measurement on 23 December 2026

One run per row on Node 24.24.0, Linux x64, nine logical CPUs visible to Node.
The first row uses the original inline verifier. All others use four workers.
All measurements use synthetic accounts, in-memory storage and loopback HTTP.

| Players | Wave size | Workers | Requests | Verified/s | Save P95 ms | Events P95 ms | Submit P95 ms | Board P95 ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1024 | 128 | 0 | 6350 | 28.35 | 4851 | 4851 | 4851 | 31 |
| 100 | 1 | 4 | 620 | 26.02 | 3 | 3 | 47 | 2 |
| 256 | 8 | 4 | 1588 | 72.57 | 11 | 11 | 118 | 5 |
| 512 | 32 | 4 | 3176 | 79.54 | 41 | 45 | 384 | 17 |
| 1024 | 64 | 4 | 6350 | 88.83 | 71 | 99 | 657 | 41 |
| 1024 | 128 | 4 | 6350 | 85.99 | 139 | 177 | 1375 | 75 |
| 5000 | 128 | 4 | 31000 | 88.51 | 86 | 78 | 1264 | 144 |

In the 5,000-player run, 40 waves took 56.49 seconds with up to 384
requests in flight. The service verified 5,000 races once each, recognized
500 repeat submissions and accepted 20,000 unique events plus 2,000
redeliveries. All assertions passed. The slowest submission took 1,603 ms.
A 103-race offline backlog test also found and fixed a short final batch
left pending after reconnect. Batching still starts at five ordinary races.

These are local diagnostics. The worker pool shortens mixed bursts but
cannot model provider quotas, network latency, durable writes or regional
traffic. Board reads still sort in memory. Do not infer production DAU or
cost from these numbers. Repeat on a separate test title before rollout.
