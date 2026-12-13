# TAO World 前后端契约 v1.0（最终版）

> 适用：杜浩邦（A · `web/`、`fixtures/`、`agent/extract.py`）↔ 容志豪（B · `api/`、`bridge/`、`validator/`、`db/`、`infra/`）
> 依据：`PRD原稿/TAO-World-PRD-v0.2-Localnet.md` 第 5、6 节 + `PRD原稿/TAO-World-Codex-B-Localnet.md`「双方共用的联调约定」
> 状态：**最终版，B 已作最终判断**。A 已确认 v0.1 全部 10 项默认约定（`contracts/CONTRACT-A.md`）；A 提出的过期重领场景在 v1.0 中定为一步式实现。本版即执行版，A 按此实现即可。
>
> **最终判断**　过期重领采用一次 `accept` 直接创建新 attempt，不采用“先返回 409、用户再点一次”的两步握手；旧 attempt 的 `execute`/`submit` 仍返回 `EXPIRED`。其余接口、字段、类型、状态、错误码与 A 回执一致。

---

## 0. 一句话总则

浏览器只访问相对路径 `/api`；JSON 一律 camelCase；时间为 UTC ISO 8601；成功直接返回 JSON，不包 `data`；异常为 HTTP 4xx/5xx + `{code, message}`；玩家侧任何响应都不得出现 `answerKey`；签名只发生在 B 的本机 Bridge，前端永远不接触私钥。

---

## 1. 运行与代理

| 项 | 约定 |
|---|---|
| 前端 | `http://127.0.0.1:5173`，Vite |
| 后端 | `http://127.0.0.1:8000`，FastAPI |
| 代理 | Vite 将 `/api` 原样代理到后端，**保留前缀**，不做 rewrite |
| 监听 | 前后端都只监听 `127.0.0.1`，不接受外部网卡 |
| 跨域 | 不需要 CORS；同源经代理 |
| Cookie | 服务端签发 HttpOnly、SameSite=Strict 会话 Cookie；前端 `fetch` 统一带 `credentials: "include"` |

Vite 代理示例：

```ts
server: {
  host: "127.0.0.1",
  port: 5173,
  proxy: {
    "/api": { target: "http://127.0.0.1:8000", changeOrigin: false }
  }
}
```

前端请求示例：

```ts
const res = await fetch("/api/tasks", { credentials: "include" });
if (!res.ok) {
  const err = await res.json(); // { code, message }
  throw err;
}
```

---

## 2. 会话与角色

### 2.1 Owner 登录

- 服务启动时在本机终端生成一次性管理码；**不得**写入源码、URL、构建产物或日志。
- A 的 `/owner` 页面提供一个输入框，调用 `POST /api/owner/session`。
- 管理码一次性兑换，成功后服务端设置 Owner 会话 Cookie。
- Owner 与玩家必须用两个浏览器配置/隐私窗口，避免 Cookie 互相覆盖。

### 2.2 玩家会话

- `POST /api/agent/connect` 创建玩家会话并设置 Cookie，同时返回 `sessionId`（仅展示/排障用，认证以 Cookie 为准）。
- 未建立玩家会话时调用玩家接口 → `401 UNAUTHORIZED`。

### 2.3 权限规则

| 场景 | 结果 |
|---|---|
| 普通玩家调用 Owner 接口 | `403 FORBIDDEN` |
| 未登录调用需会话接口 | `401 UNAUTHORIZED` |
| 写操作来源不是本机页面 | `403 FORBIDDEN` |
| 会话 Cookie 缺失或过期 | 视为未登录，前端回登录/接入页 |

---

## 3. 通用格式

- JSON 字段：camelCase。
- 时间：UTC ISO 8601，带 `Z`，如 `2026-12-13T06:02:00Z`；日期字段 `eventDate` 例外，为 `YYYY-MM-DD`。
- 网络：`network` 固定 `"local"`；`netuid` 运行时从链上读取，前端不得写死。
- 未注册：`uid = null`，`registered = false`；**`uid = 0` 是合法 UID**，不能当作未注册。
- 数量：`registrationCost` 为 TAO 数值，前端只做显示格式化。
- 集合字段（`sources`、`events`、`checks`、`receipts`、`badges`）无数据时为 `[]`，不得为 `null`。
- 状态快照的所有键**始终存在**，不适用的值为 `null`。
- **`draftHash`**：对草稿对象做 canonical JSON（`ensure_ascii=False`、`sort_keys=True`、分隔符 `(",", ":")`）后取 SHA-256 小写 hex。签名 payload 为包含 `genesisHash`、`netuid`、`taskId`、`attemptId`、`runId`、`hotkey`、`draft` 七项的 canonical JSON 字节，前端只展示摘要、不自行拼接。

