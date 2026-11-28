# Asset library ownership and migration

Base commit: dede222b4874d9d0115c382efe4f16c5fd46de50. Migration only: no intentional change to art, timing, score, geometry, runner roster or gestures. The illustrated pack remains review-only. The 13 original illustrated bases and 9 derived variants are identified individually in the athlete metadata; nationality is deliberately unspecified because gameplay reaction identity is independent of appearance.

## Active architecture
- assets/source/global/athletes/: ordered catalog; 22 stable-ID definitions, per-athlete master resource mappings and animation clips; shared retained atlases, provenance and the existing procedural runner animation template.
- global/supplies/: seven supply types, shared retained supply page and existing role definitions. Gel SVG masters and raster derivatives are retained. City-specific supplies can be added independently.
- global/station/, global/hud/, global/fx/, global/audio/, global/design/style/: reusable definitions and existing masters. Generic SVG FX contain stars, rings, dashed trails and miss clouds; city ambient artwork is kept separate.
- assets/source/cities/tokyo/: city.json; landscape mode plates, layered masters and city-specific camera; staff by gender and mode; crowd; Tokyo festival FX; city UI.
- Mixed WebP atlas pages stay intact in shared_atlases/ directories with ownership indexes. Original city/athlete resource IDs refer to their specific rectangles. No atlas pixels are re-encoded.
- assets/cities/tokyo-demo/: runtime entry, scene/world/HUD/audio/FX bindings and transitions. Technical packs tokyo and qa-london retain isolated fixture dependencies and their own HUD configuration.
- assets/references/historical/: non-runtime historical indexes, disabled generator and older design catalog. Previews retain original historical paths. No new source artwork is created by the migration.
- assets/exports/: generated-output policy; the existing compiler writes generated pages into dist/ HTML rather than tracking redundant binaries.

The normal and shared empty environment plate had the same Git blob; they now share the normal source path. Tokyo-specific camera traces remain in Tokyo landscape/shared/camera, while reference-derived reusable character ratios and palette guidance are global design/style. Mode-specific Tokyo HUD titles remain city-owned; generic logo, panel, button, slot and bubble are shared. The original source paths are indexed in assets/references/asset_migration_map.json. Historical review text may still mention old paths intentionally.

## Build and validation
`python scripts/build.py --zip`; `python scripts/check_build.py`; `node --test tests/test_math.cjs tests/test_i18n.cjs tests/test_reactions.cjs tests/test_animation.cjs`; `python -m unittest discover -s tests -p 'test_*.py'`. For technical packs use `python scripts/build_tokyo.py --zip` and `python scripts/build_city.py --city qa-london --zip`, followed by the existing landscape/technical smoke tests. The normal illustrated smoke and portrait/PWA checks remain applicable. To verify a pure migration against a prior compiled HTML: `python scripts/compare_asset_builds.py before.html after.html`; it compares compiled image bytes, sprite registrations, sound bytes, source hashes, clips, actors, runtime settings and manifest excluding path-only provenance and the new shared module pointer.

## Add or improve an athlete
Add a snake_case folder under global/athletes; add athlete.json, master/resources.json and animations/clips.json using stable runtime IDs and the original schema-2 frame format. Append its definition to catalog.json only when it should enter the cast. Use actual artwork and metadata; do not assign nationality based on appearance. To replace animation, update its master/clip definitions and provenance, preserving IDs and anchors. Rebuild every pack that references the catalog. The Blue and Sakura Visor animation module is now an explicit shared dependency, not a Tokyo artwork path. The Tokyo review button remains Tokyo-only.

## Add a city (example: London)
Create assets/source/cities/london with a city.json and real landscape, staff, crowd, city FX and city UI assets. Do not copy Tokyo backgrounds or technical QA art. Create assets/cities/london-illustrated/pack.json with id london-illustrated, raceCityId london, reviewStatus review, its own scene/world/bindings/transitions/HUD/audio/FX/UI, global athleteLibrary pointing to ../../source/global/athletes/catalog.json, and explicit resources/clips parts listing shared supplies/station/HUD/FX and London parts. Reuse shared supplies/sounds or include new disjoint declarations when needed. Set the same schema version, use existing build_city.py --city london-illustrated, run validator and review on device. Existing game city order is not changed; register the pack in assets/catalog.json. Do not publish until approval gates pass.

## Review
Keep artRevision, provenance and reviewFallback in metadata; moving a file never grants approval. A city-specific supply or FX must use its own ID and city resource mapping; an existing generic one should be referenced directly. Preserve source masters, independent layers, localized text and dynamic numbers. Keep review evidence separate in assets/previews.
