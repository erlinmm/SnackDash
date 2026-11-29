# Supplier fine-tune visual checkpoint (review only)

Baseline: R17 commit `80716d7b556d47bbeee53396ca814f460e8db211`. These files are NOT part of the runtime asset pack. See [current requirements and approvals](../../../docs/supplier-fine-tune/Animation_Requirements_R02.md).

## G01 geometry

- [R01 preliminary interactive geometry tool](g01/geometry_review_r01.html) — historical; uses imported asset data or schematic.
- [R02 real-scene review](g01/actual_scene_review_r02.html) — download/clone this directory with its screenshots and open locally; switch gender/mode and enable guides.
- [Six-state comparison contact sheet](g01/six_state_comparison_r02.jpg) — original image.
- [R02 parameters](../../../docs/supplier-fine-tune/G01_R02_Review_Parameters.json).
- The 12 WebP screenshots in `g01/screenshots/` are the exact bytes embedded in the earlier standalone review. They are static renders, not generated scene illustrations. The full standalone HTML was too large for one connector upload; the page now references these local files. Run `python g01/export_standalone.py` from this folder to reconstruct the exact original single-file review; the script checks its original SHA-256. The original status caption in the page reflects the date of capture.
- R02 is an unapproved calibration candidate. Shoe-edge overhang, relative heights, transitions, lighting and touch regression remain open.

## A01 costume and static master preparation

- [Approved Inferno costume direction for both genders](a01/approved_inferno_costume_direction.webp). User approved the clothing design on this board, not the illustrated poses, action sequence, camera or desk. Original PNG converted to lossless WebP, with exact RGBA pixel equality verified (1536×1024). Source PNG SHA-256: `7db7e60ee4b3a2a021c123d0bc5cc2e1a01bf8b6db98a18f635a0698cb561b7b`. WebP SHA-256: `0a41d0dfdd1253e72876567d7758c905633897074991e166e15f8a2b783b836a`.
- [Female earlier costume reference](a01/female_inferno_costume_design_reference_not_pose.png): approved clothing concept only; pose rejected.
- [Male earlier standalone costume reference](a01/male_inferno_costume_design_reference_not_pose.png): supporting, not approved as final pose or as replacement for the accepted board.
- [Original six R17 costume reference sheet](a01/originals/R17_six_costume_reference.jpg). Six individual original registered sprites are included in the same directory, together with [frame/anchor metadata](a01/originals/source_reference_registration.json). They are extracted reference sprites, not newly drawn masters.
- [Female Normal low-resolution candidate](a01/candidates/female_normal_idle_candidate_native_384x512.png) and [comparison](a01/candidates/female_normal_initial_comparison.jpg): native 384×512 extracted GIF frame with binary alpha. Review-only; not sufficient as a production high-resolution master.
- [Historical static-master status](a01/originals/master_status.json) and [extraction README](a01/originals/README.txt) are preserved as originally written. The [current checkpoint](../../../docs/supplier-fine-tune/README.md) supersedes outdated status wording.

No rejected multi-frame GIFs or generated whole-scene mockups are included as production assets. Six new static masters, seven stages of animation, precise registration and dynamic game integration remain unfinished.
