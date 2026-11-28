# Blue R06 illustrated locomotion — accepted QA checkpoint

User approval recorded 2026-11-28: straight running, left/right lane change, compatible gait transitions, staff illustration style, oversized printed bib and natural arm occlusion, Tokyo Z route, compact bubble and enhanced lift + enhanced forward rhythm. This freezes the **standalone QA reference**, not a gameplay release. Do not replace approved art when adding supply reactions.

## Assets

`assets/source/global/athletes/blue/illustrated/r06/manifest.json` holds 24 full-body cels at 258×334, 24 per-frame alpha print masks, root/shirtPrint coordinates, laneProgress and prior review rectangles, timing, per-file Git blob IDs, and provenance. All 48 original embedded WebP/PNG files were extracted without resampling or re-encoding from the accepted R06 HTML. Artwork is R04; R06 changes motion, not art. No numbers are baked into the art. The soft alpha masks intentionally retain their original maxima (253 or 254). No new in-between frames are implied.

- BLUE-401: F01–F08, 700 ms loop.
- BLUE-402: L01–L08, 800 ms one-shot.
- BLUE-403: R01–R08, 800 ms one-shot.
- BLUE-404: compatible-phase entry/exit transitions. Zero-based entry left 0/right 4; exit left 1/right 5. A single entry variant per direction, QA may wait up to seven running samples (612.5 ms).
- BLUE-405: far-to-near Z test, six adjacent-lane transitions, original Tokyo environment_plate.webp and scene.json; no generated background.
- R05B bubble: 12 CSS px digit height, 8/3 px horizontal padding, 2 px vertical padding, same glyph aspect/weight as bib, 150 ms fade once unoccluded printed digit height reaches bubble digit height. Keep the threshold independent of transient arm occlusion. Numbers 2–999 in this QA only; no change to game math.
- R06: default lift multiplier 1.7 and pace multiplier 1.5 (both Enhanced, approved). Running flight envelope has two windows per cycle; turning clips have their own lift. Integrated forward velocity preserves monotonic travel and end time. Scale changes uniformly with original perspective, not horizontal stretching. Ground shadow remains on road.
- Bib uses fixed shirt-local print boxes 29×38, 42×38, 46×38 for one/two/three digits, respectively, with measured ultra-bold glyph ink fit, angle/position from shirtPrint and actual alpha mask; hands may obscure text.

## Reproduce

From repo root: `python -m http.server 8000`; open `http://localhost:8000/tools/blue-animation/r06/`. The review page uses the exact registered binary files and embeds their manifest metadata. It tries the local approved environment plate first, falls back to the repository raw URL, and retains manual WebP import. It checks Git blob SHA-1 and 1280×720. Both Enhanced controls are now selected by default; all other accepted drawing and motion functions are retained.

To produce a portable single HTML, use `python tools/blue-animation/r06/export_standalone.py /tmp/blue-r06.html`. This embeds the same 48 assets and the repository environment plate. No external download is required for that exported build. The QA requires a modern browser supporting Canvas, WebP and Web Crypto.

## Verification and remaining work

User visually accepted the original R06 page with both Enhanced controls manually selected. Archive verification: 48 image/mask files decode to the original 258×334 RGBA canvas; Git object IDs match the source bytes. The packaging revision (relative paths, local background preference, Enhanced defaults) must not be described as separately visually approved until actually tested. This is not a runtime integration, traffic safety test, or production atlas. No gameplay engine, math, traffic, build, existing actor catalogs or other runners changed.

Next: BLUE-412 / BLUE-413 reach and normal successful catch, with body/gaze/hand synchronization to supply contact. Later miss, faster running, Fever and Inferno. Reuse accepted cels/print mask logic and keep the full-body animation method.
