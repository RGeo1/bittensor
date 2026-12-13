// Development-only Vite adapter. No chain, wallets, signatures or awards.
import { randomUUID, createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import type { Plugin } from 'vite'
import type { Template, Snapshot, Task, Source } from './src/api'

const root = resolve('..')
const local = resolve(
  homedir(),
  '.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe',
)
const python =
  process.env.TAO_PYTHON ||
  (existsSync(local) ? local : process.platform === 'win32' ? 'python' : 'python3')
function extract(source: Source) {
  const result = spawnSync(
    python,
    [
      '-B',
      '-X',
      'utf8',
      '-c',
      'import json,sys; from agent.extract import extract; print(json.dumps(extract(json.load(sys.stdin))))',
    ],
    { input: JSON.stringify(source), encoding: 'utf8', windowsHide: true, cwd: root, timeout: 4000 },
  )
  if (result.status !== 0) throw Error('请设置 TAO_PYTHON 并检查 agent/extract.py')
  return JSON.parse(result.stdout)
}
const id = () => randomUUID().slice(0, 8)
const iso = () => new Date().toISOString()
type Entry = { template: Template; item: Task; snap?: Snapshot }
function current(entry: Entry) {
  const s = entry.snap
  if (s && s.status !== 'passed' && Date.parse(s.expiresAt!) <= Date.now()) {
    Object.assign(s, { status: 'expired', draft: null, draftHash: null })
  }
  return s
}
export function previewPlugin(): Plugin {
  const tasks = new Map<string, Entry>()
  const owners = new Set<string>()
  const players = new Set<string>()
  const netuid = Number(process.env.TAO_PREVIEW_NETUID || 10 + Math.floor(Math.random() * 90))
  const started = Date.now()
  return {
    name: 'tao-development-preview',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        function send(data: unknown, status = 200) {
          res.statusCode = status
          res.end(JSON.stringify(data))
        }
        const fail = (code = 'FORBIDDEN', message = '请先进入对应的预览会话', status = 403) =>
          send({ code, message }, status)
        const tab = req.headers['x-preview-tab']
        if (typeof tab !== 'string' || !tab || req.headers['sec-fetch-site'] === 'cross-site')
          return fail()
        const admin = req.headers['x-preview-view'] === 'owner'
        const owner = admin && owners.has(tab)
        const player = !admin && players.has(tab)
        const url = new URL(req.url!, 'http://127.0.0.1')
        const path = url.pathname
        const post = req.method === 'POST'
        if (post && req.headers.origin !== 'http://' + req.headers.host) return fail()
        try {
          let raw = ''
          for await (const part of req) {
            raw += part
            if (raw.length > 64000) return fail('SIZE', '材料过长', 400)
          }
          const b = JSON.parse(raw || '{}')
          if (path === '/network')
            return send({
              network: 'local',
              connected: true,
              active: true,
              netuid,
              genesisHash: 'preview-only',
              block: Math.floor((Date.now() - started) / 3000),
              owner: 'preview-owner-local',
              lastSyncAt: iso(),
            })
          if (post && path === '/owner/session' && admin) {
            owners.add(tab)
            return send({ role: 'owner' })
          }
          if (post && path === '/agent/connect' && !admin) {
            players.add(tab)
            return send({
              sessionId: tab,
              avatar: { name: b.nickname, hair: b.appearance, coat: b.appearance },
              engine: 'rules',
              capabilities: ['所选材料'],
            })
          }
          if (path === '/owner/template') {
            if (!owner) return fail()
            const key = url.searchParams.get('taskId')
            return send(
              key
                ? tasks.get(key)?.template
                : JSON.parse(readFileSync(resolve(root, 'fixtures/launch.json'), 'utf8')),
            )
          }
          if (path === '/tasks' && post) {
            if (!owner) return fail()
            const template: Template = b
            const key = template.answerKey
            if (
              !key.product.trim() ||
              !template.sources.some((source) => {
                const d = extract(source)
                return (
                  d.company === key.company && d.product === key.product && d.eventDate === key.eventDate
                )
              })
            )
              return fail('INVALID', '材料无法支持标准答案，请检查产品名称', 400)
            const { title, description, ttlSeconds, rewardXp } = template
            const publishedAt = iso(),
              taskId = 'DEMO-' + id()
            tasks.set(taskId, {
              template,
              item: {
                title,
                description,
                ttlSeconds,
                rewardXp,
                publishedAt,
                taskId,
                status: 'available',
                attemptId: null,
              },
            })
            return send({ taskId, netuid, publishedAt }, 201)
          }
          if (!player && !owner) return fail('UNAUTHORIZED', '会话已失效', 401)
          if (path === '/tasks')
            return send({
              items: [...tasks.values()].reverse().map((e) => {
                const s = current(e)
                return s ? { ...e.item, status: s.status, attemptId: s.attemptId } : e.item
              }),
            })
          if (path === '/miner/status' && player)
            return send({
              walletAlias: 'preview-miner',
              hotkey: 'preview-hotkey-local',
              registered: true,
              uid: 0,
              registrationCost: 0,
            })
          if (path === '/user/rewards' && player) return send({ totalXp: 0, badges: [], receipts: [] })
          const [, , taskId, op] = path.split('/')
          const entry = tasks.get(taskId)
          if (!entry) return fail('MISSING', '预览任务已重置', 404)
          const s = current(entry)
          if (!post && op === 'result' && (owner || player))
            return s ? send(s) : fail('MISSING', '尚未领取', 404)
          if (!player || !post) return fail()
          if (op === 'accept') {
            if (s && s.status !== 'expired') return send(s)
            const snap: Snapshot = {
              taskId,
              attemptId: id(),
              runId: null,
              status: 'accepted',
              expiresAt: new Date(Date.now() + entry.template.ttlSeconds * 1000).toISOString(),
              sources: entry.template.sources,
              sourceId: null,
              engine: null,
              events: [],
              draft: null,
              draftHash: null,
              score: null,
              checks: [],
              receipt: null,
              error: null,
            }
            entry.snap = snap
            return send(snap)
          }
          if (!s || s.attemptId !== b.attemptId || s.status === 'expired')
            return fail('EXPIRED', '请重新领取', 409)
          if (op === 'execute' && ['accepted', 'no_evidence', 'review', 'failed'].includes(s.status)) {
            const source = s.sources.find((x) => x.id === b.sourceId)
            if (!source) return fail()
            const runId = id()
            Object.assign(s, {
              engine: 'rules',
              runId,
              sourceId: source.id,
              status: 'running',
              draft: null,
              draftHash: null,
              error: null,
            })
            s.events.push({ at: iso(), message: '正在查证 ' + source.label })
            send({ runId, status: 'running' }, 202)
            setImmediate(() => {
              try {
                const draft = extract(source)
                if (current(entry) !== s || s.status !== 'running') return
                if (draft.error) {
                  s.status = 'no_evidence'
                  s.error = { code: 'NO_EVIDENCE', message: '没有找到已正式发布的证据' }
                } else {
                  s.status = 'review'
                  s.draft = draft
                  s.draftHash = createHash('sha256')
                    .update(JSON.stringify(draft, Object.keys(draft).sort()))
                    .digest('hex')
                }
                s.events.push({ at: iso(), message: s.error?.message || '已提取原句，请复核' })
              } catch (e) {
                s.status = 'failed'
                s.error = { code: 'RULES', message: String(e) }
              }
            })
            return
          }
          if (op === 'submit' && s.runId === b.runId && s.draftHash === b.draftHash && b.confirmed) {
            if (s.status === 'passed') return send(s)
            if (s.status !== 'review') return fail()
            s.status = 'passed'
            s.score = 100
            s.receipt = {
              receiptId: 'PREVIEW-' + id(),
              network: 'local',
              netuid,
              taskId,
              attemptId: s.attemptId!,
              runId: b.runId,
              minerUid: 0,
              membershipCheckedAtBlock: null,
              signatureVerified: false,
              engine: 'rules',
              score: 100,
              passed: true,
              xpGranted: 0,
              settlement: 'app_only',
            }
            s.events.push({ at: iso(), message: '预览完成，未签名、未发放 XP' })
            return send(s)
          }
          return fail('STALE_DRAFT', '草稿已变化，请重新查证', 409)
        } catch (e) {
          return fail('PREVIEW', String(e), 400)
        }
      })
    },
  }
}
