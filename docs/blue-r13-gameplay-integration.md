# Blue R13 — integration review

User approved R12 visually and requested a new integration-only branch, Blue and Blue Adapted only, no mixed runner engine. The original R06/R07/R11/R12 source binaries and city lighting definitions are unchanged. This is an integration review, not an approved release.

## Launch

`python scripts/build.py --zip` defaults to the `tokyo-integration` pack; open `dist/Snack_Dash.html` offline in a landscape browser. Select **Blue Integration Review** for an ordinary-rules, nonpersistent eight-runner race (four of each variant, replacement cast retained). Normal race selection also uses only the registered full-cel athletes. Debug roster selection permits isolating either actor. The original Tokyo Demo remains a separate historical build via `--city tokyo-demo`; its procedural animation module is not included in the integration build.

## Registration interface

`assets/source/global/athletes/illustrated_catalog.json` is the sole integration roster. Each entry names a stable athlete ID, gender, and an action-set JSON. To add an independently illustrated athlete, create a new action-set referencing that athlete's registered transparent frames and separate alpha print masks, source Git blob SHA-1 hashes, frame timing, registration, hand / forehead / bib landmarks, and lane progress. Required action names: run, fast_run, lane_left, lane_right, catch, miss, fever, inferno. The eight-phase locomotion convention and normal/fast periods are declared in the action set. Asset compiler validates the catalog and refuses mixed engines, missing actions, malformed timings, missing masks and mismatched source hashes. The new review model generates isolated clips and entry/exit sequences for all registered actions; new athlete entries require no gameplay engine changes.

Blue Adapted references the same approved drawings, with a build-time HSV purple-kit palette transform limited to the torso/shorts window. Alpha, hair/headband, shoes, and nonselected pixels remain exact; wristband pixels in that window can also change. The palette and source attribution are retained in the compiled manifest. This variant requires integration visual inspection.

## Runtime

The full-cel player advances a continuous gait clock, easing toward the 540 ms fast cycle when real runner speed rises; gameplay movement remains authoritative. Lane changes use the original authored 800 ms lane progression and registered pose selection. A traffic request starts immediately, even during another pose, from the actual lane position, rather than delaying traffic to wait for an exact gait phase; therefore interruption/entry cuts are explicit review targets. Throw start creates the pre-contact action; actual hit/miss event alone commits the reaction, attaches the supplied object and retains canonical game scoring, combo and transformed bib. Mode-after selects successful celebration; mode-before selects miss. The projectile targets the registered contact frame, and a miss rebounds toward screen-left from the athlete's right forehead. Shirt digits are drawn through each original print mask, with a bounded canvas cache. The shared city lighting and road-clipped shadow renderer uses the same pose alpha and ground registration. Inferno jump uses a 44-source-pixel smooth rise/fall, 475/650/915 ms relative to the action; jump and ordinary stride lift use max rather than stacking. Old reward jump disabled in this pack; no new jump is applied to physics. Reduced motion suppresses lift. The old standalone R12 QA is retained as an art checkpoint; the in-game review samples this new engine and renderer.

## Acceptance

Run `node --test tests/test_illustrated_engine.cjs`, `python tests/test_illustrated_assets.py`, then `python tests/blue_integration_smoke.py dist/Snack_Dash.html`. CI includes the R12 QA timeline, full-cel registry, color/alpha, real game transactions and mode changes, Inferno jump/shadow, roster replacement, debug inspector, and mobile-size offline playback. Browser emulation is not real-device performance or visual approval. Other athletes, cities and art revisions remain outside the new roster.
