# Blue R12 powered animation review

Status: candidate art, not gameplay integration. R11 is user-approved. All 40 previously accepted run, normal catch and corrected miss frames and all three city lighting profiles retain their previous bytes. New assets are under `assets/source/global/athletes/blue/illustrated/r12-powered`, with 326 x 334 registered transparent WebP cels, matching PNG print masks, manually reviewed hand/print anchors, original source hashes, and declarative timing. All four pre-contact cels for each variant are references to accepted R07 C01-C04, not new duplicates.

| QA | Sequence | Timing |
| --- | --- | --- |
| BLUE-411 | run -> accelerate -> fast run -> decelerate -> run | 700 -> 540 -> 700 ms per gait cycle; eight ramp samples, two fast cycles, eight exit samples |
| BLUE-421 | run -> reach -> catch -> left fist pump -> recover | 875 ms from request, contact 410 ms |
| BLUE-431 | run -> reach -> catch -> raise bottle with right hand -> recover | 960 ms from request, contact 410 ms |

All actions use the independent city light selector, existing projection renderer, and separate water-bottle/number overlays. QA scenario 07 includes all three interaction variants and miss, both lane changes and the boost sequence. Scenarios 11-13 isolate the new motion. Existing QA cases remain selectable. Run `node tools/blue-animation/r09/check_timeline.cjs` and `python tools/blue-animation/r09/export_standalone.py dist/SnackDash_Blue_R12_QA.html`, then open offline or run `python tools/blue-animation/r09/browser_smoke.py dist/SnackDash_Blue_R12_QA.html`. CI triggers on the illustrated branch.

Do not infer animation quality from metadata tests. New art has repeated leading-leg positions (particularly Inferno); an alternate-stride sheet was rejected because it contained a background, lettering, and baked objects. The high hand reaches near the forehead rather than completely above the hair. Review these actual sequences before approving or creating further character variants. No runtime art replacement or release.