---

## 4. 错误响应与错误码

```json
{ "code": "STALE_DRAFT", "message": "草稿已被新的执行结果替换，请重新复核。" }
```

前端按 `code` 分支，不依赖 HTTP 状态码。

| code | 建议 HTTP | 含义 |
|---|---:|---|
| `INVALID_REQUEST` | 400 | 字段缺失、格式错误、任务校验失败 |
| `UNAUTHORIZED` | 401 | 无会话或会话失效 |
| `FORBIDDEN` | 403 | 角色不符、管理码错误、来源不可信 |
| `NOT_FOUND` | 404 | taskId / attemptId / runId 不存在 |
| `NOT_REGISTERED` | 409 | 当前 Hotkey 在目标子网无有效 UID |
| `EXPIRED` | 409 | 任务已超过 `expiresAt` |
| `STALE_DRAFT` | 409 | `draftHash` 与服务器冻结的草稿不一致 |
| `INVALID_SIGNATURE` | 422 | 验签、时效、nonce、接收方或成员核验失败 |
| `CHAIN_UNAVAILABLE` | 503 | 本地链不可用或查询超时 |
| `INTERNAL` | 500 | 未预期错误 |

`INVALID_REQUEST`、`UNAUTHORIZED`、`NOT_FOUND`、`INTERNAL` 为 B 在本契约中补充的通用码。

---

## 5. 路由总表

下表路径省略 `/api` 前缀。

| 方法与路径 | 请求 | 成功响应 | 权限 |
|---|---|---|---|
| `GET /network` | 无 | `NetworkState` | 本机公开 |
| `POST /owner/session` | `{ code }` | `{ role: "owner" }` + Set-Cookie | 本机公开 |
| `POST /agent/connect` | `{ nickname, appearance }` | `AgentConnectResponse` + Set-Cookie | 本机公开 |
| `GET /miner/status` | 无 | `MinerStatus` | 玩家会话 |
| `POST /miner/register` | `{ walletAlias, confirmed: true }` | `{ status, uid }` | 玩家会话 |
| `GET /owner/template` | 可选 `?taskId=…` | PRD 5.1 对象（含 `answerKey`） | Owner |
| `POST /tasks` | PRD 5.1 完整对象 | 201 `{ taskId, netuid, publishedAt }` | Owner |
| `GET /tasks` | 无 | `{ items: TaskListItem[] }` | 会话（两端视图不同） |
| `POST /tasks/{id}/accept` | `{}` | `{ attemptId, expiresAt, sources, status }` | 玩家会话 |
| `POST /tasks/{id}/execute` | `{ attemptId, sourceId }` | 202 `{ runId, status }` | 玩家会话 |
| `GET /tasks/{id}/result` | Owner 可加 `?attemptId=…` | `StatusSnapshot` | 会话 |
| `POST /tasks/{id}/submit` | `{ attemptId, runId, draftHash, confirmed: true }` | `StatusSnapshot` | 玩家会话 |
| `GET /user/rewards` | 无 | `Rewards` | 玩家会话 |

### 5.1 各接口细节

**`POST /owner/session`**
- `code` 为启动时打印的一次性管理码；错误 → `403 FORBIDDEN`。
- 成功后 `/owner` 可调用 Owner 接口；普通窗口不登录 Owner。

**`POST /agent/connect`**
- `nickname` 1–16 字符，默认 `Oracle`。
- `appearance` 为自由文本（如 `"白发、蓝色外套"`）；解析失败保留默认造型，**不得阻断入城**。
- 返回的 `avatar` 仅用于预览；服务端解析结果为准。

