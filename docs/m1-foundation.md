# Five-city foundation

Base commit 344da2c321f3c3e0b583b792c3d9457382d55b72 on Main3. The default tour retains five cities, 50 races of 60 seconds, a 1,000-point goal and ten wins per city. No changes to the number generator, score formulas, canal boat, stage art or volunteer animation.

## Verification and rollback

Use Node 20 and Python 3.11 with Playwright 1.58 and its Chromium and WebKit binaries. Run `bash scripts/verify.sh`. This entry point never publishes. Both GitHub workflows require it. A push to feature/m1-foundation is eligible for validation only. The release workflow still requires an explicit version tag or dispatch. The default game ZIP contains only the production HTML.

| Build command | Cities | Initial debug | Local storage |
|---|---:|---|---|
| python scripts/build.py --profile production --zip | 5 | Off | Existing origin |
| python scripts/build.py --profile preview --output dist/preview.html | 5 | On, Amsterdam | preview: |
| python scripts/build.py --profile full-tour --output dist/full-tour.html | 10 | Off | full-tour: |

For a local candidate add `--brand Combippo` or `--brand Tapzimo` to the preview command. Use separate local origins for installed preview apps. Production and full-tour reject candidate names. The candidates share the existing icon art and have no public URL. No name clearance, external account setup or public switch has taken place.

The brand inventory in src/brands.json covers the header, title, localized description, gameplay accessibility label, manifest name, icon family, future share copy and public destination. The repository, file names, package identity, origin, manifest id and scope, storage keys, JavaScript globals and internal identifiers stay unchanged. No external leaderboard or analytics service is configured.

## Rules and device data

Each race freezes its seed, level, classic-v1 rules, mode, experiment assignments and external grants. Unknown modes fall back to tour. The optional practice build and the tutorial and difficulty flags are test configurations. They exclude runs from official results. Tutorial takes priority if both experiments are selected. The actual tutorial and difficulty interventions belong to later work. Remove the flags to return to the baseline.

Choose a local avatar beside the language control. Language, audio and animation settings are shared. Each avatar owns its staff, learning history, tour records, invitations and counters. The first fox profile reads valid V2 before V1, verifies a shadow copy and retains the original keys. Scores below 1,000 remain records without gold stamps. Different tabs can add independent scores and acknowledgements. Each score write discards only lower durable values. Reload to see a second tab's progress. The count reset leaves progress intact. Confirmed deletion of a player advances the generation and removes that player's data, including imported legacy data for the first slot.

For rollback keep the V3 reader and turn off experimental options first. An older binary reads only the original V1/V2 progress. Do not discard V3 or rely on the original binary to carry later progress back into V3.

Only completed official runs contribute local counts of races, correct and incorrect hits. No identifiers, contact details, age prompts, event queue or outbound provider. Each future external action requires independent region, platform, audience and consent grants. No production provider supplies these grants. The PWA caches static assets only.

## Evidence and remaining checks

- tests/five_city.json locks 25,000 seeded openings and the baseline maths hash. There are 22,846 openings with a follow-up available and 14,867 with a choice between follow-up and non-follow-up targets. Absence of a follow-up does not imply absence of a first throw.
- tests/five_city.py covers the 39-to-40 transition, entry to race 41, real reserve slots and matching throws. It writes 30 browser frames to dist/matrix for inspection. The phone checks include Amsterdam at 320, 390 and 420 pixels.
- The contact sheet below is a local Node Canvas rendering at seed 42 and scene time 3 seconds, using a simulated DOM and a canvas font-weight fallback. Columns follow the city order. Rows show Normal, Fever and Inferno for each volunteer. It excludes browser chrome and HUD controls.
- Before release verify the Playwright matrix, service-worker upgrade, offline restart, outbound request log and mobile layouts in Chromium and on physical devices. Review the glass roof, bridge, entry perspective, hand label and desk alignment in motion. Local simulation alone does not establish device acceptance.

![Five cities and two volunteers in three modes](m1-canvas.jpg)

### Local verification record

The original checkout passed 26 Node and 4 Python tests. The expanded clean tree passed 34 Node and 7 Python tests, JS syntax checks, the three HTML builds, production ZIP and PWA packaging. A temporary throwing test caused each workflow's local verification command to return failure. It was removed and is absent from the committed tree. The Node Canvas exercise verified the held supply, swaps and a matching throw across the fifty openings for both volunteers. A separate simulated menu check loaded 39 stamps, finished race 40 and entered 41 with 40 stamps.

The original and updated Playwright runs both stopped at launch because the runner lacked Chromium. No device, network-capture or service-worker acceptance result is claimed here.


### Portrait devices

Touchscreens use portrait gameplay. A wide touch viewport shows a localized rotation dialog even when the platform offers no orientation lock. An active race or countdown pauses and requires a tap to resume after returning upright. Previously paused games remain paused. Keyboard and mouse-only desktops retain the existing wide-window fallback.

Run `python tests/portrait.py` after building the offline HTML. The test exercises six WebKit and six Chromium touch viewports, from 320 × 568 to 1024 × 1366 and 960 × 1536. It covers wide launch, profile controls, touchscreen swaps, rotation during play, frozen time and score, manual resume and return to the menu. The shared verification script runs this test alongside the existing five-city and PWA tests.

Before device sign-off, check Safari and the Home Screen app on an iPhone and iPad, Chrome on an Android phone and tablet, and Samsung Internet. Check both languages and browser toolbar expansion, display cutouts, gesture bars, and rotation during countdown, play, pause and results. Engine emulation does not verify device-specific system UI or touch behavior.
