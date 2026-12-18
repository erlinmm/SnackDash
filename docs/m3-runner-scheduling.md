# M3.1 · Incoming runner selection

At a normal replacement or gate assignment, forecast which runners will still be present in two throw cycles (1.76 seconds). Include the expected change of bib and speed for a correct throw already in flight. This estimate never changes a visible runner or moves the gate.

Preserve the existing legal candidates and their relative weights within each priority. Prefer missing matches, then supplies with only one projected match. If every allowed supply must fit in the hand and tray, watch the entire pool including empty slots. Otherwise watch the current hand and tray. The bonus is capped for the small pools. Opening rosters use no forecast. If no entrant is due or no eligible number fills a gap, the existing reload symbol can still appear.

## Reproducible stress test

Run `python tests/runner_coverage.py /path/to/game.html 100` on both tutorial builds, using ab051a1 as the control. Seeds 7300–7399, Tokyo 01 returning player, 60 seconds at 50 ms steps. Always launch at the first visible valid runner when recovered. Sample only when the tray is live, excluding the spent-hand part of the flight. This is an accelerated logic simulation without painting, touch delays or voluntary swaps.

| Metric | Control | Scheduled |
|---|---:|---:|
| Live samples | 62,400 | 62,400 |
| Empty tray slot | 17,645 | 7,702 |
| No target for held item | 0 | 0 |
| Multiple targets for held item | 38,961 | 48,707 |
| Distinct new bibs | 44 | 43 |
| Most frequent bib share | 5.45% | 6.45% |

This policy increases the frequency of versatile bibs. Human timing, difficulty and other cities' rates remain unmeasured. The five-city gameplay check exercises live replacements in each city. The existing opening fixture changes only its math source checksum.
