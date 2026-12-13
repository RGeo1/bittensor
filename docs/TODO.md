# TAO World · 执行看板

契约：`contracts/CONTRACT.md` v1.0（最终版）

## 分支

| 分支 | 用途 | 负责人 |
|---|---|---|
| `main` | 集成分支，只在检查点合入 | B |
| `b-core` | `api/`、`bridge/`、`validator/`、`db/`、`infra/`、`tests/` | B |
| `frontend` | `web/`、`fixtures/`、`agent/` | A |

合并点：60 分钟（联调 1）、120 分钟（联调 2）、165 分钟（冻结）。合并后各自把 `main` 合回自己的分支。

## B 端 P0

- [x] `db/schema.sql`：tasks / players / attempts / runs / receipts / rewards，含奖励唯一约束
- [x] `validator/scoring.py`：5 项各 20 分，≥80 且结构与证据必过
- [x] `api/store.py`：SQLite 事务与查询
- [x] `api/security.py`：Owner 一次性管理码、玩家会话、HttpOnly Cookie
- [x] `api/service.py`：发布、领取、执行、复核、提交、评分、回执、幂等
- [x] `api/routes.py` + `api/main.py`：13 个接口
- [x] `api/chain.py`：Localnet 适配器，真实链验证通过
- [x] `bridge/signing.py`：`bt.http_auth.sign/verify` 真实签名，真实链验证通过
- [x] `infra/`：开链、建网、注册、诊断脚本，实际执行通过
- [x] `tests/`：Linux 容器内 16 passed（含真实签名）
- [x] `README.md`、`.env.example`、启动脚本

当前本地测试：`pytest` 15 passed + 1 skipped（3.14）+ 容器内 16 passed（3.12，含真实签名）；A 的提取器 3 passed；前端 Playwright 7 passed。
真实链路证据：netuid 2；Owner UID 0；Validator UID 1；Miner UID 2；`TW-0001`–`TW-0006`。
真实浏览器 E2E：`node scripts/e2e_real.mjs` → `TW-TASK-007` / `TW-0006`，玩家与 Owner 同回执。

## 验收（PRD 第 7 节）

- [x] T01 区块增长，页面与 CLI 的 netuid/hotkey/UID 一致（netuid 2；UID 0/1/2）
- [x] T02 玩家不能发布；Owner 发布后 2 秒可见；无 answerKey（API 已验证）
- [x] T03 未注册提示注册；已注册复用 UID（含 0）（API 单测：未注册 409；真实链 UID 0/2）
- [x] T04 传闻返回“证据不足”，不能签名/得 XP（真实链 `no_evidence`，无草稿/回执）
- [x] T05 新闻室字段与原文一致；复核时 XP 不变
- [x] T06 确认后验签、UID、100 分、+100 XP、双端同回执（TW-0001；真实浏览器 TW-0006）
- [x] T07 错日期 80 分通过并提示；伪造引文强制退回（评分单测）
- [x] T08 篡改正文或提交人，验签/身份失败，不写奖励（签名单测 + API 篡改签名 422）
- [x] T09 双击/刷新重试，同一回执，XP 只加一次（TW-0002）
- [x] T10 超时或旧草稿被拒绝，可重新领取/执行（真实链旧 run `STALE_DRAFT`，新 run 通过）
- [x] T11 断链不显示通过；恢复后复查 netuid/成员/草稿（真实停链 503/review，恢复后 TW-0007）
- [x] T12 改名重发或交换来源 ID，新任务跟随正文，旧回执可查（TW-0003，星环二号）

## 检查点

- [x] 60 分钟：Owner 新任务出现在玩家窗口（API 已验证）
- [x] 120 分钟：第一份签名回执两端可见（TW-0001）
- [ ] 165 分钟：冻结功能，录制备份
