# Blue — baked locomotion pilot (design gate)

Status: proposed, not yet an animation asset or playable implementation.
Base: main2 at a287161862a2fc95b4a3adefa94c66529e54e5ed.
Scope: original Blue (id `blue`), not Blue Adapted or Sakura Visor. Do not merge or release before visual acceptance.

## Diagnosis

- `assets/source/global/athletes/shared/animation_templates/runner_animation.js` lines 10, 46, 52–55: every locomotion pose reuses the head crop from r03/run/00. The front gait leaves that portrait's original gaze intact; lane movement translates/rolls it and paints new pupils. In-plane roll is not head yaw. The unchanged torso crop similarly cannot turn in depth.
- Lines 13–28, 47: each leg is two thick strokes between hand-authored 2D points; projected segment lengths, knee bend, foreshortening, and feet are not derived from a consistent skeleton/contact solution. More in-between drawings alone will not fix that.
- Lines 56–58: only eight cels per direction, selected by phase. `src/landscape/renderer.js` lines 108–113 selects direction by thresholded lateral velocity; transition is a jump to another pose family. There is no anticipation or recovery.
- `src/js/game.js` lines 679–705: target can be reconsidered after .52 s, while the pilot lane easing normally lasts .8 s for an adjacent lane. The pilot helper currently affects traffic generally, not just Blue. Do not change non-Blue lane behavior as part of this pilot.
- The pilot already caches composited canvases: the problem is pose authorship and direction transitions, not primarily rendering throughput. Existing asset compiler and atlas player can serve offline-authored full-body cels.

## Author the motion offline

1. Reproduce Blue's approved-looking hair, face, blue kit, shoes, proportions and blank bib from the current reference artwork. Create a rigged stylized 3D model (or use a professionally authored full-body 2D animation if it matches Blue better); approve a neutral front view before animating. Do not pass off a generic model as Blue.
2. Use a licensed running motion clip or record a real performer running forward and making gentle diagonal lane changes. Video-to-motion capture (e.g. Rokoko Vision), or Mixamo for a base running cycle, supplies editable motion. Record a frontal/three-quarter reference including both feet; use a second view if necessary to resolve occlusion. Correct pelvis, hip/knee/ankle, planted feet, and head/neck/eye direction in Blender. Face/gaze and stylized retargeting require intentional animation; body capture alone is insufficient. If using a third-party model/motion, document the source and rights; do not commit raw licensed assets into this public repo unless redistribution is permitted.
3. Bake the actual full-body character using a fixed front-facing camera matched to the existing game perspective, consistent lighting, constant image scale, transparent background, no baked race digits, no baked background/shadow. Preserve left/right asymmetries (no mirrored hair or outfit). Keep the editable master and render provenance, and reuse the approved motion rig for later characters only after this pilot passes.
4. Render lossless PNG sequence from the approved master; compile into transparent WebP sprite atlas via the existing asset pipeline. Start at 24–30 unique samples per second, with a ~0.7 s two-step cycle (~17–21 samples) and ~0.8 s one-lane transition (~20–24 samples); adjust against the reference. Do not render interpolated low-quality poses as a substitute for good animation.

References: https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html ; https://www.rokoko.com/products/vision ; https://docs.blender.org/manual/en/latest/render/output/animation.html .

## First review: locomotion only

| Clip | Timing target | Required motion |
| --- | --- | --- |
| run_front | seamless ~0.70 s cycle | Face and gaze along the track (toward forward-facing game camera, not fixed on the supply station). Opposite arm/leg swing, natural contact/loading/flight, knee flexion in depth, pelvis/shoulder counterrotation, minimal head bob. |
| change_left | ~0.8 s, one shot | Look toward screen-left first; head actually yaws, then shoulders/torso and pelvis prepare; plant and push from opposite side, diagonal steps and weight transfer; gradually recover head and gaze forward as lateral motion finishes. |
| change_right | ~0.8 s, one shot | Same intent toward screen-right, independently authored or retargeted without mirroring the appearance. |

