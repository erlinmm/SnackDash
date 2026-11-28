# Authoritative artwork

Use global/ for reusable assets and cities/<city_id>/ for city-owned assets. Each athlete has an immutable runtime ID, an athlete.json definition, master/resources.json referencing authoritative retained artwork, and animations/clips.json containing frame order, timing, mode variants and anchors. The ordered global/athletes/catalog.json defines the cast. Folder names use snake_case; original runtime IDs remain unchanged. Nationality and native-language reactions are chosen independently from appearance.

Some original artwork is only available as retained WebP atlas pages. Keep those pages intact. global/shared_atlases/ and cities/tokyo/shared_atlases/ contain mixed-owner input pages, indexed by ownership.json; individual resource definitions express their logical owner. Do not copy or crop pages simply to change ownership. Generated pages are emitted by scripts/scene_assets.py in the build, not committed as additional source files.

Use the runtime pack in assets/cities/<pack_id>/pack.json. References and historical review material are not live asset definitions. The only previously retained generator was deliberately disabled; its historical source is archived under references/historical/step01_04/ and must not recreate the superseded source tree.

See [../README.md](../README.md) and [the migration guide](../../docs/asset-library-migration.md).
