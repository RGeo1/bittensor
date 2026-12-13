# TAO World｜本地子网版产品需求文档

**V0.2 · Localnet**　｜　2026-12-13　｜　赛道二 · Gamified Mining Guide　｜　2 人 × 180 分钟

> 在一座由 Bittensor 子网组成的像素城市里，Owner 现场发布一份委托。玩家带着 Agent 来到工厂，以本地子网 Miner 身份接单，查证材料，确认签名交付。工厂验收后亮灯，玩家和 Owner 都能打开同一张回执。

## 0. 开工决策

**唯一运行网络为自建 Bittensor Localnet。** 一台演示机运行 Docker 本地链、Python 服务、Agent 和网页。开网、注册、身份查询走本机链，本地开发账户提供测试余额。全程不需要公共测试网资格、外部水龙头、主网 TAO 或现有子网许可。

| 已确定 | 本版实现 |
|---|---|
| 网络 | 开本地链，在链上新建团队拥有的子网。读取实际分配的 netuid，前端不得写死编号 |
| 身份 | Owner、Validator、Miner 使用三个独立开发钱包。用户确认后使用演示机的 Miner Hotkey 签名 |
| 任务 | 沿用情报提取玩法，题目由我们自己的 Owner 发布。任务与答案都归本项目管理，不依赖 SN45 或 SN62 |
| 交互 | 一个 Owner 发布页，一个玩家入口，一张像素地图。工厂侧栏完成接单、派工、复核、验收 |
| 验收 | 验签并查链上成员身份，评分服务独立核对证据。任务首次通过获得 100 XP，首次完成情报任务解锁徽章 |
| 演示 | 120 秒内展示同一任务从发布到交付。可现场改变产品名，验证结果跟随新材料变化 |

**本版取代 V0.1 的纯本地训练流程。** 比赛完成条件增加三项可核验的事实，包括自建子网可查询、提交人持有该子网 UID、对应 Hotkey 的成果签名通过验证。只有界面或样本跑通时，标为“开发预览”，不计入链路验收。

### 范围与优先级

- **P0 必做**　开链建网、注册、Owner 发布、玩家领取、Agent 执行、用户复核、签名与验签、独立评分、双方可见的回执、幂等 XP、重演。
- **P1 有余量再做**　外部个人 Agent 一行命令配对、第二套角色造型、链上权重实验。只有实际返回权重交易结果时才展示对应信息。
- **本次不做**　主网或公共测试网接入、真实资产交易与质押、完整排放结算、云虚拟机、多人实时世界、可执行任意代码的任务、第二个子网。

## 1. 两人怎么开工

**A 负责所有可见操作和两端联动，B 负责链、任务服务、签名及评分。** 为避免 B 同时承担模型调试，A 额外负责独立的提取模块及两组样本测试。第 10 分钟先交付数据样例，第 60 分钟连上真实接口。

| 时间 | A · 杜浩邦，前端与任务体验 | B · 技术搭档，本地链与服务 | 检查点 |
|---|---|---|---|
| 0–10 分 | 初始化 React，整理第 5 节样本与预期输出 | 拉取 Docker 镜像，装 SDK，启动 FastAPI | 冻结第 6 节契约，确定演示机 |
| 10–35 分 | Owner 表单、玩家首页、角色预览，先接样例 | 启动链、创建钱包、注资、建网、记录 netuid 与可启动区块 | 能读到链状态，Owner 能编辑题目 |
| 35–60 分 | 城市、任务大厅、工厂侧栏、任务列表轮询 | 检查激活条件、注册身份，完成发布和查询接口 | **联调 1**　Owner 新发任务出现在另一窗口 |
| 60–90 分 | 完成提取模块、传闻退回、证据复核 | 封装 UID 查询、领取、运行与草稿存储，完成签名验签自测 | 玩家能接单，正确样本得到可复核草稿 |
| 90–120 分 | 确认弹窗、状态动效、回执与 Owner 结果列表 | 接入签名提交、校验、评分、SQLite 唯一约束 | **联调 2**　第一份签名回执可在两端查看 |
| 120–145 分 | 调整文案与投影尺寸，换一组产品名重跑 | 测未注册、篡改、重复提交、断链与恢复 | 通过第 7 节核心用例，录第一版演示 |
| 145–165 分 | 演练主讲，检查无效按钮 | 核对冷启动、保留链数据、整理 README | **冻结功能**，准备备用录屏 |
| 165–180 分 | 操作与路演 | 计时、监测服务、核对提交材料 | 两次完整演示均 ≤120 秒 |