Directions always mean screen/track directions, not the athlete's anatomical left/right. Head turn should be small and plausible, not a prolonged sideways stare. Suggested timings for the lane change: first 0–15% anticipation, 15–75% lateral displacement and diagonal gait, 75–100% recovery. Finish with forward gaze and a compatible running contact/phase. These are starting targets, not physical constants.

Use left- and right-support entry variants if necessary to avoid a visible foot/phase jump. Review looping front, front→left→front, front→right→front, back-to-back directions, and interrupted lane change. Do not loop a left/right pose indefinitely. Start with gentle marathon lane changes, not a sideways shuffle.

## Asset and playback contract

Use existing athlete resources and clips JSON rather than adding a real-time 3D engine or video decoder. Keep the old source intact until an approved replacement is present.

- Export a consistent logical source canvas (currently 258 x 334 for Blue), common root registration, transparent cels, and per-frame `durationMs`, `sourceSize`, `pivot`, `anchors.bib`, `anchors.head`, `anchors.forehead`, `anchors.hand`, `anchors.feet_left`, `anchors.feet_right` (plus ground/root if needed). Maintain the visible bib and collision/tap registration; keep bib digits and held supply separate. Do not crop and then re-center each cel independently.
- Use a constant locomotion root/registration for the rendered cels, remove world root translation during bake, preserve anatomical bob and lateral lean inside the frame. The game owns actual lane and forward displacement. Export timing/contact metadata so playback and travel can be synchronized. Reconcile current chest-relative gameplay pivot against the new root without changing hitboxes or runner position.
- Front loops advance with elapsed time; use modest cadence variation related to forward speed, not direct multiplication by combo acceleration. Start lane-change visual at committed lane intent (not the lateral velocity threshold); align pre-look, lateral position progress, and recovery to the same normalized transition clock. Choose an entry variant or compatible gait phase. If no retarget clip is available, finish the current visual transition and then re-evaluate the latest target, provided traffic behavior remains safe; explicitly test replan/cooldown. Do not silently alter traffic for other appearances.
- Existing full-frame `drawAsset` path in `src/landscape/renderer.js` is preferred. One full-body atlas draw, plus separate bib and existing overlays. Do not regenerate knees, head, or pupils in the browser; do not blend two transparent bodies as a substitute for a proper transition.
- Until locomotion is accepted, keep reach/catch/fever/inferno/miss as out of scope and explicitly label existing action art as fallback; later bake those as coherent full-body sequences, preserve reaction and throw contact timing/anchors, and test interruptions. Do not claim seamless reactions while using old fallback.

## Review and acceptance

1. Standalone Blue-only review with pause, single-frame step, 0.5x/1x, loop front and both lane changes; show full-size and normal gameplay sizes. Provide side-by-side old/new if available, without feedback FX.
2. At normal speed: forward-facing head and pupils; real head turn before movement and recovery; no stretching/popping knees, dislocated feet, unnatural ankle rotation, apparent ice skating, abrupt pose jumps, character identity drift, silhouette clipping or bib drift. Inspect contact and flight in slow motion. Judge motion quality first, not FPS or number of frames.
3. In debug roster select only original Blue; verify normal and rapid successive lane changes, differing starting phases, approaching/leaving screen, 8 runners, all three modes, pause/resume, reduced motion, correct/wrong throws and bib readability. Existing rules, score, boost thresholds, targets, city unlock and other appearances remain unchanged. No requirement to change gameplay speed to make motion pass.
4. Build with `python scripts/build.py --zip`, run existing animation/asset/build regression tests and a real browser playtest on desktop and a phone; measure frame pacing and decoded atlas memory. Use a separate review build/artifact; main2 and release remain untouched.

## Implementation gate

This branch begins with the design and diagnosis only. No verified Blue rig, captured movement or new frame sequence has been produced yet. Obtain and visually approve the master and the three locomotion clips before modifying the normal renderer or expanding the character roster. Do not create more hand-authored 2D limb tables under the label of baked motion.
