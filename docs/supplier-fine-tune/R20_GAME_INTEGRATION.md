# R20 — final supplier and traffic integration

R20 is the latest local playable build supplied in the project (SnackDash_R20_Close_Bubble_Game.html). R15 approved supplier cel artwork and final transforms remain unchanged. This commit restores the native source assets and incorporates R16–R20 runtime/configuration revisions from that exact build. The normal build target is tokyo-integration; the pack remains a review/playtest, not a production release.

## Supplier
- N/T/F/E/C/I/D registered cels for both identities; lossless original atlas bytes.
- Wooden table, independent bottle/hand masks and transformed item anchors.
- Held maximum item dimensions: Normal 34, Fever 32, Inferno 26 logical px, with 4 px edge padding; receiver/flight perspective remains separate.
- Inferno entry: climb, kick bottles offscreen, then 850 ms costume change. Decorative bottles stay hidden throughout Inferno.
- Exit: shorter E costume animation, no extra crouching or dedicated three-pickup sequence. Three bottles move home simultaneously during the last E cel (115 ms), with a single bottle.sweep cue. Female E 700 ms, male E 590 ms.
- Current logical throw recovery/hit timing and scoring remain unchanged. Latest valid target tap may be queued during supplier choreography.

## Runner callouts and traffic
- 1,500 ms readable hold; 600 ms fade-out; full 0–180 degree upper arc; 240 ms slide; 4 px desired head gap, 8 px maximum. Actual registered head bounds are stored as city pack patches for 128 runner frame uses. The original runner sprites remain unchanged.
- Entry guard accounts for callouts with 8 px buffer and 220 ms lookahead. Entry interval remains 800 ms; lane policy increases improvement threshold and settle duration to 1,700 ms, with two run cycles.
- Space conflicts may hide a bubble briefly rather than move it far away.

## Build and verification
Native assets, animation metadata, scene/transition data and runtime scripts are the source of truth; run `python scripts/build.py --zip`. Superseded standalone builds are not committed as duplicate binaries. Source review does not imply device performance certification.