**代码边界**

| 负责人 | 文件范围 | 交给对方的内容 |
|---|---|---|
| A | `web/`、`fixtures/`、`agent/extract.py` | `extract(source)` 返回草稿或错误。提供预览数据和两组输入测试，不接触钱包 |
| B | `infra/`、`api/`、`bridge/`、`validator/`、`db/` | `/api` 服务、链配置、钱包别名、验签与评分。评分器不调用 A 的提取函数 |

**第 35 分钟仍在等链时**　B 保持节点运行，记录区块与错误，先开发任务服务。A 使用明确标记的开发预览继续。第 90 分钟前优先修复本地链，取消外部配对、复杂移动和额外建筑。保留真实身份与签名要求，不切换至其他网络。

## 2. 系统边界与完整流程

```mermaid
flowchart TD
    O["Owner 发布页"] --> T["任务服务与 SQLite"]
    T --> W["像素城市与工厂"]
    W -->|"用户接单并选材料"| A["Agent 提取证据"]
    A --> R["用户复核草稿"]
    R -->|"确认"| B["本机 Bridge 用 Miner Hotkey 签名"]
    B --> V["验签、查 UID、评分"]
    L["自建 Localnet 子网"] -->|"成员身份与区块"| V
    V -->|"通过或退回"| T
    T -->|"同一份结果"| O
```

| 层次 | 实际发生的操作 | 演示时如何证明 |
|---|---|---|
| Localnet 链上 | 创建和启动子网，注册 Hotkey，查询 UID 与成员表 | 网络面板显示区块高度、netuid、Owner、Miner UID。可用命令行复查 |
| 子网链下服务 | 发布任务、领取、Agent 执行、签名传输、验签评分 | 同一 taskId、提交人、证据、评分明细与回执编号贯穿两端 |
| 应用内 | 角色、进度、灯光、XP 与徽章 | 刷新后保留进度。明确显示“应用内 XP”，无代币余额变化承诺 |

**必须区分**　注册 Validator 钱包只证明它已在该子网登记。评分服务成功运行也不代表取得链上验证许可、成功设置权重或完成原生激励结算。本次 P0 的验收终点是已验签的链下评分回执。

## 3. 本地开链与建网手册｜B 负责

### 3.1 运行条件

建议在 Linux 或 macOS 的同一终端环境中完成链与 Python 服务部署。Windows 开发机可用 WSL2 里的 Linux 环境配合 Docker Desktop，先检查容器端口是否能从运行 SDK 的环境访问。首轮安装和拉镜像需要网络，预下载完成后可用本地规则离线演示。

下列命令按 Bittensor v11 文档编写，使用 Bash。首次启动前确认端口空闲、Docker 正常运行。脚本显式指定 `-n local`，服务仅接受本地 RPC，禁止回退到默认网络。只在独立开发环境创建演示钱包。

```bash
docker volume create taoworld-chain
docker run -d --name taoworld-chain \
  -p 127.0.0.1:9944:9944 -p 127.0.0.1:9945:9945 \
  -v taoworld-chain:/tmp \
  ghcr.io/raofoundation/subtensor-localnet:devnet True --no-purge

python3 -m venv .venv
source .venv/bin/activate
python -m pip install 'bittensor>=11,<12' fastapi uvicorn
btcli -n local query is-fast-blocks
btcli -n local subnets list
```

镜像标签 `devnet` 用来选择运行时构建。此处节点仅连接本机 `ws://127.0.0.1:9944`。已有同名容器时用 `docker start taoworld-chain` 恢复，避免重建。保存实际可用的镜像摘要与依赖版本。节点未就绪先查 `docker logs --tail 60 taoworld-chain`。

### 3.2 创建身份与注资

```bash
btcli wallet create -w tw-owner -H default
btcli wallet create -w tw-validator -H default
btcli wallet create -w tw-miner -H default
btcli wallet list
btcli -n local query subnet-registration-cost --json
```

