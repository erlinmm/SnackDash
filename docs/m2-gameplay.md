# M2 gameplay

Base: feature/m1-foundation at b1bbe53. Production still has 50 races, 60 seconds per race, a 1,000-point goal and 10 distinct stamps per city. No publication step is needed to play the standalone HTML.

## Reproduce

Build with `python scripts/build.py`. Run `python tests/gameplay.py` with Playwright Chromium. Run `bash scripts/verify.sh` for the wider suite. Keep the built file unchanged while a browser suite reads it.

- B01. From 999, throw a correct match at 1/60 second. The field freezes at zero until impact, the score reaches 1,000, and a repeated finish leaves local counters unchanged. A zero-time input is rejected. Tests also cover a slow frame, background pause, resume and impact freeze.
- B02. Impact occurs at 410 ms and recovery ends at 880 ms of throwing animation. At 500 ms swap a refreshed supply or tap a runner for a readiness message. At 750 ms tap twice and expect one queued throw. The dashed outline identifies the most recent target. Pause, swap, changed bib, changed hand, exit and expiry cancel it. Use `python scripts/build.py --no-input-buffer --output dist/no-buffer.html` for comparison.
- B03. Open the profile for high contrast. The pause menu has no animation switch. Full lights are the default, independent of system motion preferences. Each player can turn on Reduce Light Effects in their profile. Characters keep moving in all five cities. The five-city smoke matrix captures 30 frames at 390 × 844 across two volunteers and three combo tiers. Check the 18 CSS px bib and 44 × 44 control targets on physical devices, including cutouts. Browser coverage comprises six WebKit and six Chromium portrait sizes from 320 × 568 to 1024 × 1366.
- B04. Legacy wins migrate from V1/V2 snapshots and M1 best records. Separate score and stamp keys preserve bests without deriving new stamps from score writes. Win race 2 last, return via Passport and acknowledge the invitation. Reload to check it stays dismissed. Race 40 opens Amsterdam on menu entry. All 50 stamps earn a medal and Paris remains closed. Level 100 retains its separate celebration in full-tour.
- B05. See [first play](m2-first-play.md). No human results, field error rates, device recordings or next-city conversion measurements yet. Validate on physical iPhone, iPad, Android phone and tablet, including a slow device, before claiming device coverage.

## Rollback

Disable buffering independently with the build flag above. For a visual, timer or routing rollback restore only the corresponding rendering, timing or button changes. Keep the profile reader, explicit stamps, scores and invitation receipts. M1 alone cannot read new score and stamp keys.
