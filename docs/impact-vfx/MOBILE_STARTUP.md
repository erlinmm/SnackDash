# Impact VFX: mobile startup

The 40.9 MB V1 offline file put all Base64 image/audio strings in one executable JS object. Mobile screenshot showed the static menu but no races/languages, indicating initialization had not completed. Root cause on Android Brave content:// is not reproduced yet.

Changes:
- Executable metadata and game UI appear before inert per-asset payload blocks. Menu selection/language setup does not wait for image decoding.
- Images load with two workers, UI yields between pages, portraits/normal gameplay prioritized. All race pages must be ready before starting (Fever/Inferno can be reached quickly). No art or math changes. The total game payload is intentionally unchanged apart from the container and code.
- Startup progress, error message, timeout hints and retry; no silent enabled start button before readiness.
- Lab packs only its three street images and chosen athlete action cels. Repacked losslessly with pixel/registration comparison against the game. Same VFX engine.
- Existing build verification reads both legacy and split offline containers.
- Regression checks: desktop and mobile-view Chromium file://; delayed real image decode, menu-first ordering, bounded concurrency, intentional bad image and visible retry. This does not reproduce Android's content provider or actual low-memory device.
