# SnackDash · 阿里云轻量应用服务器公测版

游客统计与原公网 IP 站点升级请看 [M5.6 游客分析](guest-analytics.md)。下文的 telemetry 与旧报表只针对受邀账号。

这是一个单机、单进程的邀请公测后端。独立域名同时提供游戏和同源 API，不依赖 PlayFab。原来的 Pages 网址仍可直接试玩，两个域名不共享本机进度。没有自动迁移 PlayFab 数据或账号的步骤。部署压缩包包含完整静态游戏和服务端代码，只交给服务器管理员。

## 先在本机验收

在仓库根目录使用 Node.js 24、Python 3.12、Playwright 和已安装的 Chromium、WebKit。服务端无需 npm 依赖。执行以下命令生成安装包并检查两种浏览器、数据库、成绩验证和报表。常规版本另用 `bash scripts/verify.sh` 回归。

```bash
bash scripts/verify_beta.sh
export BETA_ENV=test BETA_DB="$PWD/dist/test.sqlite" PORT=8787
export BETA_ORIGIN=http://127.0.0.1:8787
export BETA_ENABLE=cloudSave,telemetry,publicBoard
node beta/server.cjs invite
node beta/server.cjs serve
```

浏览器打开 http://127.0.0.1:8787 。点击玩家头像，选择公测云服务。每名受邀成人使用独立私密码。不要在聊天记录、工单、截图、网址、公共日志或仓库中粘贴真实凭证。更换设备时用同一码和未绑定的本地玩家恢复。云同步会合并此玩家已有的巡回进度。游客游戏和本地其他模式不依赖服务。留存从选择加入后开始，只代表主动授权样本。

## 部署到独立测试主机

1. 先使用合成数据。在阿里云轻量应用服务器准备一台带 systemd 的 Linux，建议从 2 核 4 GB 试起，根据实测调整。安装维护中的 Node.js 24 补丁版、Python 3 和 Caddy 2。确认 `/usr/bin/node -v` 为 24.x，若路径不同，调整 unit 的 ExecStart。使用指向本机的专用域名。只开放 Web 所需的 80 和 443，限制 SSH 的来源，禁止公网直连 8787。示例假设 Caddy 直接面对用户，前面没有其他代理。
2. 构建机运行 `bash scripts/package_beta.sh` 或使用已验证的包。把 `dist/SnackDash-Aliyun-Beta.tar.gz` 安全传到新主机。以下命令适用于首次安装，使用已有同名用户或目录时先检查权限。不要覆盖已有站点。

```bash
sudo useradd --system --user-group --home-dir /var/lib/snackdash --shell /usr/sbin/nologin snackdash
sudo install -d -m 0755 /opt/snackdash
sudo tar --no-same-owner -xzf SnackDash-Aliyun-Beta.tar.gz -C /opt/snackdash
cd /opt/snackdash
sudo install -m 0644 beta/snackdash.service /etc/systemd/system/snackdash.service
sudo install -m 0600 beta/.env.example /etc/snackdash.env
sudoedit /etc/snackdash.env
```

3. 设置 `BETA_ORIGIN=https://你的测试域名`，不要附加斜杠。先保留 `BETA_ENV=test` 和 `BETA_DB=/var/lib/snackdash/test.sqlite`。默认留空的 `BETA_ENABLE` 不接收任何游戏数据。验收时填写 `cloudSave,telemetry,publicBoard` 或其中的子集。所有授权均可不选，只管理数据。仅把 `beta/Caddyfile` 中的站点块加到现有 /etc/caddy/Caddyfile 并替换示例域名。务必只公开 dist/aliyun 目录。数据库、配置和备份放在站点外。

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now snackdash
sudo systemctl status snackdash
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

4. 在服务器上使用下面的函数管理服务，按需调用。函数只在本终端有效。假设使用示例中的系统路径，配置文件仅由管理员写入。邀请码只在生成时显示一次，相当于可重复登录的密码。发给符合所在地区、平台和年龄条件的指定成人。无法确认资格的访客保留本机模式。没有自助注册、找回或独立年龄验证。

