# Blue animation review pipeline

**Status: tools only, not replacement animation.** No new character master or captured motion has been produced, and nothing has been connected to the live renderer. Existing Blue artwork is used only for comparison. The mathematical game and all other runners remain untouched.

## 1. Create the actual artwork

Preserve Blue's existing spiky brown hair, blue headband, facial character, blue running kit, blank bib and shoes (reference: Blue's existing master resource map and the retained atlas). Build a properly skinned stylized character and approve its front view. Capture or retarget natural running and diagonal lane changes; animate gaze and head before lateral movement, weight transfer and recovery. Use two support-leg entry variants only after the first single-variant clips pass visual review. Do not create a substitute with 2D limb tables or an unverified motion generator.

Candidate body-motion sources:
- [Mixamo](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html): a starting point for a straight run; raw assets must not be redistributed in this public repository.
- [CMU motion capture](https://mocap.cs.cmu.edu/): recorded locomotion, commercial product use allowed, not raw-data resale; retain source and rights.
- [HOLD (RAI Institute and Boston Dynamics)](https://github.com/rai-opensource/hold): CC BY 4.0, Vicon motion capture including jogging and sidestepping. Review actual footage and clip quality; don't assume a suitable diagonal clip exists. Attribute if used.

These are researched options, not acquired assets. Actual motion and master remain required.

## 2. Author and export the Blender master

Use three named scenes, run_front, change_left, change_right. Share the same camera, lights, character, scale and ground registration. Each scene's inclusive frame range is the clip; omit duplicate closing frame on the straight loop. Animate at 24–30 fps. Keep global translation out of the rendered character while preserving actual weight shift, hip/shoulder motion and foot contacts. Set the left/right scene properties entryPhase and exitPhase (0 inclusive, 1 exclusive, corresponding to the straight loop). On the BlueMotion object, animate laneProgress from exactly 0 to exactly 1 according to the captured motion; do not animate it independently of the motion. All other registration is derived from the authored pose.

Named empties:
- BluePivot and BlueGround: fixed registration points, camera-projected coordinates must remain stable.
- BlueHead, BlueForehead, BlueHand, BlueFootL, BlueFootR: attach to the corresponding rig points.
- BlueBibTL and BlueBibBR: upper-left and lower-right blank bib corners. The preview assumes a screen-aligned digit box; review for skew.

No ground plane, shadow, text or race numbers in the rendered art. Export the fixed logical 258×334 canvas, with default 2× resolution for visual inspection.

From the repository root (substitute actual source identifiers):
```sh
blender -b Blue.blend --python-exit-code 1 --python tools/blue-animation/bake_blender.py -- --out /tmp/blue-raw --master Blue-r01 --motion "source and clip IDs" --rights "source and licence"
python tools/blue-animation/pack.py /tmp/blue-raw /tmp/blue-atlas
```

The packer checks transparency, margins, frame uniqueness, dimensions, attachment points and monotonic lane displacement, then packs lossless WebP atlas pages no larger than 2048×2048. It does not judge artistic quality. It refuses to overwrite an existing directory.

## 3. Review

Run `python -m http.server 8000` from repository root and open http://localhost:8000/tools/blue-animation/ . Select manifest.json and all atlas WebP pages in one selection. Use 1×/0.5×/0.25×, frame step, seek, gameplay scale, anchors, and straight/left/right/continuous lane changes. Current Blue uses the existing pilot renderer and a shared demonstration trajectory, not the complete game's traffic controller. The candidate is full-frame playback only. Candidate panel intentionally remains empty when no render has been imported.

Visual acceptance is the gate: identity, eye and neck direction, anticipation, knee/ankle motion, stable foot contacts, convincing weight transfer, no pose jumps at entry or exit, bib position, and consistent silhouette. Review both large and in-game scales before any runtime integration. Do not equate passing metadata tests with acceptable motion.

## Tests

```sh
node --test tools/blue-animation/playback.test.cjs
cd tools/blue-animation
python -m unittest -v test_pack
```

Nine direct JS timing assertions passed in a standalone evaluator. Four Python packer tests passed locally (48 synthetic RGBA frames, multiple atlas pages, lossless roundtrip, duplicate/opaque/nonmonotonic rejection; Pillow 12.3). Exporter syntax compiled, but Blender was not available, so no authored-scene render or browser integration has been verified. The synthetic frames are test fixtures only and are not shipped as Blue artwork.
