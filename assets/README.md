# SnackDash V2 asset library

The standard illustrated landscape build uses [cities/tokyo-demo/pack.json](cities/tokyo-demo/pack.json). That pack is self-contained and declares the actual runtime artwork, scene, animation, UI and audio. Its review status remains unchanged; it is not production-approved art.

| Path | Role |
|---|---|
| `cities/tokyo-demo/` | Current illustrated pack entry point |
| `source/demo-v2/tokyo/` | Current illustrated atlases and configuration |
| `source/approved-rebuild-r03/` | Retained background plates and editable masters |
| `source/fx/tokyo/`, `source/audio/` | Current shared effects and audio, with retained authoring material |
| `cities/tokyo/`, `cities/qa-london/` | Technical regression packs; not approved artwork |
| `../tests/fixtures/landscape/rejected-tokyo/` | Isolated historical artwork required by the technical packs |
| `previews/` | Historical art-review evidence, preserved unchanged |
| `references/` | Approved visual references and provenance, preserved unchanged |

The [original design catalog](catalog.json) is historical, not a runtime inventory. The original review source and removed artwork remain inspectable at the [pre-cleanup commit](https://github.com/erlinmm/SnackDash/tree/6e780d5120b7b2f92a4e367a68bdb5bab869fbe7). In particular, relative links in the unchanged preview documents may refer to removed historical assets; use the [original preview tree](https://github.com/erlinmm/SnackDash/tree/6e780d5120b7b2f92a4e367a68bdb5bab869fbe7/assets/previews) to browse them with their original dependencies intact.

Do not use old technical fixture artwork in new illustrated city packs. Preserve current independent layers, physical supplies, separate localized/dynamic number rendering, and the release approval gate.
