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