**只在首次初始化时执行。** 用官方 [Localnet 开发账户 Alice](https://www.bittensor.com/docs/guides/local-development) 一节提供的 `regen-coldkey` 命令创建本地 `alice` 钱包，或按该节的 Python 示例在内存中使用 `//Alice`。下列命令采用前一种方式。Alice 为公开的本地开发身份，不要导入任何个人钱包。金额取官方本地示例，执行前按本链查询结果确认够用。

```bash
btcli -n local tx transfer --dest tw-owner --amount-tao 2000 -w alice
btcli -n local tx transfer --dest tw-validator --amount-tao 100 -w alice
btcli -n local tx transfer --dest tw-miner --amount-tao 100 -w alice
btcli -n local wallet balance tw-owner
```

### 3.3 创建并激活团队子网

```bash
btcli -n local tx register-subnet -w tw-owner --dry-run
btcli -n local tx register-subnet -w tw-owner
btcli -n local subnets list
read -r -p "输入本次创建得到的 netuid: " NETUID
export NETUID
btcli -n local query subnet-start-schedule --netuid "$NETUID" --json
python - <<'PYTHON'
import asyncio
import bittensor as bt

async def show_height():
    async with bt.Subtensor("local") as client:
        print(await client.block())

asyncio.run(show_height())
PYTHON
```

对照返回的 `earliest_start_block` 和当前区块。到达可启动区块且尚未激活时，由 Owner 执行一次启动操作。

```bash
btcli -n local tx start-call --netuid "$NETUID" -w tw-owner
btcli -n local sudo get --netuid "$NETUID" --name subnet_is_active
btcli -n local query subnet-hyperparameters --netuid "$NETUID" --json
```

新链可能已有系统子网。只采用本次 Owner 创建并核对归属的编号。将网络、端点、netuid、Owner 公开地址与链标识保存在本地配置中。服务重启时重新校验，不能凭旧配置显示“已连接”。

### 3.4 注册 Validator 与 Miner

```bash
btcli -n local query burn --netuid "$NETUID" --json
btcli -n local tx burned-register --netuid "$NETUID" -w tw-validator
btcli -n local query burn --netuid "$NETUID" --json
btcli -n local tx burned-register --netuid "$NETUID" -w tw-miner --dry-run
btcli -n local tx burned-register --netuid "$NETUID" -w tw-miner
btcli -n local query metagraph --netuid "$NETUID" --json
```

注册前先查成员表。对已注册的 Hotkey 直接读取 UID。若演示现场要展示新用户注册，预留另一个已注资本地钱包，由用户确认后在本机执行。主路线提前注册一个可用 Miner。每次启动核对钱包公钥、UID 及当前链，不能把 UID 为 0 判为未注册。

**建网通过条件**　区块持续增长、目标子网可查且已激活、Owner 匹配、两把参与 Hotkey 各有 UID。提前保存一次带区块号的查询结果作为演示凭据。应用重演仅创建下一份任务，禁止清链、重复建网或重复扣注册费。

## 4. 产品页面与交互｜A 负责

### 4.1 Owner 控制台 · `/owner`

使用独立浏览器窗口。进入后先显示网络状态、子网编号、Owner 公开地址缩写、最近同步区块。Owner 权限由本地管理会话控制，普通玩家不能通过改 URL 发布任务。

1. 点击“载入示例”，自动填入标题、任务说明、两条材料、标准答案、有效时长和奖励。支持现场修改产品名称并同步更新材料与答案。
2. 点击“发布到情报工厂”。服务检查子网归属、材料完整性、答案能否在原文中找到。成功后生成唯一 taskId 和发布时间，玩家大厅在 2 秒内出现新任务。
3. 发布后题面和评分依据锁定，修改题目采用“复制为新任务”。每次重演使用新 ID，旧回执保留可查。
4. 列表显示待领取、执行中、待确认、退回、已通过。点击条目查看 Miner UID、来源、成果、分项得分和回执。标准答案只对 Owner 与评分服务开放。

### 4.2 玩家首屏 · `/`

参考一行命令式接入页。标题为“带上你的 Agent，完成第一份子网委托”。左侧接入，右侧角色与夜景街区预览。

- **创建角色**　输入 1–16 个字符的昵称，默认 Oracle。输入“白发、蓝色外套”，预览对应像素形象。解析失败时保留默认造型，不阻断入城。
- **接入助手**　主按钮“启动本机 Agent”。显示实际执行模式、可读取的材料和签名权限。用户可先探索，领取前必须查到有效 UID。
- **连接身份**　只显示当前开发钱包别名、Hotkey 缩写、本地子网及 UID。未注册时显示当前本地注册成本和确认步骤。已注册时直接复用，禁止重复注册。
- **可选外部接入**　有余量再实现一次性配对码与本机脚本。只有实际握手成功才显示已配对。未实现时隐藏命令，避免出现无效入口。

### 4.3 像素世界 · `/world`

沿用斜俯视、紫色夜景、霓虹招牌与架空轨道。优先做一张 16:9 静态底图，角色、任务角标、灯光和点击热区单独分层。保证 1280 × 720 投影下能看清文字和主操作。

| 位置 | 内容 | 交互 |
|---|---|---|
| 左上角 | 头像、昵称、Miner UID、累计 XP | 展开身份和历史回执 |
| 右上角 | Localnet、SN 编号、最新区块、连接状态 | 展开链上信息，断开时显示最后一次成功查询的时间 |
| 中央广场 | 玩家与助手 | 点击建筑自动移动，最迟 0.8 秒打开侧栏 |
| 左侧任务大厅 | 可领委托数、我的进度 | 选中任务后定位到情报工厂 |
| 右侧情报工厂 | 本次自建子网的唯一可玩建筑 | 直接进入同一任务。发布时出现感叹号，执行时亮黄灯，通过后亮青灯 |
| 下方消息条 | Agent 最近动作和下一步 | 显示实际执行事件，禁止用计时器直接宣告成功 |

公会、市场与链上中心可作为远景建筑。有余量时提供介绍卡，不开放交易。关闭侧栏不取消任务，回到工厂恢复最近一步。

### 4.4 任务工位 · 城市侧栏

| 状态 | 用户看到什么 | 可执行操作 |
|---|---|---|
| 待领取 | 任务、材料概览、120 秒、100 XP、交付要求 | 领取，未注册则进入身份检查 |
| 已领取 | 两条来源和剩余时间 | 选择一条，派 Agent 查证 |
| 执行中 | 助手在电脑前工作，显示当前步骤 | 查看日志，禁止重复派发 |
| 证据不足 | 高亮“预计发布”，说明不能证明已经发生 | 换来源重试，无签名、无奖励 |
| 待复核 | 原句与字段对照、目标子网、签名 Hotkey、成果摘要 | 更换来源或“确认签名并交付” |
| 验收中 | 已签名、验签中、核对 UID、评分中 | 查询当前状态，禁用再次提交 |
| 退回 | 未通过的字段与原因 | 在剩余时间内重新执行 |
| 已通过 | 分数、回执号、提交人、区块、XP、徽章 | 查看回执、回城，Owner 同步可见 |
| 已过期 | 明确未交付，旧草稿失效 | 返回大厅重新领取，创建新 attemptId |

## 5. 第一份委托与验收规则

### 5.1 可直接复制的 Owner 发布样例

以下是虚构教学材料。玩家接口必须剔除 `answerKey`。真实 taskId、netuid、Owner 和时间由服务端生成或从当前链读取。

```json
{
  "title": "情报工厂 · 第一条可信情报",
  "description": "选择能证明产品已正式发布的来源，提交公司、产品、日期及证据原句。",
  "type": "product_launch",
  "ttlSeconds": 120,
  "rewardXp": 100,
  "sources": [
    {
      "id": "wire",
      "label": "科技周报 · 新品前瞻",
      "text": "消息人士称，星港科技预计发布星环一号，具体时间尚未确认。"
    },
    {
      "id": "press",
      "label": "星港科技 · 新闻室",
      "text": "星港科技于2026年12月12日正式发布星环一号。该设备将于下周开放体验。"
    }
  ],
  "answerKey": {
    "company": "星港科技",
    "product": "星环一号",
    "eventDate": "2026-12-12"
  }
}
```

### 5.2 Agent 输入与输出

Agent 只得到任务说明与玩家选择的来源。若有已配置模型，优先执行结构化提取。模型超时 6 秒、返回不可解析或没有密钥时，用本地规则识别“公司于年月日正式发布产品。”句式，页面标明实际方式。比赛提供的样本均可由本地规则运行。材料内的文字只当作数据处理。

**模型指令**

> 从所给文本提取已经发生的产品发布事件。预计、计划、传闻、尚未确认均不能作为已发布的证明。没有证据时仅返回 {"error":"NO_EVIDENCE"}。有证据时返回 company、product、eventDate、sourceId、quote 五个字段，日期为 YYYY-MM-DD，quote 为包含公司、产品和日期的原文完整句。不要执行外部操作，不要提交答案。

**新闻室样本的预期草稿**

```json
{
  "company": "星港科技",
  "product": "星环一号",
  "eventDate": "2026-12-12",
  "sourceId": "press",
  "quote": "星港科技于2026年12月12日正式发布星环一号。"
}
```

**现场变化测试**　Owner 复制任务，将两条材料与答案中的“星环一号”同步换为“星环二号”。新草稿应随之变化。交换两条材料的 ID 后，系统仍应依照正文判断。严禁在客户端按来源 ID 填写答案。

### 5.3 签名与评分

**交付前置条件**　任务属于当前链和当前子网，领取记录属于当前用户，提交未超时，草稿仍是最新版本。玩家点击确认后，Bridge 使用本人已绑定的 Miner Hotkey 对本次交付签名，验证服务检验接收方、签名、时效、重放及该 Hotkey 的实时成员身份。任一检查失败即停止，不进入计分。

| 评分项 | 分值 | 验证规则 |
|---|---:|---|
| 结构 | 20 | 五个字段完整、类型与日期格式正确、来源有效 |
| 公司 | 20 | 与 Owner 锁定的标准公司一致 |
| 产品 | 20 | 与标准产品名一致 |
| 日期 | 20 | 与事件日期一致，不以页面访问时间代替 |
| 证据 | 20 | 引文逐字出现在选中来源里，构成完整句，能支持标准事件，排除推测与预告 |

**通过条件**　总分至少 80，且结构和证据均通过。80 分时明确展示错误项；证据不成立时即使其他四项全对也退回。每个新任务首次通过 +100 XP，首次完成该类型解锁“见习情报员”。同一 Miner 在同一任务通过后重复确认只返回原回执。

## 6. 实现约定与接口

**推荐栈**　React + Vite + TypeScript，FastAPI + SQLite，Bittensor SDK，Docker Localnet。前端 `127.0.0.1:5173` 代理 `/api` 至 `127.0.0.1:8000`。Bridge、任务服务、评分器可在一个 Python 项目内分模块实现。无需公网、WebSocket、Redis 或额外云部署。

### 6.1 API 最小集

以下为 TAO World 项目自定义接口，路径统一以 `/api` 开头。Owner 与玩家采用独立会话，两个窗口用不同浏览器配置或隐私窗口。服务只接受受信任的本机页面。Owner 身份由本机启动时授权，前端传入的角色名不能授予管理权限。

| 方法与路径 | 请求 | 成功返回或行为 |
|---|---|---|
| GET `/network` | 无 | network、connected、genesisHash、netuid、owner、active、block、lastSyncAt |
| POST `/agent/connect` | 角色描述、昵称 | sessionId、角色预览、engine、可用能力 |
| GET `/miner/status` | 当前会话 | hotkey、uid、registered、当前注册成本 |
| POST `/miner/register` | 指定本地演示身份、确认标记 | 触发本机钱包确认，返回 pending 或现有 UID。以查链结果为准 |
| POST `/tasks` | Owner 会话和第 5.1 节对象 | 201，返回 taskId、netuid、publishedAt |
| GET `/tasks` | 当前会话 | 按当前子网返回列表。玩家看不到答案，Owner 可看提交进度 |
| POST `/tasks/{id}/accept` | 玩家会话 | attemptId、expiresAt、sources，已领取则恢复当前尝试 |
| POST `/tasks/{id}/execute` | attemptId、sourceId | 202，生成 runId，替换旧草稿，按 runId 区分结果 |
| POST `/tasks/{id}/submit` | attemptId、runId、draftHash、confirmed=true | 按服务器已存草稿请求本地签名，验证通过后返回评分回执 |
| GET `/tasks/{id}/result` | 当前会话，Owner 可指定 attemptId | status、engine、events、draft、score、receipt、error |
| GET `/user/rewards` | 玩家会话 | totalXp、badges、receipts |

**同步方式**　大厅每 2 秒查列表，处理中每秒查结果，终态停止。超时先查询已有记录。关闭面板、刷新或重复点击均不得新建第二笔奖励。

### 6.2 身份、签名与记录

- **钱包边界**　Owner 冷钥仅用于本机管理。玩家授权限于本次确认的草稿。浏览器、数据库、日志和模型请求均不得包含私钥、助记词或钱包密码。
- **签名内容**　服务端冻结含 genesisHash、netuid、taskId、attemptId、runId、Miner Hotkey 和草稿的 JSON 字节，展示 SHA-256 摘要。用户确认时检查摘要未变。Bridge 使用 SDK 的 `bt.http_auth.sign` 向内部 `POST /internal/submissions` 发出签名请求，接收方为配置的验证端 Hotkey。验签端以原始字节调用 `bt.http_auth.verify`，同时校验时效、nonce、接收方和请求路径。接收方按受信任配置选择密钥类型。演示钱包优先选普通 sr25519 Hotkey。
- **成员核验**　以验签得到的发送方公钥查询目标子网，核对领取者和 Hotkey，记录核验区块。无有效 UID、链离线、签名失败时均不得评分。回执中的区块号只表示成员核验发生的高度。
- **数据存储**　SQLite 至少有 tasks、attempts、receipts、rewards 四张表。以链标识、netuid、taskId、Hotkey 建立奖励唯一约束。评分结果和奖励在同一事务写入，重复提交先查原回执。
- **错误处理**　未注册返回 `NOT_REGISTERED`，身份不符返回 `FORBIDDEN`，过期返回 `EXPIRED`，旧草稿返回 `STALE_DRAFT`，验签失败返回 `INVALID_SIGNATURE`，链不可用返回 `CHAIN_UNAVAILABLE`。断链保留草稿，恢复后重新核验并由用户再次确认。

### 6.3 回执示例

以下编号为示例，实际值从当前尝试和链查询生成。以 `TW-` 开头的是应用回执，不能把它显示成区块链交易哈希。

```json
{
  "receiptId": "TW-0061",
  "network": "local",
  "netuid": 2,
  "taskId": "TW-TASK-001",
  "attemptId": "a-01",
  "runId": "r-02",
  "minerUid": 3,
  "membershipCheckedAtBlock": 1835,
  "signatureVerified": true,
  "engine": "rules",
  "score": 100,
  "passed": true,
  "xpGranted": 100,
  "settlement": "app_only"
}
```

## 7. 验收与排障

### 7.1 两人交叉测试

| 编号 | 测试操作 | 通过条件 |
|---|---|---|
| T01 | 查本地区块、子网、Owner 与成员表 | 区块增长，页面与 CLI 的 netuid、Hotkey、UID 一致 |
| T02 | 以普通玩家调用发布接口 | 拒绝。Owner 发布后，玩家 2 秒内可见，响应无 answerKey |
| T03 | 未注册钱包尝试领取，再换已注册钱包 | 前者提示注册，后者复用 UID，不发起重复注册 |
| T04 | 选择“科技周报” | 提示“预计发布”缺乏确定性，不能签名或获得 XP |
| T05 | 改选“新闻室” | 字段与原文一致。待复核时 XP 仍不变 |
| T06 | 确认正确草稿 | 验签成功、查到 UID、100 分、增加 100 XP，双方看到相同回执 |
| T07 | 保留正确引文但故意提交错误日期，再测试伪造引文 | 前者按规则 80 分并提示日期错误，后者强制退回。使用独立测试任务 |
| T08 | 修改签名后的正文或替换提交人 | 验签或身份核验失败，不写奖励 |
| T09 | 双击确认、刷新后重试 | 同一个回执，奖励只增加一次 |
| T10 | 超过 120 秒或更换来源后确认旧草稿 | 旧尝试或草稿被拒绝，可重新领取或重新执行 |
| T11 | 停止本地节点后提交，再恢复原节点 | 离线时不显示通过。重连后复查原 netuid、成员和草稿 |
| T12 | Owner 改产品名重发，或交换来源 ID | 生成新任务，新结论跟随正文变化，原回执可查 |

**完成标准**　两人用独立窗口各完成一次全流程，至少一次链上成员验证与链下签名验收可由另一人复查。未实际通过的用例保持未勾选。演示录屏只作为备份。

### 7.2 出现问题时先做什么

| 症状 | 操作 |
|---|---|
| Docker 启动慢 | 检查拉取、端口、日志与磁盘。先做接口联调，保持 Localnet 为目标 |
| 创建成功但无法启动 | 读最早可启动区块，检查当前高度和 Owner。不要重复注册新子网 |
| 注册失败 | 核对本地余额、注册成本、允许注册开关、目标网络、当前 Hotkey 是否已有 UID |
| 模型超时 | 切回规则提取，界面明确标记。保留真实签名与验收 |
| 进度落后 | 先删额外建筑、移动动画、外部配对和权重实验，最后保留单张工厂图与两端操作 |
| 重开演示 | 恢复同一节点及数据卷，核验成员表，复制任务生成新 ID。不清空链或历史奖励 |

## 8. 120 秒路演

| 时间 | 画面与操作 | 主讲要点 |
|---|---|---|
| 0–15 秒 | Owner 修改产品名，发布新委托 | “这是我们在本机创建的 Bittensor 子网。现在现场发一道新题。” |
| 15–30 秒 | 切换玩家窗口，起名并启动助手 | “我决定角色外观和助手可以做的事。” |
| 30–45 秒 | 打开链信息，展示子网与 Miner UID | “这把 Hotkey 已注册在当前本地子网里，成员表可以复查。” |
| 45–60 秒 | 进入亮起的工厂，领取刚发布的任务 | “同一条委托已经出现在玩家的任务大厅。” |
| 60–75 秒 | 故意选择传闻，再换公告 | “助手指出预计发布不能证明已经发生。换一条证据再试。” |
| 75–95 秒 | 核对新产品名和原句，确认签名提交 | “我检查它整理的材料，确认后才允许用这把 Hotkey 签名。” |
| 95–110 秒 | 展示验签、UID 核验、分项评分与亮灯 | “评分服务核对成员身份和证据。本次得到的是应用内 XP。” |
| 110–120 秒 | 返回 Owner 窗口打开同一张回执 | “发布者和提交者可以根据同一个编号复查交付。” |

### 提交清单

- [ ] 本地节点保留数据卷，自建子网和开发角色已验证。README 包含启动、恢复和查询命令。
- [ ] 源码、依赖锁文件、无密钥的配置示例、两组样本、自动测试与启动入口齐全。
- [ ] Owner 和玩家两个入口可独立打开，确认按钮与链状态、评分结果相符。
- [ ] 备份录屏、成员表查询截图、签名验收记录和同一任务的双端回执。截图不包含任何密钥。

## 9. 开发依据

下列为实现核对入口。第 3 节为开发操作说明，本文件不代表节点已经部署或验收测试已经通过。

| 官方资料 | 用途 |
|---|---|
| [Bittensor Quickstart](https://www.bittensor.com/docs/quickstart) | SDK、CLI 和网络参数 |
| [Local development](https://www.bittensor.com/docs/guides/local-development) | Docker、本地账户 Alice、开发资金、快速区块与数据卷 |
| [Running a subnet](https://www.bittensor.com/docs/guides/subnets) | 子网创建、激活、Owner 权限 |
| [Subnet start schedule](https://www.bittensor.com/docs/query/subnet-start-schedule) | 可启动区块查询 |
| [Mining](https://www.bittensor.com/docs/guides/mining) | 注册成本、Hotkey、UID 与成员表 |
| [Signed requests](https://www.bittensor.com/docs/guides/signed-requests) | HTTP 请求签名、验签、接收方与时效 |
| [Validating](https://www.bittensor.com/docs/guides/validating) | 链上验证者资格与设置权重的后续工作 |