**`GET /miner/status`**
- 返回当前配置钱包的 `walletAlias`、`hotkey`、`uid`、`registered`、`registrationCost`。
- `uid = 0` 合法；`uid = null` 且 `registered = false` 表示未注册。
- 链不可用：`503 CHAIN_UNAVAILABLE`，前端显示“无法查询链上身份”，不得猜测 UID。

**`POST /miner/register`**
- `confirmed: true` 必须显式传，否则 `INVALID_REQUEST`。
- 已有 UID：直接返回 `{ status: "registered", uid }`（uid 可为 0），不重复扣费。
- 未注册：触发本机钱包注册，返回 `{ status: "pending", uid: null }`；前端轮询 `/miner/status`。
- 链不可用：`503 CHAIN_UNAVAILABLE`；不得伪造 UID 或把 pending 显示为成功。

**`GET /owner/template`**
- 无参数：返回 PRD 5.1 的完整对象（含 `answerKey`）。
- `?taskId=…`：返回该任务的完整对象，供「复制为新任务」预填；新任务 ID 由发布时生成。
- 玩家调用 → `403 FORBIDDEN`。

**`POST /tasks`**
- 请求体即 PRD 5.1 对象：`title`、`description`、`type`、`ttlSeconds`、`rewardXp`、`sources[2]`、`answerKey`。
- 服务端校验：Owner 子网归属、两条材料完整、`answerKey` 能在原文中找到、`sources` 固定 2 条（P0）。
- 成功 201；`publishedAt` 为服务端时间；`netuid` 为当前链值。
- 发布后题面与答案冻结；修改 = 复制为新任务，旧回执保留。

**`GET /tasks`**
- 玩家视图：只返回自己的进度；`status` 为任务/本次尝试状态；`attemptId` 无则为 `null`。
- Owner 视图：返回全部任务，`status` 取最近一次尝试；可据此进入详情。
- **任何视图都不得返回 `answerKey`**。

**`POST /tasks/{id}/accept`**
- 无 attempt：创建 attempt，120 秒从此刻起算（`expiresAt = 领取时间 + ttlSeconds`）。
- 有效期内重复领取：返回当前 attempt 与同一个 `expiresAt`，**不重置倒计时**。
- 最新 attempt 已过期：**直接创建新 attempt** 并返回新的 `attemptId`/`expiresAt`（200）。这是玩家的显式“重新领取”动作，前端不得自动调用；不需要先返回一次 `409`。
- 返回的 `status` 为当前 attempt 状态；新建时为 `accepted`，复用已通过 attempt 时为 `passed`。
- 对旧 attempt 执行 `execute`/`submit`：`409 EXPIRED`；旧草稿失效，旧回执仍可查。
- 未注册：`409 NOT_REGISTERED`。
- 并发保护：同一 (task, player) 最多一个未过期 attempt；双击只产生一个。

**`POST /tasks/{id}/execute`**
- 只把选中的 `source`（`{id,label,text}`）交给 A 的 `extract(source)`。
- 每次执行生成新 `runId`，替换旧草稿；旧 `runId` 的结果不得覆盖新结果。
- 执行中禁止重复派发；前端禁用按钮。
- 超时或换来源后，旧草稿提交 → `409 STALE_DRAFT`。

**`GET /tasks/{id}/result`**
- 返回 `StatusSnapshot`；这是前端轮询的唯一数据源。
- Owner 可通过 `?attemptId=…` 查看指定尝试；不传时取最近一次。

**`POST /tasks/{id}/submit`**
- 前置条件：任务属于当前链/当前子网、领取属于当前用户、未超时、`draftHash` 为最新草稿。
- `confirmed: true` 必须显式传；服务端据此调用本机 Miner Hotkey 签名并验签、查 UID、评分。
- 成功返回与 `GET result` 相同的 `StatusSnapshot`（含 `receipt`）。
- 评分不通过：返回 200 + 快照，`status: "rejected"`，`receipt: null`，不写奖励。
- 验签失败或成员身份不通过：`422 INVALID_SIGNATURE` 或 `409 NOT_REGISTERED`，不评分、不写奖励。
- 链或签名服务不可用：`503 CHAIN_UNAVAILABLE`，attempt 保持 `review`，草稿保留；恢复后玩家再次确认，不得返回假回执。
- 双击/刷新重试：返回原回执，XP 只发一次。

