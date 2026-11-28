# Snack Dash! 🏃🍌

## main2 — standard Landscape V2 build

The default build is now the illustrated Tokyo Demo V2 asset-driven game.
It embeds the current renderer, HUD, actor animations, scene objects, FX,
audio and compiled atlases from `assets/cities/tokyo-demo/pack.json`.
The playable illustrated scope is **Tokyo's ten races**. The canonical
100-race / ten-city rules and legacy portrait implementation are retained;
other illustrated city packs are not complete.

```bash
python3 -m pip install -r scripts/requirements-landscape.txt
python3 scripts/build.py --zip
python3 scripts/check_build.py
```

Open `dist/Snack_Dash.html` in a browser in landscape orientation. The ZIP
`dist/Snack_Dash_HTML.zip` contains the exact same standalone HTML. The built
game requires no server, build dependencies or internet connection to play.
Build-time dependencies are required for asset compilation.

For the original portrait regression target (all 100 races), run
`python3 scripts/build.py --legacy --zip`. It writes to
`dist/legacy/`, never overwriting the standard landscape build by default.
Use `scripts/build_city.py --city <pack>` for other explicit pack builds.

## Source layout

- `src/js/` — canonical maths, gameplay, progress, localization and reactions.
- `src/landscape/` — asset-driven renderer, animation, HUD, audio and presentation.
- `assets/cities/tokyo-demo/pack.json` — illustrated pack entry point.
- `assets/source/global/` — shared athlete and gameplay assets; `assets/source/cities/tokyo/` — city-owned art. Runtime configuration lives in `assets/cities/tokyo-demo/`.
- `scripts/scene_assets.py`, `scripts/build_city.py` — validation and compilation.
- `scripts/build.py` — standard build entry point; explicit legacy option.
- `scripts/build_pwa.py` — installable PWA from the tested offline HTML.
- `tests/demov2_smoke.py` — illustrated game acceptance; `tests/smoke.py` — portrait regression.

See [asset contract](docs/landscape-asset-contract.md) and [Demo V2 notes](docs/demov2.md).

## Artwork and historical reviews

