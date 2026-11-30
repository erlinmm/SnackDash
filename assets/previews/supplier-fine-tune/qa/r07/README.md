# Supplier QA R07 — Female head registration and accepted male SUP-202

Review-only checkpoint on `feature/supplier-fine-tune`. The previous R04 QA is unchanged at `../r03/`. This directory reproduces the latest offline reviewer exactly, using independent registered image files. No production pack or runtime code is changed.

## User approval / scope

Male N/T/F/E visual review approved. Male images and metadata are byte-identical to the preceding SUP-202 R01 integrated reviewer. Female N/F and T01/T02/T05/T07 are unchanged from the preceding R06 reviewer. Only female T03/T04/T06/T08 were locally corrected, using conservative uniform head-region scale factors 0.94, 0.93, 0.96, 0.94, neck-pivoted with a smooth transition; the lower-body pixels (including all visible pixels and alpha below the documented cutoff) and foot/waist/neck anchors remain fixed. No new illustration, global rescale, or timing change. Original R06 images for those four frames are retained under `assets/before/`. The 512x512 source registration and original R06 display transforms are retained. The new female art requires visual approval; not claimed to be anatomically identical. Female E is still absent.

Open from the repo root with `python -m http.server 8000`, then visit `http://localhost:8000/assets/previews/supplier-fine-tune/qa/r07/index.html`. Or run `python assets/previews/supplier-fine-tune/qa/r07/export_standalone.py /tmp/SnackDash_Supplier_QA_R07.html`. All files are image and data fixtures for review; the original gameplay assets remain intact.

## Checks

Local standalone Chromium test: all 19 available sex/scenario combinations, 419 frame/hold states, all four before/after comparisons against N01/F01/T07, head/full views, background and guides, props and playback passed without JS errors. The same source HTML and exact asset blob bytes are used by this repository page. The test was of the local standalone page, not an end-to-end game integration. See `registration.json` for per-frame transformations and hashes. Existing differences in costume, stance seams and approximate grip masks are not addressed by this narrowly scoped patch.
