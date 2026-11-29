# Supplier Animation QA R03 — SUP-101 / SUP-102 / SUP-201

Review checkpoint based on `318715287055fed6df1918f99f2898c782755b4a` and R17 `80716d7`. The user's approved SUP-101 motion/pose, later +35px X placement, and wooden table remain unchanged. The new reviewer references every original SUP-101 R02 cel, mask, fixture, prop and timber atlas directly from `../../sup101/r02/`. No production code, pack, scoring, or other mode behavior changes.

## Open and export

From the repository root run `python -m http.server 8000`, then open `http://localhost:8000/assets/previews/supplier-fine-tune/qa/r03/index.html`. For a single offline file run `python assets/previews/supplier-fine-tune/qa/r03/export_standalone.py /tmp/SnackDash_Supplier_QA_R03.html`. The original R02 reviewer remains available separately. The new manifest is a review-only record of the two new clips; runtime assets remain untouched.

## Scope

- 16 original Normal cels plus 16 physical costume-change cels (T01–T08 per sex) and 16 Fever throw cels (F01–F08 per sex). Individual registered lossless WebP frames, 512×512 canvas, no per-cel scale change. The new frames have approximate image-space hand/foot/head coordinates and eight provisional hand overlays; the generated source sheets are retained in the conversation.
- Real R17 Fever fixture rendered into base, station, slots and full-scene layers, separate from the supplier. Reuses the original R02 `makeWoodStation` implementation, all scene geometry options, seven props, masks, zoom and guides. The former static comparison option displays original QA fixture art, not new animation.
- Eight selectable scenario presets: Normal, physical change, Fever single, Normal→change→Fever, Normal→change→three Fever throws, repeated Fever throws, Normal interrupted by Fever request, queued throw during change. Both pre/post-release mode requests support a diagnostic finish-vs-cut comparison. Already released props continue to fly across a cut; no release if a cut precedes release. These are visual review scenarios, not a change to the production state machine.
- Explicit stage/time markers, five entry/exit seam comparisons, frame selection, previous/next across stages, independent environment lock, full timeline and road clearance estimates. The optional whole-scenario loop visibly resets to its entry; it does not implement a reverse costume change.
- Normal retains the R17 395ms source/110ms release and 480ms recovery/410ms hit timing. Fever uses R17 390ms source/100ms release, 480ms recovery/410ms hit. The 1040ms physical dressing candidate and 215ms original-window stress mode are QA options, not approved runtime timings. No magic effect is drawn. Props are suppressed during physical costume gestures.

## Verification and unresolved art issues

Local headless Chromium smoke verified 8 scenario presets × 2 characters (336 authored/hold sample checks), pre/post-release cut and finish policy, queued request, 215ms pressure timing, seam jump, all 5 scene views, 7 props plus none, guide/occlusion/mask/zoom toggles and 2× single action completion; no JS errors. The local offline build re-extracted R17 scene layers and the original SUP-101 sheets; all 16 locally rebuilt Normal cel Git blob hashes matched archived R02. Repository page references the original R02 blobs directly. `test_review.py` can run the same browser checks against the exported HTML (Playwright and Chromium required; adjust executable path if necessary). These tests do not cover actual gameplay, score, transitions under real input, or device performance.

- T08→F01 is not seamless: estimated logical hand displacement 51.2px female / 62.2px male, foot displacements 39.6–40.5px female / 19.8–20.8px male; candidate drawings need a physically continuous entry/stance adjustment before production. No tween conceals the discontinuity.
- New Fever sole anchors at R02 +35px placement: minimum estimated road margin female −0.08px (essentially on road boundary; needs retouch or stance calibration), male +22.06px. Not a silhouette collision test. Change sequence margins female +35.02px, male +43.03px.
- Fever sheets had diffuse semi-transparent backgrounds; the new cels use largest-component extraction and edge cleanup. Finger masks are provisional; the independently drawn female hair ornament/footwear details and footwear change have continuity gaps. No magic transformation is added. The new clip images have ~410–425px native art height, not 1024px native detail.
- SUP-202, SUP-301/302/303 are not implemented or mocked by reverse playback. Future actions can extend the sequence list and register their independent props and contact events.