The illustrated pack is independent of the rejected technical pack. Technical regression assets are isolated under `tests/fixtures/landscape/rejected-tokyo/`. The historical design boards in [assets/previews](assets/previews/) are preserved byte-for-byte, including their original documentation. For older relative source links that no longer resolve on main2, use the [pre-cleanup repository snapshot](https://github.com/erlinmm/SnackDash/tree/6e780d5120b7b2f92a4e367a68bdb5bab869fbe7) or its [preview directory](https://github.com/erlinmm/SnackDash/tree/6e780d5120b7b2f92a4e367a68bdb5bab869fbe7/assets/previews). See [the asset library](assets/README.md) for the current structure.

## Asset compiler: preserve source WebP atlases

The standard build embeds eligible existing WebP sprite sheets once per content
hash and references their original cropped regions. SVG effects and crops
that need safe transparent padding are compiled into compact lossless WebP
pages. The runtime interface and editable asset manifests are unchanged.

`python scripts/check_build.py` checks every compiled sprite against its
source pixels and geometry, verifies original atlas hashes and audio, and
writes `dist/atlas-compiler-report.json` with actual artifact sizes and
estimated decoded RGBA memory. See the [asset contract](docs/landscape-asset-contract.md)
for the eligibility criteria, budgets and fallback behaviour.

## Test locally

```bash
node --test tests/test_math.cjs tests/test_i18n.cjs tests/test_reactions.cjs tests/test_animation.cjs
python3 -m unittest discover -s tests -p 'test_*.py'
python3 scripts/build.py --zip
python3 scripts/check_build.py
python3 scripts/build.py --legacy
python3 -m pip install playwright==1.58.0
python3 -m playwright install chromium
SNACKDASH_DEMO_HTML=dist/Snack_Dash.html python3 tests/demov2_smoke.py
python3 tests/smoke.py
python3 scripts/build_pwa.py dist/Snack_Dash.html site
python3 tests/pwa_smoke.py
python3 tests/pwa_update.py
```

## CI/CD and saved progress

On main2, the standard **Build and test** workflow runs on pushes and
manual dispatch, builds the illustrated pack, checks the ZIP/HTML and source
identity, tests actual gameplay and animations, then tests the landscape PWA.
The portrait regression runs against its own explicit build. The artifact
`SnackDash-HTML` contains the new standard HTML and ZIP. The demo-only
workflow is retained for its historical branch; it is not required for main2.

main2 does not automatically publish releases or deploy GitHub Pages.
The landscape artwork is still in review; `--release` requires an approved
pack and rejects unapproved resources. The main2 release workflow enforces
that gate. The separate main branch retains its existing build and deployment.

The standard main2 HTML uses exactly the existing `tokyo-demo` preview
storage namespace, `snackDashLandscape/tokyo-demo/`. Previously saved
landscape progress, language, practice history and staff preference are kept
on the same origin. The older portrait save keys are not overwritten or
automatically imported into the one-city preview. Debug games and static QA
fixtures remain nonpersistent. Browsers may isolate `file://` files by path;
a new downloaded filename need not inherit local-file storage. Installable
PWA updates preserve same-origin storage and do not interrupt an active race.

The sections below describe the retained canonical gameplay and portrait
implementation, not an assertion that all ten illustrated cities are ready.

## Gameplay data rules

- All hand and table supplies have a valid visible target.
- Fresh runner arrivals occur only from the top of the scene; lane changes and same-lane passing do not slow runners down.
- One recent multiplication relationship can be offered naturally and reviewed later; swaps are free.
- Winning any **9 of 10 races** in a city qualifies the next city for unlocking. On every entry to the level-selection screen (including startup), the game reconciles saved race stamps, unlocks the eligible city, and displays a postcard invitation from the new city's marathon organising committee. An invitation remains pending across restarts until acknowledged, and only appears once after acknowledgment.
- Basic/Medium/Upper bib distributions, supply probabilities, prime-factor restrictions, and 40/60/90/120-second race lengths remain configurable.

Data and progress are stored in browser local storage. Opening different `file://` locations may use separate browser storage namespaces, so an offline release file may not inherit earlier saved progress.
## Localization foundation (feature branch)

The built offline HTML embeds both i18n scripts before the game code. The initial
interface is **English**. The menu contains a language selector with a **partial
Simplified Chinese preview** to exercise switching; this is **not** a complete
Chinese translation. Any missing messages fall back to the original English text.
The selected locale is saved separately as `snackDashLocaleV1` (game progress
remains in `snackDashSaveV2`). No remote translation service is used.

To translate an additional string, add a stable key to the `en-GB` catalog in
`src/js/locales.js`, add localized values where available, then use
`window.GameI18n.t(key, {value})` for dynamic text or `data-i18n="key"` for
static text. `data-i18n-aria-label`, `data-i18n-title` and
`data-i18n-placeholder` cover accessible labels and attributes. For translated
scores use `window.GameI18n.formatNumber(value)`. Register a new language with
`GameI18n.registerLocale(code, strings, {label, dir})`, then expose it in the
language selector once the catalog is ready.

For real local festivals, store the official **native** name separately from the
player-facing explanation key. `GameI18n.activityLabel({nativeName,
nativeLocale, labelKey})` returns both without overwriting the native script.
The 20 festival names, graphics, broader UI, and further locale catalogs are
**not included** in this foundation task. See `docs/localization.md` for scope
and migration notes.

## Localized city selector and mobile instructions

City postcards, race tiles, the selected-city passport and city invitations
now resolve names, landmarks, country labels and descriptive text through the
current language catalog. The menu's **How to play** control opens a scrollable
dialog containing the translated three-step rules, including the exact existing
scoring formulas. English and Simplified Chinese are included in the offline
HTML; Chinese remains a partial preview for other game areas.

In the retained portrait build, there are no visible manual fullscreen controls. Starting a race still requests
fullscreen when supported, and returning to the city selector keeps that mode.
The legacy PWA portrait orientation and browser fullscreen portrait requests
are preserved. Browsers that cannot lock orientation remain playable.

## Runner multilingual reactions

Athletes now have individual nationality and native-language profiles that are
independent of their appearance and of the host city. Correct supplies trigger
native-language thanks or cheers; an incorrect **impact** triggers a native
pain reaction (for example, Japanese `痛い！`, Korean `아야!`, Swahili
`Aa!`). The Canvas bubble includes a small explanation in the selected player
language when needed. No runner claims pain if the player taps empty road.

The offline, dependency-free `src/js/reactions.js` module handles event packs,
athlete profiles, safe unsupported-language behavior and variation. Reaction
strings are kept outside scoring and scene physics. See
`docs/localization.md` for extension and source review requirements.

## Localization of system feedback

All visible system feedback (including Fever/Inferno changes, correct/incorrect
supplies, no-penalty cues, Canvas celebrations and PWA updates) is translated
through `src/js/locales.js`. English and Simplified Chinese catalogs have
matching keys and parameter names, with fallback for later partial locales.

The playable aid-station character is called **Staff** / **补给员**. Their
support task may succeed or be completed, but they do not win the marathon.
Athlete thanks/pain/cheers remain strictly in their own native-language words,
with no translated subtitles. The same applies to screen-reader announcements.
