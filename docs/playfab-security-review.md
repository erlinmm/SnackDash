# M5.5 接入 PlayFab 前的架构与数据安全审查

审查日期为 2026 年 12 月 23 日，基线为 `feature/playfab-ready` 上的 `02c0026`。适用范围为五城版 HTML、PWA、三个本地模拟服务和留存报表。

**结论**　可继续离线试玩，可进入独立测试环境的接入工作。真实玩家数据采集、跨设备云存档和公开周榜仍应保持关闭。当前没有连接真实 PlayFab Title，没有验证线上权限、数据删除、配额或服务成本。此次为代码审查和合成数据测试，未进行外部系统测试或法律合规认证。

## 数据流与权限

| 功能 | 当前保存或传输的内容 | 接入时的边界 |
| --- | --- | --- |
| 离线游戏 | 设备本地进度、个人纪录、偏好和练习记录 | 默认无需账号。共享设备的本机最佳纪录可被其他本地玩家看到。头像只用于选档，不能证明账号归属。 |
| 云存档 | 进度差异、比赛编号、独立的存档标识和删除代次 | 仅同步正式巡回赛进度。偏好、练习、统计事件和动作录像均不进入云存档。云端个人纪录不能直接上榜。 |
| 留存 | 独立研究标识关联的打开、开赛、投掷、追投、完赛事件和时间、版本、地区、渠道 | 逐项授权，禁止追溯上传游客历史。D1、D7、D30 以指定 UTC 日的有效投掷为准。报表只反映授权样本。 |
| 竞赛 | 服务端签发的挑战、规则、种子和本局动作序列 | 只接受服务端重算并核对通过的成绩。客户端仅在当前会话中暂存待确认比赛。合理的动作序列无法证明操作者是真人。 |
| 周榜与复核 | 周内随机别名、名次、关卡、分数，复核单独保存决定与编号 | 只允许主动参赛。模拟服务按需清理，仅保留本周与上周。别名属于化名，同周跨榜仍可关联。 |

推荐让客户端通过受控的同源服务访问 PlayFab。当前 Pages 只提供静态文件，同源 API 需要另行部署和路由。保留现有离线入口，云服务不可用时继续本地游戏。保持账号、存档、研究和周榜标识分离，映射留在服务端。客户端的授权标记、设备时钟、浏览器存储和重放数据均按不可信输入处理。

## 本次处理的风险

| 风险 | 处理与回归依据 |
| --- | --- |
| 共享设备的旧页面继续显示前一位玩家的信息 | 监听同源标签页的选档、删除、解绑和撤权通知，清空周榜并取消在途请求。重新校验存档账号、代次与本地绑定。见 `tests/privacy_session.py` 和 `tests/test_weekly.cjs`。 |
| 存储不可读或绑定损坏后误用默认档 | 无法确认当前档时停止外部授权。损坏的云绑定不能作为空档重新认领。见 `tests/test_cloud.cjs` 和 `tests/test_retention.cjs`。 |
| 已撤回或过期的统计事件重新进入发送队列 | 记录授权代次和原始截止时间。延长期限无法恢复旧事件。缺少上述字段的旧测试队列会丢弃。校验回执格式，允许正常的无事件编号成功响应。 |
| 已删除云存档的其他设备仍留有上传任务 | 收到匹配账号和代次的删除回执时清理待上传编号与同步键，保留本地成绩及已删除的来源标记。清理失败返回 `cleanup-failed`，不得提示已全部清除。 |
| 实验构建与正式授权边界不一致 | 云存档、统计和竞赛共用正式巡回赛条件。关闭输入缓存的实验版不能打包为正式 ZIP。 |
| 浏览器混入模拟服务或服务端配置 | 构建时校验已知敏感标记，按最终脚本内容生成 CSP 哈希，PWA 改写后重新计算。限制连接到同源，禁止嵌入框架。该检查不能证明仓库历史无密钥，也不能保护被整体替换的 HTML。 |

退出登录时断开三个客户端。撤回某项授权时，先在服务端使对应会话失效，再调用对应的 `SnackResearch.revoke()`、`SnackCompetition.revoke()` 或 `SnackCloudSave.unlink()`，同时处理其他设备。浏览器中断请求无法撤销已在服务器落库的操作。撤权接口返回失败时需记录并重试清理。清理本地档案、删除远程存档、删除研究数据、撤销排名和删除整个账号是不同操作。

## 真实数据启用前的验收条件

1. **身份与权限**　在独立测试 Title 验证登录、过期、退出、重新授权和跨账号拒绝。服务端从已验证会话获取身份并检查过期状态，不能直接采用请求体中的账号。对地区、平台、人群和授权分别核验。资格未知、儿童和游客继续仅本地游玩。密钥仅放服务端的受控密钥存储，验证轮换和日志脱敏。检查 API 策略，确保玩家不能直接写入权威成绩或管理数据。
2. **存档与验证**　用真实版本冲突测试两台设备并发写入。若使用 Entity Objects，映射读取版本和条件写入，另外实现持久去重与删除代次。持久化挑战消费、验证回执和榜单发布记录，验证重复提交、进程重启、跨周重试和停榜恢复。内存模拟服务重启后数据会丢失。
3. **数据生命周期**　确定授权版本、保留期限及负责人。用合成账号逐项核对撤权、删除、导出副本、外部日志和报表。验证异步删除完成状态与失败重试。全账号删除须单独确认范围。统计发送成功并不代表最终报表已入库，按原始事件编号去重后核对各日留存。
4. **发布与回退**　验证浏览器包中没有服务端密钥，认证响应不进入共享缓存。用独立配置关闭统计、存档和榜单，验证断网、超时、限流和版本回滚后仍能从 URL 开玩。复测实际部署区域的延迟、容量和费用。现有本地压测不能替代这一步。

运行 `bash scripts/verify.sh` 检查分支。仅复查多页面隐私时，在生成 PWA 后运行 `python tests/privacy_session.py`。测试配置和模拟服务限制见 [接入说明](playfab-ready.md)。

## 供应商与浏览器参考

- [PlayFab 会话验证](https://learn.microsoft.com/en-us/rest/api/playfab/server/authentication/authenticate-session-ticket?view=playfab-rest)、[服务密钥管理](https://learn.microsoft.com/en-us/gaming/playfab/live-service-management/gamemanager/secret-key-management)、[API 访问策略](https://learn.microsoft.com/en-us/xbox/playfab/api-references/api-access-policy)
- [条件写入 SetObjects](https://learn.microsoft.com/en-us/rest/api/playfab/data/object/set-objects?view=playfab-rest)、[WriteTelemetryEvents](https://learn.microsoft.com/en-us/rest/api/playfab/events/play-stream-events/write-telemetry-events?view=playfab-rest)
- [PlayFab 玩家数据删除](https://learn.microsoft.com/en-us/xbox/playfab/data-analytics/privacy-compliance/gdpr-deleting-player-data)、[MDN 脚本来源策略](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)
