# Blue illustrated animation R01 — art pilot

Status: keyframe production / visual review. Not an approved replacement or a live game animation.
Base: feature/runner-animations. Scope: original `blue` only. Keep main, main2, original branch, game rules, traffic and scoring unchanged.

## Source and method

The canonical appearance is the blue-kit athlete (not the purple Sakura Visor) from `assets/source/global/shared_atlases/athletes_tokyo_festival.webp`; see `assets/source/global/athletes/blue/master/resources.json` key `demo/runner/blue/r03/run/00` (rect 762,967,132,271; logical canvas 258×334). Preserve the spiky swept brown hair, blue headband, large brown eyes, warm skin, blue sleeveless running kit and shorts, blue wristband and running shoes, white blank bib, chibi proportions and polished softly shaded illustration. Correct the original sideways head/gaze. Do not derive replacement images by painting strokes over separated limbs or reusing a rotated face crop.

Use a fixed front-facing camera matching game perspective, a fixed full-body registration, consistent lighting and scale, no background, no ground shadow, no text, no numbers. Motion should be reference-driven: observe a frontal running cycle and gentle diagonal lane changes before approving any poses; a pose skeleton may be an offline reference, never the final rendered body. No captured motion is claimed until an actual reference is acquired and logged.

## BLUE-401 — run_front keyframe board R01

Eight independent full-character illustrations, not limb layers, arranged in a 4-column × 2-row contact sheet. Reading order left to right, top to bottom. Each pose fits in its own equally sized cell without touching the edges. Athlete's anatomical left is viewer's right in the frontal view.

| ID | Phase | Pose |
| --- | --- | --- |
| K01 | 0% | Anatomical left foot touches down under the body, right leg trailing, right arm forward |
| K02 | 12.5% | Left leg loads, modest knee flexion, right knee begins recovery, pelvis slightly lowers |
| K03 | 25% | Left support transitions to toe-off, right knee drives through, arm swing reverses naturally |
| K04 | 37.5% | Short flight phase, right leg prepares to land, left foot lifts behind |
| K05 | 50% | Right foot touches down under the body, left leg trailing, left arm forward |
| K06 | 62.5% | Right leg loads, left knee recovers, pelvis slightly lowers |
| K07 | 75% | Right toe-off, left knee drives through, arm swing reverses naturally |
| K08 | 87.5% | Short flight phase, left leg prepares to land, right foot lifts behind |

Exact phase spacing is a review convention, not a biomechanics claim. Adjust after observing reference footage. Head mostly stable, eyes ahead, shoulders/pelvis counter-rotate gently, limbs show real foreshortening and plausible overlap, no extreme sprint or marching. Do not stretch proportions or reposition each character by independent bounding-box centering.

First review is the keyframe board. Reject inconsistent identity, gaze, proportions, foot contact, arm/leg opposition or repetitive poses before in-betweening. The board is not a finished sprite atlas. After art approval, generate/retouch a phase-registered continuous 0.70 s run loop at approximately 30 unique samples/s (21 frames, adjust after review). No duplicate closing frame; avoid crossfade ghosts, warped occlusions or independently generated inconsistent frames. Keep editable/untouched source and provenance.

## Subsequent QA clips

- BLUE-402: change_left, approximately 0.8 s, one-shot, pre-look then turn/plant/weight transfer/recover. Screen directions, not anatomical directions.
- BLUE-403: change_right, independently authored, same standards. Do not mirror asymmetric hair.
- BLUE-404: forward/left/forward/right and repeated transitions, including entry/exit gait phase.
- BLUE-411 and later: faster locomotion, reach, catch, miss, Fever, Inferno, after locomotion approval only.

## Delivery contract

Reuse tools/blue-animation/pack.py and playback.js when full sequences are ready. The packer already accepts transparent PNG cels with a frames.json manifest; Blender is not required for illustrated input. Maintain logical 258×334 canvas and consistent pivot/ground; frame-specific bib rectangle (center x/y/width/height), head, forehead, hand and feet_left/right anchors. Use transparent PNG masters and lossless WebP atlases; separate bib digits, items, ground shadow, root motion. Change clips need entryPhase, exitPhase and normalized laneProgress. Check true alpha, no clipping, no visual jitter, leg anatomy, contact and identity. Visual QA takes priority over metadata checks. Use existing independent comparison viewer at tools/blue-animation/ and retain existing live debug sequence numbers. New sequence IDs do not replace existing ones.

No runtime integration, CI/gameplay test or release is implied by a successful static art review. Do not commit placeholders or synthetic test fixtures as production art. Add actual art paths and provenance only after assets exist and are inspected.
