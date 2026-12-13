# TAO World · Localnet

[![CI](https://github.com/RGeo1/bittensor/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/RGeo1/bittensor/actions/workflows/ci.yml)

一个可现场演示的 Bittensor 本地子网玩法：Owner 在自建 Localnet 子网发布情报任务，玩家带 Agent 接单、复核证据，用已注册的 Miner Hotkey 签名交付，验签、查 UID、独立评分后双端看到同一张回执。

契约：`contracts/CONTRACT.md` v1.0（最终版）。

## 目录

| 路径 | 负责人 | 内容 |
|---|---|---|
| `web/` | A | React + Vite 前端（A 的 `frontend` 分支） |
| `agent/`、`fixtures/` | A | 离线规则提取器与样本 |
| `api/` | B | FastAPI、会话、任务状态机、接口 |
| `bridge/` | B | 本机 Miner Hotkey 签名与验签 |
| `validator/` | B | 独立 5×20 评分 |
| `db/` | B | SQLite 表结构与唯一约束 |
| `infra/` | B | Localnet、建网、诊断脚本 |
| `tests/` | B | 评分、状态机、API、真实签名测试 |
| `contracts/` | 共享 | 前后端契约 |
| `docs/TODO.md` | 共享 | 执行看板与 T01–T12 |

## 环境

- Python 3.11–3.14（bittensor 11.3.11 支持 `<3.15`）
- **真实链与签名推荐 Python 3.12**：`bittensor-core` 目前没有 Python 3.14 的 Windows 预编译包，3.14 会尝试从 Rust 源码构建。
- Docker Desktop（真实链）
- Node 20+（A 的前端）

```bash
# 推荐：用 uv 建 3.12 环境
uv venv .venv312 --python 3.12
uv pip install --python .venv312/Scripts/python.exe -e ".[dev]"

# 只跑 API/评分测试（不需 SDK）也可以继续用现有 .venv
.venv/Scripts/python -m pytest -q
```

## 只跑服务与测试（不需要链）

```bash
.venv/Scripts/python -m pytest -q
bash scripts/dev.sh
```

默认使用 `data/taoworld.db`。测试使用临时数据库和 FakeChain/FakeBridge，不会碰真实链。

## 启动 Localnet 并建网

### Windows 推荐：Docker Compose

Windows 的 `bittensor-core` 没有预编译包，真实链和真实签名请用 Linux 容器：

```bash
docker compose up -d chain
docker compose run --rm -e SKIP_LOCALNET=1 api bash infra/bootstrap_chain.sh
docker compose up -d api
```

- `docker compose logs -f chain` 查看出块
- Owner 管理码在 `docker compose logs api`
- 测试：`docker compose run --rm api python -m pytest -q`
- 脚本会复用 `tw-owner` 已拥有的子网，重跑不会重复建网；`FORCE_NEW_SUBNET=1` 才新建
- Localnet 镜像未启用 MEV Shield，脚本自动用真实签名的 `register_limit` 直连注册，重复执行不会重复注册
- 只想重启服务、不重新注资：`SKIP_FUNDING=1 bash infra/bootstrap_chain.sh`

已有手动容器 `taoworld-chain` / `taoworld-api` 与 Compose 二选一；切换前先 `docker rm -f taoworld-chain taoworld-api`。

### Linux/macOS 直接运行

```bash
bash infra/bootstrap_chain.sh
```

脚本依次创建 `tw-owner`、`tw-validator`、`tw-miner`，用本地 `//Alice` 注资，创建并激活子网，注册 Validator 与 Miner，最后写入 `.env.chain`。新子网的 netuid 由 `infra/find_netuid.py` 自动识别。

诊断：

```bash
bash infra/doctor.sh
```

单独启动节点：

```bash
bash infra/localnet.sh
```

链数据保存在 Docker volume `taoworld-chain`；重启用 `docker start taoworld-chain`，不要清链。

## 启动 API

```bash
bash scripts/dev.sh
```

- API：`http://127.0.0.1:8000`
- Owner 管理码：启动时在终端打印一次；也可用 `TAO_OWNER_CODE` 固定（仅本地）
- 前端：`http://127.0.0.1:5173`，Vite 把 `/api` 原样代理到 8000

## 关键接口

| 方法与路径 | 说明 |
|---|---|
| `GET /api/network` | 链状态、netuid、owner、block |
| `POST /api/owner/session` | 一次性管理码换 Owner 会话 |
| `POST /api/agent/connect` | 创建玩家会话与角色 |
| `GET /api/miner/status` | hotkey、uid、registered、registrationCost |
| `POST /api/miner/register` | 注册演示 Miner（pending 轮询 status） |
| `GET /api/owner/template` | Owner 模板（含 answerKey） |
| `POST /api/tasks` | Owner 发布任务 |
| `GET /api/tasks` | 任务列表（玩家/Owner 视图不同） |
| `POST /api/tasks/{id}/accept` | 领取/过期后重新领取 |
| `POST /api/tasks/{id}/execute` | 选择材料并提取 |
| `GET /api/tasks/{id}/result` | 轮询唯一数据源 |
| `POST /api/tasks/{id}/submit` | 确认 draftHash 后真实签名提交 |
| `GET /api/user/rewards` | XP、徽章、回执 |

完整字段、状态机与错误码见 `contracts/CONTRACT.md`。

## 安全边界

- 只监听 `127.0.0.1`，拒绝非本机来源。
- 会话 Cookie 为 HttpOnly + SameSite=Strict。
- 玩家侧响应永远不含 `answerKey`。
- 私钥、助记词、钱包文件、`.env` 不进入仓库；`.gitignore` 已覆盖。
- 签名与验签使用 `bittensor.http_auth` 的 btauth/1 实现；链或签名不可用时返回 `CHAIN_UNAVAILABLE`，绝不返回假回执。

## 分支

```text
main       集成（只在检查点合入）
├─ frontend  A 的前端与提取器
└─ b-core    B 的 api/bridge/validator/db/infra/tests
```

合并点：60 分钟（联调 1）、120 分钟（联调 2）、165 分钟（冻结）。合并后各自把 `main` 合回自己的分支。

## CI

GitHub Actions 在 push / PR 时运行三个 job：

- **Backend tests**：Python 3.12，`pytest`，包含真实 `bt.http_auth` 签名、篡改与重放测试。
- **Frontend build and Playwright**：`tsc`、`vite build`、Chromium Playwright 测试。
- **Backend image**：构建 `Dockerfile.backend`。

真实 Localnet 端到端（建网、UID、真实回执）需要 Docker 链和演示钱包，仍在演示机本地执行，不在 CI 里跑。

## Agent 接入范围

- **P0 已实现**：玩家点击“启动本机 Agent” → `POST /api/agent/connect`；B 的 `execute` 只把玩家选中的来源 `{id,label,text}` 交给 `agent.extract.extract`；`engine` 随结果返回（当前为 `rules`），界面显示执行模式与“仅访问所选材料、签名前需本人确认”；`attemptId` / `runId` / `events` 可追溯。
- **P1 未实现且按 PRD 隐藏**：一次性配对码和外部本机 Agent 脚本；未握手成功时不显示入口。
- **模型模式未启用**：没有配置模型时按 PRD 回退本地规则，页面标注“本地规则”；规则模式已覆盖比赛样本。

## 当前验证状态

- [x] Linux 容器内 **16/16** 测试通过：
  - 6 项评分（100 分、80 分错日期、伪造引文强制退回、传闻、结构缺失、交换来源）
  - 9 项 API 全流程（发布、领取、执行、复核、回执、幂等、过期重领、权限、旧草稿、未注册、篡改签名）
  - **1 项真实 bittensor 签名**：`bt.http_auth` 签名/验签、篡改拒绝、重放拒绝
- [x] A 的提取器 3/3 单元测试通过
- [x] Localnet 实际出块：`netuid = 2`，Owner UID 0，Validator UID 1，**Miner UID 2**
- [x] 真实双端流程：`TW-TASK-001` → 复核 → 真实签名提交 → `TW-0001`，100 分，`signatureVerified: true`，+100 XP
- [x] 重复提交幂等：`TW-TASK-002` 两次提交返回同一 `TW-0002`，XP 只加一次
- [x] 改名与交换来源 ID：`TW-TASK-003` → `TW-0003`，星环二号，100 分
- [x] 传闻退回：`TW-TASK-004` → `no_evidence`，无草稿、无回执
- [x] 旧草稿拒绝：`TW-TASK-005` 旧 run → `409 STALE_DRAFT`，新 run → `TW-0004`
- [x] A 的 `web/` 已合并（`4c53316`）：`npm run check`、`npm run build`、Playwright **7/7**
- [x] 真实浏览器 E2E：`node scripts/e2e_real.mjs` → `TW-TASK-007` / `TW-0006`，玩家与 Owner 同回执
- [x] T11 断链：真实停链提交 `503 CHAIN_UNAVAILABLE`、状态保持 `review`；恢复后提交通过 `TW-0007`
- [x] T03/T07/T08 自动化覆盖：未注册 `409`、错日期 80 分、伪造引文退回、篡改签名 `422` 且不写奖励
- 说明：T03/T07/T08 是 API/评分/签名层自动化证据；T01/T02/T04/T05/T06/T09/T10/T11/T12 已在真实链或真实浏览器验证。

当前演示容器：`taoworld-chain`（9944/9945）、`taoworld-api`（8000）。
