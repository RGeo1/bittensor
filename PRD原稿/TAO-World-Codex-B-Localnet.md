# TAO World · Codex B 开发指令｜Localnet、服务、签名与验收

你负责给 TAO World 提供一套可在演示机复查的本地 Bittensor 身份和交付流程。先让链跑起来，同时把任务 API 做成前端可联调的服务。

先阅读同一附件中的《TAO-World-PRD-v0.2-Localnet.md》全文和仓库内适用的 AGENTS.md，检查现有目录、Git 状态、依赖与运行环境。若 PRD 已作为对话附件提供，直接使用它。只使用 V0.2 Localnet 版。你是两名并行开发者中的一位，直接在当前项目写代码、运行、测试并修复问题。在第一条进度消息中用三行说明将交付什么，随后立即动手，不等我确认方案，不停在代码片段或待办清单。

**目标**　在同一台演示机的两个独立浏览器会话中，Owner 改产品名发布任务，玩家带 Agent 进城，使用已注册的本地 Miner 领取，在传闻和公告之间选择，复核原句，亲自确认签名，双端拿到同一张验签回执。每个任务首次通过只发一次 100 XP。整段演示控制在 120 秒。开发预算合计 180 分钟，直接推进，时间节点是最晚交付目标，无须等待时钟。

**协作纪律**　尊重工作区已有改动，优先复用现有工程。只编辑自己负责的文件，不覆盖搭档代码，不重建已有仓库，不清理不属于你的进程、容器、数据和钱包。两台电脑独立开发时，用下文相同的接口约定实现，在 B 的演示机上合并 A 负责的目录并联调。不得将服务器密钥、助记词、钱包文件或真实用户数据提交到仓库。遇到缺权限或依赖时先完成其余任务，再精确报告阻塞点。

## 你的写入范围

管理 `infra/`、`api/`、`bridge/`、`validator/`、`db/`、`tests/`、根目录依赖清单、启动脚本、.gitignore、.env.example 和 README。不要改 A 的 `web/`、`fixtures/` 或 `agent/`。A 尚未交付时用 tests 内的独立样本与测试替身，不让替身进入正常启动路径。

## 依次实现

1. **启动 Localnet 并留住状态。** 先检查 Docker、Python、SDK 版本、端口和现有容器。按 PRD 第 3 节核对当前 CLI 帮助和已装 SDK 实际签名，使用本地持久卷和快速区块，RPC 仅允许回环地址。不得连接公共网络或使用个人钱包。节点不可用时给出可重跑的启动和诊断脚本，继续完成链以外模块的隔离测试。
2. **写可重复执行的初始化与诊断脚本。** 使用独立本地开发钱包目录和 tw-owner、tw-validator、tw-miner。用本地开发账户 Alice 注资前先确认链和目标钱包。查余额、开网成本、现有子网与启动区块，按实际状态建网、激活、注册，跳过已完成步骤。保存 genesisHash、netuid、Owner 公钥、Hotkey、UID 和核验高度，不记录密钥。若发现多个可能的子网或网络不符，停止写链并报告，严禁擅自清链或重复扣费。
3. **先提供双端发布与读取。** 搭 FastAPI + SQLite，写下方 API、请求模型和错误响应。仅限本机访问。Owner 管理码一次性兑换会话，玩家使用独立会话，服务端校验权限。Owner 模板接口可读 A 的 fixtures/launch.json，缺失时从 PRD 5.1 生成服务端模板。玩家列表和结果中禁止泄露 answerKey。第 60 分钟前优先让 Owner 发布任务能被玩家查询。
4. **完成任务状态机。** 任务按链标识和 netuid 隔离，发布后题面冻结。领取查 UID，120 秒自首次领取计时，重复领取不重置倒计时。执行时只把选中材料交给 A 的 extract，独立记录 attemptId 和 runId。超时、换来源、旧草稿、迟到结果和并发请求都要正确处理。返回 review 时冻结签名请求字节并生成 SHA-256 摘要。
5. **完成真实签名提交。** 只有用户确认当前 draftHash 时才调用本机 Miner Hotkey。把链标识、子网、任务、尝试、运行编号、提交公钥和草稿绑定到同一份不可变字节。按 PRD 6.2 和所装 SDK 实现 HTTP 签名与验证。接收端检查接收者、发送者、时效、nonce、防重放、请求路径、正文、领取归属，并在当前链复查 Hotkey 与 UID。若 SDK 不支持指定接口，应查对应版本官方实现，说明差异，不能以返回 true、假公钥或普通哈希代替签名。链不可用时拒绝产生成功回执。
6. **独立验收与奖励。** 验证服务独立读取锁定的标准答案和原文，禁止调用 A 的提取函数评判。五项各 20 分，至少 80 分且结构与证据必须都通过。错误日期但正确完整引文可得 80 分，伪造引文强制退回。事务中写入回执与奖励，按 genesisHash、netuid、taskId、hotkey 保证同一任务只发一次 XP，每个 runId 的结果可追溯。重试已有成功请求直接返回原回执，避免签名重放。链上权重和原生激励均不属于 P0。
7. **联调与重演。** 提供明确的启动、停机、恢复、状态查询与重新演示命令。合并 A 的文件后，从项目根目录验证能导入提取器，启动服务，再用两种真实会话完成发布、领取、执行、确认与双方查询。演示重跑通过新建任务完成。

## 交付前要做的检查

