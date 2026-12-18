# 首局观察 / First play

待开展，当前独立样本为零。空白行是招募计划。只在本机填写表格副本，不把记录提交到 GitHub。
Pending, no observations yet. Use a private local copy of m2-observations.csv. Keep filled sheets outside the repository.

## 分组与许可 / Sampling and consent

亲子（7–10 岁儿童操作，家长旁观）、青少年或年轻成人、中年、长者各 6 个独立单位，每组覆盖不同算术熟练度。取得本人同意，未成年人同时取得监护许可。随时可退出。匿名记录，不采集姓名、联系方式或影像。
Recruit six independent units per group (family, young, middle, older), varying arithmetic confidence. In families a child aged 7–10 plays while a parent observes. Obtain assent and guardian permission for minors, consent for adults. Stop on request. No identifying details or recordings.

## 主持 / Facilitation

“请按自己的想法试试这个游戏，可以随时停下来。” 不教操作。先用 M1，再用同一台竖屏设备和相同语言、全新本地存档试 M2。每次观察至首局结束后 30 秒，若未进入比赛则在两分钟后结束。最后问“你刚才怎样决定点谁？有没有哪一步和预想不同？”
“Try this game however you like. You can stop anytime.” Give no hints. Use M1 first, then M2 on the same portrait device with matching language and fresh isolated saves. Observe until 30 seconds after results or stop after two minutes if no race starts. Ask “How did you decide who to tap? Did anything behave differently than you expected?”

## 记录 / Coding

同一编号配对。observed 填 1 表示已观察，包括未打开的情况。五项填 1 表示独立完成，0 表示未完成，未知留空。帮助后完成另记。记录语言、设备类别、自评算术熟练度、从进入比赛至首次正确命中的秒数。
Pair by unit. Mark observed 1 even for a failed launch. Use 1 for unaided success, 0 for failure, blank for unknown. Note assisted actions separately. Record language, device class, arithmetic confidence and seconds from play to first correct hit.

| Field | 判定 | Criterion |
|---|---|---|
| open | 打开到选关页 | Reaches selection |
| understand | 能说出整除匹配规则 | Explains whole-number matching |
| correct | 首局成功投中 | Lands a correct throw |
| swap | 主动换手 | Intentionally swaps |
| replay | 主动开始下一局 | Starts another race unprompted |

原因和复现步骤填入 reason、steps，区分算错、误触、看不清、输入无响应和存档丢失。运行 `python scripts/first_play.py /path/to/private.csv`，按组报告总数、成功数、已知分母及缺失数。M2 有练习效应。复现至少三项障碍，若不足则如实记录。优先处理系统性误触、可读性和丢档。
Record arithmetic, wrong target, unreadable digits, ignored input or lost progress and reproduction steps. Report each cohort separately with denominators and missing counts. Prior play can improve M2 performance. List three reproducible issues or document fewer if found. Prioritise systematic mistaps, legibility and save loss.