**`GET /user/rewards`**
- `totalXp`、`badges`（徽章名称数组）、`receipts`（回执数组）。

---

## 6. 数据结构（TypeScript 定义）

```ts
type IsoDateTime = string; // "2026-12-13T06:02:00Z"
type DateOnly = string;    // "2026-12-12"

type Status =
  | "available"    // 待领取
  | "accepted"     // 已领取
  | "running"      // 执行中
  | "no_evidence"  // 证据不足
  | "review"       // 待复核
  | "validating"   // 验签/评分中
  | "rejected"     // 退回
  | "passed"       // 已通过
  | "expired"      // 已过期
  | "failed";      // 系统/链故障

type Engine = "rules" | "model";

interface Source {
  id: string;
  label: string;
  text: string;
}

interface NetworkState {
  network: "local";
  connected: boolean;
  genesisHash: string | null;
  netuid: number | null;
  owner: string | null;      // SS58 公开地址
  active: boolean | null;
  block: number | null;
  lastSyncAt: IsoDateTime | null;
}

interface MinerStatus {
  walletAlias: string | null;
  hotkey: string | null;
  uid: number | null;        // null = 未注册；0 合法
  registered: boolean;
  registrationCost: number;  // TAO
}

interface AgentConnectResponse {
  sessionId: string;
  avatar: { name: string; hair: string; coat: string };
  engine: Engine;
  capabilities: string[];
}

interface TaskListItem {
  taskId: string;
  title: string;
  description: string;
  status: Status;
  ttlSeconds: number;
  rewardXp: number;
  publishedAt: IsoDateTime;
  attemptId: string | null;
}

interface EventItem {
  at: IsoDateTime;
  message: string;
}

interface CheckItem {
  key: "structure" | "company" | "product" | "date" | "evidence" | string;
  points: number;
  passed: boolean;
  message: string;
}

interface Draft {
  company: string;
  product: string;
  eventDate: DateOnly;
  sourceId: string;
  quote: string;
}

interface Receipt {
  receiptId: string;                   // "TW-0061"，应用回执，不是链上交易哈希
  network: "local";
  netuid: number;
  taskId: string;
  attemptId: string;
  runId: string;
  minerUid: number;
  membershipCheckedAtBlock: number;
  signatureVerified: boolean;
  engine: Engine;
  score: number;
  passed: boolean;
  xpGranted: number;
  settlement: "app_only";
}

interface StatusSnapshot {
  taskId: string;
  attemptId: string | null;
  runId: string | null;
  status: Status;
  expiresAt: IsoDateTime | null;
  sources: Source[];
  sourceId: string | null;
  engine: Engine | null;
  events: EventItem[];
  draft: Draft | null;
  draftHash: string | null;    // 草稿可复核时必须有，SHA-256 hex
  score: number | null;
  checks: CheckItem[];
  receipt: Receipt | null;
  error: { code: string; message: string } | null;
}

interface Rewards {
  totalXp: number;
  badges: string[];            // 如 ["见习情报员"]
  receipts: Receipt[];
}
```

### 6.1 快照示例

```json
{
  "taskId": "TW-TASK-001",
  "attemptId": "a-01",
  "runId": "r-02",
  "status": "review",
  "expiresAt": "2026-12-13T06:02:00Z",
  "sources": [
    { "id": "press", "label": "星港科技 · 新闻室", "text": "星港科技于2026年12月12日正式发布星环一号。该设备将于下周开放体验。" }
  ],
  "sourceId": "press",
  "engine": "rules",
  "events": [
    { "at": "2026-12-13T06:00:12Z", "message": "已选择「新闻室」材料，规则提取完成" }
  ],
  "draft": {
    "company": "星港科技",
    "product": "星环一号",
    "eventDate": "2026-12-12",
    "sourceId": "press",
    "quote": "星港科技于2026年12月12日正式发布星环一号。"
  },
  "draftHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "score": null,
  "checks": [],
  "receipt": null,
  "error": null
}
```

---

## 7. 状态机与前端展示映射

