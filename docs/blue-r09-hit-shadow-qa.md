# Blue R09 — right-forehead impact and ground-shadow QA

Branch: feature/runner-shadows-and-hitfix. Base R06 checkpoint 398630104e1bbaa3649d402f5f996ea866c58f51. User approved option B. No runtime integration or release.

## Accepted and candidate assets

The 24 accepted R06 images and masks remain unchanged and are referenced from their existing paths. The eight R07 catch cels and eight R08 miss cels, with their 16 print masks, are archived verbatim from the R08 review HTML in `assets/source/global/athletes/blue/illustrated/r09-interactions/`. R07 was visually accepted by the user; preserve its known repeated-leg-pose limitation. R08 was not accepted: the right-forehead side correction was requested. The generated replacement sheet was unusable (background and text); not archived as character art. Existing M03 recoil and M04/M05 left-hand guard drawings still need a directionally correct redraw. Never mirror Blue's asymmetric hair or present this as fixed final art. The approved R06 fixed print, bubble, enhanced X/Y and locomotion remain the reference.

## Hit fix

Directions: staff on screen-left; incoming bottle travels rightwards, hits the athlete's anatomical right forehead (screen-left in front view). Use a separate right-forehead attachment point; M03 is manually marked [126,74] on the 326×334 registered cel, not a fixed percentage of the body or the old forehead point. Other M frames have individually estimated marks in effects.js and manifest. Retouch and re-mark after replacement art. At the unchanged 410 ms hit, the bottle's right edge meets the point, and its center and angle are continuous into the rebound. Rebound travels back toward screen-left, 320 ms. No number update on miss; catch timing/number unaffected. 120 ms release is a QA assumption, not a verified runtime marker. Existing R08 recoil/protective-hand drawings are still provisional; approve after redraw, not just after coordinate tests.

## Ground shadows

The old ellipse is a contact shadow, not a cast shadow. Project the entire registered transparent character silhouette onto the road using a ground-based affine transform and cached alpha silhouettes. No re-rendering or stretching the athlete, no dynamic limb painting. The foot anchor stays on the road; the projected shadow moves away from the light with lift, while contact shadow softens and fades. Draw cast + contact before the runner and printed number. Day/Normal uses a short near-overhead sun preset (dx=.12,dy=.075, opacity=.34); Inferno uses a longer dominant screen-right lamp preset (dx=-.72,dy=.18, opacity=.47). These are initial stylized screen-space parameters, not measured physical lighting. No abrupt switching of nearest lamp; separate per-mode presets can be tuned after visual review. For actual game, draw all ground shadows behind runners, clip appropriately to road layers and test traffic/occlusion. Do not bake shadow into source art.

## Review

Serve repo root with python -m http.server 8000 and open http://localhost:8000/tools/blue-animation/r09/. Use Normal/Inferno and shadow style cast/legacy/off; choose miss or approved catch. Both approved original environment images are loaded locally first, with the existing remote/import and Git SHA-1 checks. Normal: 60588c58778072eeee7375a85c4081a885c1955d; Inferno: 18bd898a509c24e03d015f6c4d65728d0969f360. On failure show the explicitly labeled neutral QA background, never an AI replacement.

Run node tools/blue-animation/r09/check_effects.cjs and node tools/blue-animation/r09/check_timeline.cjs. Equivalent tests passed in local evaluator: 220 geometry/contact samples and six correct/incorrect supply cases, syntax checked. Browser navigation blocked by environment administrator, no visual playback claim. R09 presently tests straight approach + catch/miss, not lane-change or eight-runner runtime shadows.

## Next gate

Visually approve day/inferno shadow proportions, ground separation, direction and consistency. Redraw right-side recoil and right-hand forehead protection, preserving identity and gait, then re-mark, compare and approve BLUE-414. Add shadow to R06 Z trajectory and 8-runner traffic regression before integration. Do not modify main, main2, base branch or game math; keep existing game renderer unchanged until QA acceptance.

## R11 supersedes the old R09 review status
The R10 light direction has been visually accepted by the user (Inferno projects right). The R09 description above is historical. R11 adds corrected **candidate** M03–M05 right-hand/forehead art and an all-action timeline, retains all previously approved catch and run cels, and keeps original R08 miss art as an archive. See docs/city-lighting-and-animation-qa.md and the R11 manifest for exact source hashes. Visual approval of the new impact cels remains required.
