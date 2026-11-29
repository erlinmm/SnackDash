# Supplier fine-tune — review checkpoint R01

2026-11-29 · branch `feature/supplier-fine-tune` · baseline `80716d7b556d47bbeee53396ca814f460e8db211` (R17, same as the original `feature/runner-illustrated-animation` at branching).

**Scope: review and handoff only.** No production code, runtime manifest, playable assets, game rules, runner animations or build pipeline are changed. The files under `assets/previews/supplier-fine-tune/` are evidence/reference material, NOT approved game assets. Do not wire them into a pack.

## Read first

- [Current animation requirements and approvals](Animation_Requirements_R02.md): the user's latest seven-step choreography and costume decisions. **These supersede conflicting earlier choreography, costume order and poses in the R01 Art Brief or generated concept boards.**
- [Original Art Brief R01](SnackDash_Supplier_Fine_Tune_Art_Brief_R01.md): byte-exact historical brief; consult the newer requirements before implementation.
- [G01 geometry review parameters](G01_R02_Review_Parameters.json): measured/estimated source corners, candidate corners, anchors, soles, slots, per-mode registration and screenshot comparisons.
- [Visual review index](../../assets/previews/supplier-fine-tune/README.md): links to the R01 tool, R02 actual-game screenshots and review page, approved costume direction, original source sprites and candidate reference material.

## Checkpoint status

| Item | State |
| --- | --- |
| Source diagnosis / original art brief | Recorded |
| G01-R01 preliminary geometry tool | Archived; superseded by R02 for real-scene evidence |
| G01-R02 calibration | Static candidate, not final runtime geometry |
| R02 male/female × Normal/Fever/Inferno comparison | 12 screenshots, from the R17 renderer and locally modified candidate; the previously reported x >= 420 comparison was identical |
| Inferno costumes | The user's approved visual direction is the supplied A01-R02 costume board for both characters; poses, table, other scene elements and sequence labels on that board are not approved |
| Six R17 reference sprites and registration metadata | Extracted reference, not new artwork |
| Six new high-resolution static character masters | Incomplete; none accepted as a production master |
| Normal female 384×512 candidate | Low-resolution extracted frame, review only, not approved |
| New animations | Not approved or ready for integration |
| Dynamic occlusion, grip/release, contacts, lighting and mobile touch / performance | Not accepted; still to verify |

## G01-R02 findings and limitations

Original tabletop appears to have reverse perspective: sampled far / near widths approximately 200 / 162 logical px. Candidate 150 / 177 px. Sampled right-rear base corner clearance from the road boundary changed from approximately -48 px to +15 px. These are image-space estimates, not a surveyed 3D camera. Candidate nominal staff frame height 400 px (was 430), ground support (125,612), tabletop support (108,540). The two spare slots remain unchanged. See the full parameter JSON. Male Inferno sole centres are inside the candidate tabletop but shoe edges still overhang. Female Inferno source pose is relatively short, diminishing the elevation effect. Do not shrink the character simply to hide contact errors.

R02 captures are static game QA renders; no dynamic climb/kick/descent, touch regression or real-device performance validation has been completed. Lighting and costume refinement were not included.

## Resume work

First lock six genuine high-resolution, transparent, single-character static masters and verify proportions in the same camera. Then follow the seven stages **in order** in the latest animation requirements. Use independent character, desk, prop, occlusion and shadow layers. Validate keyframes and transitions with registered contact points before compiling a runtime atlas. Do not treat generated concept GIFs or review boards as production frames. Any further repository changes require user confirmation of branch choice.