```
available ──accept──▶ accepted ──execute──▶ running
running ──无证据──▶ no_evidence ──execute──▶ running
running ──有草稿──▶ review ──submit──▶ validating
validating ──通过──▶ passed
validating ──不通过──▶ rejected ──execute──▶ running（剩余时间内）
accepted / running / no_evidence / review ──超时──▶ expired
任一阶段系统或链故障 ──▶ failed（error 非空，未超时可重试）
```

| status | PRD 侧栏文案 | 前端行为 |
|---|---|---|
| `available` | 待领取 | 显示领取按钮；未注册先走身份检查 |
| `accepted` | 已领取 | 显示两条来源，选择一条派 Agent |
| `running` | 执行中 | 禁用派发，每秒查结果，显示事件 |
| `no_evidence` | 证据不足 | 高亮「预计发布」说明，可换来源重试 |
| `review` | 待复核 | 展示草稿、原句对照、draftHash；可换来源或确认签名 |
| `validating` | 验收中 | 禁用重复提交，每秒查结果 |
| `rejected` | 退回 | 显示未通过字段与原因，剩余时间可重试 |
| `passed` | 已通过 | 显示分数、回执号、提交人、区块、XP、徽章 |
| `expired` | 已过期 | 旧草稿失效；点击“重新领取”调用 `accept`，服务创建新 attemptId |
| `failed` | 失败（新增） | 显示 `error.message`，未超时可重试 |

**终态**：`passed`、`expired`；`rejected`/`failed` 在剩余时间内可重试，不视为终态。

---

## 8. 轮询、倒计时与幂等

- `GET /tasks` 每 2 秒刷新；页面隐藏时暂停。
- `GET /tasks/{id}/result` 仅在 `running` 或 `validating` 时每秒查询；其他状态停止。
- 网络超时：**先查 result**，不要重复 execute 或 submit。
- 以响应中的 `runId` 为准；旧 `runId` 的迟到响应直接丢弃，不得覆盖新结果。
- 倒计时以服务端 `expiresAt` 为准，不用本地点击时间；本机时钟偏差大时可用 `/network.lastSyncAt` 校准。
- 刷新页面：`GET /tasks` 拿到 `attemptId`，再用 `GET /tasks/{id}/result` 恢复现场。
- 有效期内重复领取返回同一 attempt；过期后点击“重新领取”才创建新 attempt；重复提交返回同一回执，XP 只加一次。
- 重演：Owner 复制并发布新任务（新 taskId），禁止清链或重复建网。

---

## 9. Agent 提取边界（A ↔ B）

A 已交付（2026-12-13，`frontend` 分支 `60ce7e0`）：`agent/extract.py`、3 组单元测试、`fixtures/launch.json`、`fixtures/launch-swapped.json`。B 已复核：3/3 测试通过；提取器不读取 `label` 或 `answerKey`，按正文匹配，交换来源 ID 后结论随正文变化。

A 交付：

```python
# agent/extract.py
from agent.extract import extract

# source: {"id": str, "label": str, "text": str}
# 成功：{"company", "product", "eventDate", "sourceId", "quote"}
# 无证据：{"error": "NO_EVIDENCE"}
```

约束：

- A 的 `extract` 只接收选中的 `source`，**不得读取 `answerKey`、fixtures 答案或任务元数据**。
- 成功时返回 PRD 5.2 的五个字段；`eventDate` 为 `YYYY-MM-DD`；`quote` 为含公司、产品、日期的原文完整句。
- 无证据（预计、传闻、计划、尚未确认）返回 `{"error": "NO_EVIDENCE"}`。
- B 负责把返回值包装成快照与 `events`；B 的评分器**不得调用 `extract`**，必须独立读取锁定的答案与原文。
- 离线规则提取是首个可跑版本，`engine = "rules"`；模型调用可选，6 秒超时后回退规则，界面标明实际执行方式。
- A 提供 `fixtures/launch.json`（PRD 5.1 完整对象，含 `answerKey`）供 Owner 模板与测试使用；另附两组样本与预期输出。B 只读不改 A 的 fixtures。

测试用例（A 自测，B 联调复核）：

1. 选「新闻室」→ 五字段与预期草稿一致。
2. 选「科技周报」→ `NO_EVIDENCE`。
3. 产品名改为「星环二号」→ 草稿跟随正文变化。
4. 交换两条材料的 `id` → 结论仍按正文判断，不按 id 写死。

