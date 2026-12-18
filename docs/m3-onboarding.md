# M3.1 · Tokyo first play

Build the bilingual test file with `python scripts/build.py --tutorial --output dist/tutorial.html`. The regular build keeps the original selection flow. Tutorial and difficulty experiments cannot be combined. No deployment is required.

1. In a fresh player slot start Tokyo 01. Tap 30 with 2 in hand. Tap 5 in the tray or at the station. Tap 15 to finish. The demo uses its own fixed seed and clock. It waits for each action and never times the player out.
2. Skip at any step or use Race after the second hit. Verify the real countdown, 60 seconds, zero points, held 2 and an unmarked 40. Follow 40 → 20 → 4 or use another valid pair. A hint is available after five seconds without a correct hit.
3. Return to selection. Subsequent starts go directly to the race. Use How to play to replay. Back leaves practice without marking completion. Skipping or completing sets only the local guide marker before starting the tour.
4. In the first race inspect `SnackDashDebug.getGame().followup`. Only adjacent correct throws at the same runner count. A requested hint marks subsequent pairs as assisted. These flags stay in memory. No event stream or upload is enabled.

Run `node --test tests/test_tutorial.cjs` for 500 seeds and assisted versus independent pairs. Run `python tests/tutorial.py` after building the test file for mobile Chromium and WebKit. Check real-device touch precision and time to first hit separately. The fifteen-second target is a research goal, not a timeout. Do not infer human performance from scripted test duration.

Rollback by omitting `--tutorial`. The tour continues to use the same scores, stamps and local settings.
