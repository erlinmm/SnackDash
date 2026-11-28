# Debug runner animation review

Open Debug mode → Runner selection. Click a portrait/name (not the checkbox) to open the athlete's animation review. Play all cycles through every listed sequence. Selecting a sequence switches to single-sequence looping. Pause, seek or step frame boundaries; choose 0.25×, 0.5×, 1×, 2× and large/gameplay/far preview size. Copy QA reference includes athlete ID, sequence number, sample frame, pilot stage where relevant, time, source and build revision. Closing returns to the unchanged roster selection. No game instance is started.

Stable numbers (not dependent on roster order):
- 001 / 002 / 003: forward / left / right pilot gait loops.
- 004 / 005: left / right lane transition preview using the existing pilot easing and direction threshold at a nominal 60 Hz. This is an isolated adjacent-lane review, not a full traffic simulation.
- 011–015: forward reach, normal catch, Fever catch, Inferno catch, miss. 021–025 left, 031–035 right.
- 101–108: Normal run, receive supply, thanks, pain, surprise, disappointment, cheer, selected. 201–208 Fever, 301–308 Inferno. If a binding has distinct alternative clip references, a deterministic suffix identifies each variant.
- Each reference is qualified by athlete ID, e.g. blue/002, pink/101. Existing IDs are not recycled when inserting more sequences. Keep source/build revision with feedback.

Pilot characters show 20 live-pilot sequences and 24 retained atlas sequences (44 total). Other characters in the present Tokyo-demo pack show 24 atlas sequences. Atlas fallback is labelled separately for upgraded runners; it is not the active gameplay art. Reach has no standalone duration in the game, so its QA hold is 450 ms. Run loops are shown twice per playlist entry; reactions are isolated and repeat only in single mode. A lane transition preview samples the real pilot lane helper and existing gait cutoff, with 200 ms before and 400 ms after the 800 ms lane move. The preview does not hide missing art by generating replacement frames. New baked artwork is not included in this change.

Run \`node --test tests/test_runner_review.cjs\` and \`python tests/demov2_smoke.py\` in a checkout with the project dependencies. No release or main2 merge is requested.

## City lighting and transitions (R10)

The background selector loads the actual street sprite from the compiled city pack in Normal, Fever or Inferno; Neutral is available for silhouette comparison. Cast/contact/off controls use the same shadow engine as gameplay. QA references include city, lighting, background, shadow setting and the active segment. Additional T- sequences automatically prepend the registered run and follow each action's declared next clip (e.g. run -> receive -> thanks -> run). The pilot lane sequences retain their existing full 200 + 800 + 400 ms trajectory; all new actions registered in the pilot or atlas are included in entry/exit tests with stable IDs. Missing entry/exit registrations are errors, not silently skipped. Transitions expose the actual authored frames; no fabricated in-between cels. Candidate illustrated R06/R09 material is tested in the separate tools/blue-animation/r09 review and has not been substituted for gameplay art.

Runtime shadows are drawn as a separate road-clipped layer behind all runners. Pilot composite layers and atlas frame alpha use the same cached projection. Registered ground is separate from the game jump offset; historical atlas frames use the city perspective's bib-to-foot calibration. Each mode changes the shadow profile over 300 ms. Physical appearance, foot registration and device performance still require browser review.

Pilot review metadata declares successful supply entry as reach (run -> reach -> catch/Fever/Inferno -> run), while a miss proceeds directly from run. Future pilot actions may declare an entry and exit; otherwise run is the default. Atlas clips may declare reviewEntry and their existing next action. Chain stepping uses the continuous gait clock rather than resetting at each action.
