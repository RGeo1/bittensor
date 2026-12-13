# TAO World · 玩家端、Owner 与规则提取

按 2026-12-13 前后端契约 v1.0 实现。历史回执 `contracts/CONTRACT-A.md` 中的过期提案已由 v1.0 取代。玩家点击一次“重新领取”即发起一次 `accept`，等待新 attempt 和截止时间。不会自动重领。

## 本机运行

已用 Windows、Node 24.14.1、npm 11.11.0、Python 3.12 和 Chrome 验证。请在包含 `web/`、`agent/`、`fixtures/` 的同一份仓库运行。Python 提取器仅依赖标准库。

```powershell
Set-Location D:\Claude\bittensor\web
npm ci
npm run dev
```

真实模式默认在 [127.0.0.1:5173](http://127.0.0.1:5173/) 启动。浏览器只请求相对路径 `/api`，Vite 原样转发至 `http://127.0.0.1:8000/api`。请按 B 的运行指南先启动 Localnet 和 API。服务不可用时页面提示检查连接，不切换到预览。

1. 普通窗口打开 [Owner](http://127.0.0.1:5173/owner)，使用 B 端启动时给出的一次性管理码。不要把管理码放入 URL、前端环境变量或截图。
2. 对照链状态与 SN 编号。载入示例、编辑产品名称、发布并复制 taskId。重新演示用“复制为新任务”。
3. 用独立浏览器配置或隐私窗口打开 [玩家入口](http://127.0.0.1:5173/)。启动 Agent，核对钱包、Hotkey 和 UID。UID 0 合法。未注册时先检查 TAO 成本、确认注册，再等身份查询返回 UID。
4. 进入 [城市](http://127.0.0.1:5173/world)，点击大厅选择对应任务，或点工厂。领取后先选科技周报、派 Agent，再换新闻室查证。倒计时读取服务端 `expiresAt`。
5. 对照原句和字段，检查目标 SN、Hotkey 和服务端摘要。在弹窗明确确认才会请求签名。若链断开，恢复后重新检查并确认。应用不自动重试签名。
6. 回到 Owner 查看同一 taskId 的最新尝试，核对两端 receiptId、成员核验区块、链下评分。玩家头像可查应用内 XP、徽章和历史回执。回执号不是交易哈希。

## 无后端时演练

```powershell
Set-Location D:\Claude\bittensor\web
npm run dev:preview
```

该命令显式启用 Vite 的 preview 开发模式，等价于在干净环境中设置 `VITE_DEMO_MODE=preview` 后执行 `npm run dev -- --port 5174`。常驻提示“开发预览 · 未连接真实链”。用同一浏览器两个标签页分别打开 [Owner 预览](http://127.0.0.1:5174/owner) 与 [玩家预览](http://127.0.0.1:5174/)，先在 Owner 端点击“进入 Owner 预览”，再按上面步骤演练。

预览通过 Vite 开发中间件共享内存数据，用 BroadcastChannel 通知标签页刷新。重启开发服务器会清空预览记录。默认使用模拟 UID 0。模板只由 Owner 接口返回，查证执行实际的 `agent.extract.extract`。Windows 下优先使用本机 Codex 自带 Python，其次为 PATH 中的 python，其他平台默认 python3。如需指定，在运行前设置进程环境变量 `TAO_PYTHON` 为 Python 3 可执行文件的绝对路径。

预览只生成 `PREVIEW-` 编号，固定未验签、0 XP，不调用钱包。演练仅覆盖示例场景，不承担鉴权、独立评分或奖励结算。生产构建排除预览适配器和标准答案。

## 验证

从仓库根目录执行以下命令。其他机器可将首行替换为 `python -B -m unittest agent.test_extract -v`。

```powershell
& "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe" -B -m unittest agent.test_extract -v
Set-Location web
npm run check
npm run build
npm test
```

浏览器测试使用本机 Chrome。只有 Edge 时可先执行 `$env:TAO_BROWSER='msedge'`。Playwright 自动启动 5194、5195 两个独立的回环测试端口。截图在 `web/test-results/`，下次测试时重建。

- 预览测试覆盖 1280×720、1440×900 下的发布、改名、玩家领取、证据不足、改选、摘要、关闭和刷新恢复、双击、双端模拟回执与复制重演。
- 契约测试仅拦截浏览器请求，覆盖注册确认与 pending、UID 0、会话过期、一步重领、过时结果、失败、响应丢失、断链、拒签、评分退回、验收和终态停止轮询。
- 在真实环境交叉验证之前，PRD 第 7 节 T01–T12 仍待签收。尤其需实际核对 Owner 和 Miner 的链身份、独立评分、验签、重放拒绝、XP 唯一性、断链恢复与双端回执。测试注入的响应不能证明链上操作成功。

## 给 B 的接入点

`from agent.extract import extract`，仅传选中来源的 `{id, label, text}`。无证据时返回 `{"error":"NO_EVIDENCE"}`。样本为 `fixtures/launch.json` 和 `fixtures/launch-swapped.json`。后者更换产品并对调来源 ID。评分器须独立核对标准答案。

真实客户端集中在 `src/api.ts`，任务恢复与请求去重在 `src/useAttempt.ts`。启动、代理及浏览器测试配置均位于 web 内。