```bash
snackdash_admin() {
  sudo systemd-run --quiet --pipe --wait --collect --uid=snackdash \
    --property=WorkingDirectory=/opt/snackdash \
    --property=EnvironmentFile=/etc/snackdash.env \
    /usr/bin/node beta/server.cjs "$@"
}
snackdash_admin invite
snackdash_admin cases
# 根据复核编号标记处理完毕，不改分
# snackdash_admin review REF
snackdash_admin backup "/var/lib/snackdash/backup-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
```

## 开放给真实受邀者之前

- 验证 HTTPS、同源请求、访客和各项单独授权。实测两台设备并发写入、退出、断网重连、撤权、跨周、停榜、删除与恢复。关闭 API 时 Caddy 仍提供静态游戏。用目标地区真机检查首屏、完整离线缓存、带宽、磁盘增长、重放队列和响应时间。32 个本机模拟玩家的测试无法给出线上容量。
- 确定运营联系人、告知文本、资格核验、事件口径、删除和备份过期流程。检查主机、代理与云日志，禁止记录请求体、授权头和真实邀请码。当前界面只有成人声明和分项授权，不能代替独立年龄或地区审核。使用前根据公测范围完成隐私及安全审查。不要开放给儿童或允许匿名注册。丢码时通过管理员核对并处理，当前没有自动身份恢复。
- 使用独立正式公测域名和新数据库。将两个域名设置改为一致，设置 `BETA_ENV=live` 和 `BETA_DB=/var/lib/snackdash/live.sqlite`，按需开通功能，重启服务，重发邀请码。测试库不能改标成正式库。建议先开存档与留存，确认数据后再开周榜。
- 运行 `sudo -u snackdash python3 /opt/snackdash/scripts/beta_report.py /var/lib/snackdash/live.sqlite`。仅从 live 库输出聚合，不导出原始标识。以首次授权连接为第 0 天，统计 UTC 第 1、7、30 天有巡回投掷的用户。仅统计昨天及更早日期。尚未到期显示 null。客户端时间可能偏差，允许 7 天内补报。删除、过期和撤权会改变历史样本。不要将小样本报表公开。
- 仅周榜挑战提交动作，由一个工作线程按发行规则重算，保存决定与摘要。周一 UTC 换榜，同周别名可跨榜关联。账号持有者可挑战全部已发行关卡。校验可拒绝不匹配的成绩，无法识别所有自动操作。个人云记录不作为上榜依据。

## 维护、删除和回退

服务端只保存邀请码摘要。会话驻留内存，最多 8 小时，进程重启会退出登录。每个邀请码自签发起有效 60 天。在线数据在到期后的定时清理或下次启动时清除。周榜与复核保留本周及上周。挑战有效 3 分钟，回执保留 10 分钟。SQLite 使用本机持久磁盘和 WAL。只启动一个服务进程。不要水平复制本地库或将其放在共享网络盘。

退出仅断开连接。选择撤回并删除可清除相应服务数据并使该码所有会话失效。再次授权统计会分配新标识。删除云存档永久停用该码的同步。删除全部同时吊销邀请码。删除不会清除设备本地进度、其他设备的离线队列或独立备份。失效会话在下次请求时被拒绝，其他设备刷新后清除旧页面。丢失删除响应时不能假定已删除，需管理员复核。保留受限、加密、短期且定时过期的备份，按处理记录同步执行删除。恢复时先停服，在隔离目录验证完整性、已撤回账号和删除清单后再切换到新路径，防止旧库恢复已删除数据。不要直接复制运行中的 SQLite 文件。

如有异常，从配置删去对应功能并 `sudo systemctl restart snackdash`，或停掉 API 保留静态页面。代码回退应切回已验证的完整安装目录，数据版本变更前单独备份。现有设备可能缓存旧 PWA，验收时同时测试首次访问和更新。PlayFab 分支、原 Pages 和 Main3 无需随公测启停。

参考 [阿里云轻量应用服务器](https://www.alibabacloud.com/help/en/simple-application-server/) 和 [Caddy 同源静态站点与反向代理示例](https://caddyserver.com/docs/caddyfile/patterns)。
