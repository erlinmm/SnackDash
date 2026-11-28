# SnackDash V2 asset library

The illustrated default pack is [tokyo-demo](cities/tokyo-demo/pack.json), still in review. [catalog.json](catalog.json) indexes the active library and preserves the game city order. [Migration details](../docs/asset-library-migration.md).

| Location | Responsibility |
|---|---|
| source/global/ | Reusable athlete definitions, animations, supplies, station components, HUD, gameplay FX, audio and design standards |
| source/cities/tokyo/ | City landscape, camera, staff, crowd, themed FX and city UI |
| cities/ | Runtime configuration and pack entry points; tokyo and qa-london are technical-only |
| exports/ | Generated exports policy; current compiler packs pages directly into dist/HTML |
| previews/ | Historical visual evidence, unchanged |
| references/ | Artistic references, casting briefs and explicitly historical indexes |

The compiler combines shared athlete catalog entries and explicit global/city resource and clip parts into the existing schema-2 runtime manifest. No asset is approved by relocation. Retained source-only atlases are authoritative; mixed pages are shared compilation inputs, not duplicate copies. See [source/README.md](source/README.md).

The historical design catalog and authoring records are archived in references/historical/. Old preview links refer to their original snapshot at 6e780d5120b7b2f92a4e367a68bdb5bab869fbe7. Technical fixture assets remain isolated under tests/fixtures/landscape/rejected-tokyo/. Do not use them in illustrated packs.