---

## 10. 开发预览规则

- 开发预览必须由用户手动开启，并常驻提示「开发预览 · 未连接真实链」。
- 生产路径默认调用真实 API；服务故障**不得静默切换**到预览。
- 预览不得产生 `signatureVerified: true`、不得写入奖励、不得显示真实回执号。
- 前端所有“成功”动效只能由真实响应驱动，禁止用计时器直接宣告成功。

---

## 11. 双方确认项 · 最终

A 于 2026-12-13 对 v0.1 的 10 项默认约定全部同意（逐项答复见 `contracts/CONTRACT-A.md` §11）；第 11 项由 B 最终判断。执行版约定：

| 编号 | 约定 | A | B |
|---|---|---|---|
| 1 | `registrationCost: number`，单位 TAO，保留 0 值 | 同意 | 确认 |
| 2 | `capabilities: string[]`（`read_sources`、`request_signature`） | 同意 | 确认 |
| 3 | `avatar: { name, hair, coat }`，解析失败用默认造型，兼容新增字段 | 同意 | 确认 |
| 4 | 未执行时快照 `engine: null`；执行后标 `rules`/`model` | 同意 | 确认 |
| 5 | 系统/链故障为 `failed` 且 `error` 非空；输入错误走 `INVALID_REQUEST`；断链保留草稿 | 同意 | 确认 |
| 6 | `badges: string[]` 使用展示名（“见习情报员”） | 同意 | 确认 |
| 7 | `GET /owner/template?taskId=…` 返回原任务模板，复制不生成 ID | 同意 | 确认 |
| 8 | Cookie 由 B 签发；A 只用 `credentials: "include"` | 同意 | 确认 |
| 9 | 同一时间只操作一个 Miner；Owner/玩家用独立浏览器会话 | 同意 | 确认 |
| 10 | P0 每份任务固定 2 条 `sources`；支持 N 条时升级版本 | 同意 | 确认 |
| 11 | **过期重领**：最新 attempt 过期后，玩家显式点击“重新领取”调用一次 `accept`，服务直接创建新 attempt；旧 attempt 的 `execute`/`submit` 返回 `EXPIRED`；前端不自动重领 | A 提出 | **最终判断：一步式，v1.0 生效**（不采用“先返回 409、再点一次”的两步握手） |

**结论**　接口、字段、类型、状态、错误码与重领流程均无未决项，本版即执行版。A 的交付检查清单见 `CONTRACT-A.md` 文末。

---

## 12. 变更流程

1. 本文件冻结后，任何字段名、类型、状态值、错误码改动，必须两人同意。
2. 改动方在同一次提交中修改本文并递增版本号（v1.0 → v1.1），在提交信息写明影响范围。
3. 共享文件仅限 `contracts/`、`README.md`、`docs/TODO.md`；A 不改 B 的目录，B 不改 A 的目录。
4. 联调发现差异：先在各自边界层兼容，再决定是否改契约；不得单方面改对方代码。

---

## 附：A 的交付检查清单

- [ ] `/owner`：管理码登录、模板载入、发布、任务列表与详情（含回执）。
- [ ] `/`：昵称 1–16 字符、造型预览、启动 Agent、显示 Hotkey/UID/注册成本、未注册引导。
- [ ] `/world`：16:9 底图、工厂侧栏、任务角标、灯光状态（发布感叹号 / 执行黄灯 / 通过青灯）。
- [ ] 侧栏 10 个状态与 §7 映射一致。
- [ ] 2 秒列表轮询、1 秒执行轮询、终态停止、旧 runId 丢弃。
- [ ] 确认弹窗展示草稿、原句、draftHash 摘要；双击不重复提交。
- [ ] 刷新/关闭侧栏后可恢复现场，不新建 attempt。
- [ ] 开发预览提示常驻，且不产生真实回执/XP。
- [ ] `agent/extract.py` 与 `fixtures/` 按 §9 交付，且不读取答案。
- [ ] 所有玩家响应均无 `answerKey`（联调时用浏览器 Network 面板抽查）。

---

*版本：v1.0 · 2026-12-13 · B 起草，A 回填，B 最终判断 · 最终版*