- 尽早独立测试签名与验签。第 35 分钟记录链状态，第 60 分钟前交付发单列表，第 120 分钟前争取真实签名回执，第 165 分钟冻结功能。
- 运行自动测试和可用的真实 Localnet 集成测试，重点覆盖 PRD 第 7 节权限、未注册、篡改、断链、超时、双击、旧草稿和换产品名。故障测试只操作本项目专用实例，结束时恢复服务。
- 交付 `README.md`、配置样例和可复跑测试。记录已实测的命令、依赖版本与非敏感证据。明确区分本地链已验证、隔离测试通过、仍被环境阻塞三类结果。真实签名无法验证时保持失败状态。

## 双方共用的联调约定

以下补全 PRD 第 6 节未定的字段。两份提示词采用完全相同的格式。遇到已存在的接口差异，先在自己的边界层做兼容，并记录差异。

- 浏览器只请求相对路径 `/api`，Vite 用 `127.0.0.1:5173` 代理到 `127.0.0.1:8000`，保留前缀。前后端都只监听本机。JSON 使用 camelCase，时间用 UTC ISO 8601，倒计时依据服务端 expiresAt。成功值直接返回 JSON，不再包 data。异常为 HTTP 4xx/5xx 加 `{code,message}`。未注册 uid=null，uid=0 合法。network 固定为 local，netuid 运行时获取。
- 两种会话由服务端签发，使用 HttpOnly、SameSite=Strict 的会话 Cookie，前端请求携带凭据。Owner 通过本机启动时生成的一次性管理码登录，普通窗口走 Owner，隐私窗口走玩家。禁止把管理码写进源码、URL 或构建产物。写操作检查本机来源和角色。
- 开发预览必须手动开启并常驻“开发预览 · 未连接真实链”提示。生产路径默认用真实 API，服务故障不能静默切换到预览。预览不得产生真实验签标记或奖励记录。

### 路由与关键字段

下表省略 `/api` 前缀。方括号表示数组。所有提交均针对指定 taskId。

| 方法与路径 | 请求体或参数 | 成功响应 |
|---|---|---|
| GET /network | 无 | {network,connected,genesisHash,netuid,owner,active,block,lastSyncAt} |
| POST /owner/session | {code} | {role:"owner"} |
| POST /agent/connect | {nickname,appearance} | {sessionId,avatar:{name,hair,coat},engine,capabilities} |
| GET /miner/status | 无 | {walletAlias,hotkey,uid,registered,registrationCost} |
| POST /miner/register | {walletAlias,confirmed:true} | {status,uid}，pending 时继续查 status |
| GET /owner/template | 仅 Owner，复制时可传 ?taskId=… | PRD 5.1 对象，含 answerKey，普通用户返回 403 |
| POST /tasks | PRD 5.1 的完整对象，仅 Owner | 201 {taskId,netuid,publishedAt} |
| GET /tasks | 无 | {items:[{taskId,title,description,status,ttlSeconds,rewardXp,publishedAt,attemptId}]} |
| POST /tasks/{id}/accept | {} | {attemptId,expiresAt,sources,status} |
| POST /tasks/{id}/execute | {attemptId,sourceId} | 202 {runId,status} |
| GET /tasks/{id}/result | Owner 可用 ?attemptId=… | 下方的状态快照 |
| POST /tasks/{id}/submit | {attemptId,runId,draftHash,confirmed:true} | 与 result 相同的快照 |
| GET /user/rewards | 无 | {totalXp,badges,receipts} |

状态快照始终包含这些键，不适用的值为 null，集合为空数组。source 对象沿用 PRD 5.1，draft 沿用 5.2，receipt 沿用 6.3。

```json
{
  "taskId": "TW-TASK-001", "attemptId": "a-01", "runId": null,
  "status": "accepted", "expiresAt": "2026-12-13T06:02:00Z",
  "sources": [], "sourceId": null, "engine": "rules",
  "events": [], "draft": null, "draftHash": null,
  "score": null, "checks": [], "receipt": null, "error": null
}
```

- status 限定为 `available / accepted / running / no_evidence / review / validating / rejected / passed / expired / failed`。engine 为 rules 或 model。events 项为 {at,message}，checks 项为 {key,points,passed,message}，score 为数字或 null，error 为 {code,message} 或 null。草稿可复核时必须同时提供 draftHash。列表展示当前用户的进度，Owner 显示最近一次尝试。单人演示中同一时刻只操控一个 Miner。
- 列表每 2 秒刷新，执行中每秒查询结果，终态停止。网络超时先查 result。旧 runId 响应不得覆盖新结果。重演靠 Owner 复制并发布新任务，保留历史回执和链数据。
- A 提供 Python 同步入口 `from agent.extract import extract`，调用 `extract(source)`，source 为含 id、label、text 的字典。成功直接返回 PRD 5.2 的五个字段，证据不足返回 `{"error":"NO_EVIDENCE"}`。B 负责包装为快照和事件。离线规则提取是首个可跑版本，engine=rules。可选模型由 B 在服务端包装，6 秒超时回退规则，记录真实执行方式。A 的提取器不能读取标准答案，B 的评分器不得复用提取器。

## 完成后直接向我交付

请用中文报告可运行入口、从当前环境启动的准确命令、完成项、实测结果、尚未通过的验收项和要交给搭档的文件。优先让演示路径跑通并修复已发现的问题。仅当确实需要另一台机器、我本人授权或缺失凭据时，清楚写出阻塞环节，继续完成其他可执行工作。现在开始开发。
