# Supplier animation direction — user requirements (R02)

## Latest user-approved scope

Preserve the intended aid-station design: composition, camera, desk and gameplay. Correct alignment, perspective, relative scale, image detail and scene lighting. Make Inferno clothing substantially more ornate. Keep the existing distinct Normal, Fever and Inferno costumes. Use the actual R17 reference for Normal/Fever identity and the [user-approved Inferno costume board](../../assets/previews/supplier-fine-tune/a01/approved_inferno_costume_direction.webp) for Inferno clothing. The board is costume direction only: its actions, generated desk, camera and scenes were **not** approved as game geometry or animation. The separate earlier full-body Inferno images are supporting costume references, not approved poses or production sprites.

## Required seven stages, in the user's order

The following is the user's choreography, retained in Chinese to preserve intent:

1. Normal 状态下发补给，神色真诚，动作 professional，双手递出补给。
2. 进入 Fever 状态换装，接续 Fever 状态下发补给。
3. Fever 状态下抛补给，神色兴奋，动作张扬。人物站立时可以看到胸腹部，左肩在前，左手曲臂握拳蓄势，右手拿补给准备抛掷，抛掷出去时腰部带动手臂旋转，显露华服背后的图样。
4. 从 Fever 状态下退出，换装成 Normal 状态的服装，接续 Normal 状态下发补给。
5. 进入 Inferno 状态时爬上补给台，把台上的瓶装水踢掉，然后换装，接续 Inferno 状态下发补给。
6. Inferno 状态中，站在补给台上抛补给，神色嚣张，动作夸张，极度销魂。人物站立时可以看到胸腹部，挺胸抬头，左脚和左肩在前。双臂轻微张开，右手持补给物，抛掷时身体旋转，带动右手抛出补给品，并呈现出庆典服装背后的图样。
7. Inferno 状态结束时，从补给台上下来，换成 Normal 状态装扮，再重新把瓶装水码回桌子上，接续 Normal 状态下发补给。

**注意人物和补给台的镜头前后遮挡关系和朝向。**

Work on each numbered stage individually, for both genders, before moving to the next. The sequence is not an instruction to generate a single mixed-mode spritesheet.

## Critical choreography correction

Fever → Inferno is now **climb in Fever costume → kick bottles off → change into Inferno costume → elevated throwing**. This intentionally supersedes both the original R17 transition scheduling and the earlier Art Brief's change-before-climb order. At Inferno → Normal, **descend in Inferno costume → change into Normal → place bottles back → Normal service**. The implementation must eventually update the choreography with the existing gameplay markers kept meaningful; no such code change is made in this checkpoint.

## Costume locks and art references

| Mode | Female | Male |
| --- | --- | --- |
| Normal | R17 blue/white cap, brown ponytail, white undershirt, blue short happi/work outfit, shorts and sneakers. | R17 plain white festival headband, blue short happi with white festival motif and checkerboard trim, white short trousers, tabi and sandals. No Inferno gold ornamentation. |
| Fever | R17 pink sakura yukata, hair flowers, obi; festival throwing posture. | R17 pink sakura happi, white/pink headband, white trousers; festival throwing posture. |
| Inferno | Approved ornate purple/gold long kimono, floral hair ornaments, gold fireworks/obi; keep legs covered by robe as required by the original playbook. | Approved deep blue/gold ornate fireworks festival coat, headband and obi, same luxury tier as female. Preserve existing identity; back pattern must read on the rotation. |

The ready-pose orientation changes explicitly requested for Fever/Inferno supersede earlier idle-side/rear-facing pose references. Retain the game camera and facing toward the right-hand race road. The body twists to reveal the back pattern during the throw; do not lock the entire action to the rear view.

## Production gates

1. Six static masters first: native high-resolution (candidate 768–1024 px class canvas, selected based on actual footprint), full-body single figure, consistent proportions, transparent pixels verified; no desk, prop, baked shadow, UI, effects, captions, multi-panel sheet or GIF masquerading as master. Female Inferno costume direction approved, previous pose not accepted. Both costumes on the supplied board are approved direction; no individual new production master accepted.
2. For each stage, create individual key poses, then intermediate cels. Maintain consistent face, anatomy, clothing motifs, silhouette and common registration. Preserve grip and release semantics and actual physical object; prop remains separate so supplies can be swapped. Allow separate finger/prop occlusion where needed.
3. Register root, head, hands, grip/release, left/right foot or concealed support, and appropriate prop/desk contact. Use same fixed camera, independent desk layers and correct depth before/during/after climbs. Verify both shoes/supports and clothing against the tabletop; no clipping, floating, teleporting or false occlusion. For concealed female legs, use internal registration and robe hem/support contact. Validate original water bottle movement and ordered restoration. Keep exactly two UI spare slots and a single-number hand bubble.
4. Validate each animation and every transition, both genders and three mode backgrounds, in the original renderer; review clear front-to-back occlusion, posture, costume and prop continuity, lighting and floor/table shadows. Check correct interaction targets on mobile. No production integration until review approval and explicit branch confirmation.

## Current stage

A01 static master preparation. Six extracted R17 references are available. The accepted concept board governs costume direction; the low-res candidate and earlier pose concepts are review-only. No new final static master or animation has passed production checks. Discard failed animation GIFs/whole-page concept output as production material.
