# TAO World · Localnet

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

先启动 Docker Desktop，然后：

```bash
bash infra/bootstrap_chain.sh
```

脚本依次创建 `tw-owner`、`tw-validator`、`tw-miner`，用本地 `//Alice` 注资，创建并激活子网，注册 Validator 与 Miner，最后写入 `.env.chain`。中途需要输入本次创建的 `netuid`。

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

## 当前验证状态

- [x] 评分模块 6 项测试通过（100 分、80 分错日期、伪造引文强制退回、传闻、结构缺失、交换来源）
- [x] API 全流程 7 项测试通过（发布、领取、执行、复核、签名替身、回执、幂等、过期重领、权限、旧草稿）
- [x] A 的提取器 3 项单元测试通过
- [ ] 真实 bittensor 签名往返（等待 SDK 安装完成）
- [ ] Docker Localnet 建网与注册（Docker daemon 未启动）
- [ ] A 的 `web/` 前端联调（尚未交付）
