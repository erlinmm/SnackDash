# SUP-101 R02 — accepted action, position and wood review

Base R17: 80716d7b556d47bbeee53396ca814f460e8db211. User accepted SUP-101 motion naturalness and two-handed offering pose, and requested staff closer to road edge (screen-right) and wooden tabletop and camera-facing side. User explicitly selected A: current feature/supplier-fine-tune branch.

## Changes
- Move staff ground support from (125,612) to (160,612) on the fixed 1280x720 canvas. Same 0.9 scale. Apply a single +35px X translation to actor and all attached hand/head/foot/flight-origin coordinates. No edits to 16 authored frames, hand overlays, or action/release/catch timing.
- Keep the G01-R02 desk geometry. The original R17 body is already timber; suppress the decorative scroll in this QA candidate. The top source has a baked blue triangle. Project the clean original tabletop wood into the same tabletop quadrilateral. Use original side/front wood, original water bottles at existing positions, and original two spare slots. No new AI artwork or game background.
- R01, R17 and neutral scene selectors retained. Default R02 wood/right-shift candidate.

## Open
Serve the repository root using python -m http.server 8000, then open this directory's index.html. Or run python export_standalone.py /tmp/SnackDash_SUP101_R02_QA.html from this directory and open offline. For PNG working copies add --png-masters (requires Pillow). Exact registered WebP cels and hand masks are archived, not the native generation sheets; the latter are retained in the original conversation review bundle.

## Verification and limits
Original 52 embedded asset strings, all actor registration/timing data and all 32 cel/mask Git blob identities match R01. Browser smoke: both characters, frame navigation, all seven props and none, guides, masks, occlusion, 2x single action completion, no JS errors. Estimated sole-anchor minimum road clearance at +35px: female 41.86px, male 46.36px. This is not a full silhouette collision test. Existing R01 hand masks are provisional, static receiver and trajectory are QA-only, no actual gameplay/score/animation transition/real-device performance testing. Wood material and position require visual review. No Inferno desk elevation adjustment or new action. No production code or pack is changed; this is an isolated review checkpoint.
