# Tokyo runner animation pilot — review only

Base: `a421fd953181eec213bd5847f31b1729a0ca6467`. Open the default illustrated Tokyo build and choose **Runner animation pilot · Tokyo**. The review race uses ordinary rules, Race 10, seed `0x53a7` and an eight-runner repeating roster with two Blue and two Sakura Visor appearances. Review results are nonpersistent. Normal entry keeps the original roster selection.

The editable pose source is `src/landscape/runner-pilot.js`. Original atlas head and costume pieces are composited with separately authored 8-pose straight, left and right gaits and registered action upper layers. Full-body gait canvases are cached; action layers are bounded. The source includes per-pose soles, bib, torso, hand and forehead registration. The original atlas remains the fallback for static QA and the other twenty appearances. The new animation is a hybrid illustration prototype, not a final hand-painted production asset.

Use `python scripts/build.py --zip` for the default build. For visual review without presentation effects, set `SnackDashDebug.getGame().pilotHideFeedback=true` in the browser console after starting the review race. No changes to scoring or boost thresholds. Do not merge or release before review.
