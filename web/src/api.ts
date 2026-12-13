export type Network = {
  network: 'local'
  connected: boolean
  genesisHash: string | null
  netuid: number | null
  owner: string | null
  active: boolean | null
  block: number | null
  lastSyncAt: string | null
}
export type Miner = {
  walletAlias: string | null
  hotkey: string | null
  uid: number | null
  registered: boolean
  registrationCost: number
}
export type Agent = {
  sessionId: string
  avatar: { name: string; hair: string; coat: string }
  engine: 'rules' | 'model'
  capabilities: string[]
}
export type Source = { id: string; label: string; text: string }
export type Template = {
  title: string
  description: string
  type: 'product_launch'
  ttlSeconds: number
  rewardXp: number
  sources: Source[]
  answerKey: { company: string; product: string; eventDate: string }
}
export const states = {
  available: '待领取',
  accepted: '已领取',
  running: '执行中',
  no_evidence: '证据不足',
  review: '待复核',
  validating: '验收中',
  rejected: '已退回',
  passed: '已通过',
  expired: '已过期',
  failed: '执行失败',
}
export type Status = keyof typeof states
export type Task = Pick<Template, 'title' | 'description' | 'ttlSeconds' | 'rewardXp'> & {
  taskId: string
  publishedAt: string
  status: Status
  attemptId: string | null
}
export type Receipt = {
  receiptId: string
  network: 'local'
  netuid: number
  taskId: string
  attemptId: string
  runId: string
  minerUid: number
  membershipCheckedAtBlock: number | null
  signatureVerified: boolean
  engine: string
  score: number
  passed: boolean
  xpGranted: number
  settlement: 'app_only'
}
export type Snapshot = {
  taskId: string
  attemptId: string | null
  runId: string | null
  status: Status
  expiresAt: string | null
  sources: Source[]
  sourceId: string | null
  engine: 'rules' | 'model' | null
  events: { at: string; message: string }[]
  draft: (Template['answerKey'] & { sourceId: string; quote: string }) | null
  draftHash: string | null
  score: number | null
  checks: { key: string; points: number; passed: boolean; message: string }[]
  receipt: Receipt | null
  error: { code: string; message: string } | null
}
export type Rewards = { totalXp: number; badges: string[]; receipts: Receipt[] }
export const preview = import.meta.env.DEV && import.meta.env.VITE_DEMO_MODE === 'preview'
const bus = preview ? new BroadcastChannel('tao-preview') : null
export function onChange(refresh: () => void) {
  bus?.addEventListener('message', refresh)
  return () => bus?.removeEventListener('message', refresh)
}
export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
  ) {
    super(message)
  }
}
export const message = (e: unknown) => (e instanceof Error ? e.message : '请求失败，请重试')
const path = (id: string) => '/tasks/' + encodeURIComponent(id)
let serverOffset = 0
export const now = () => Date.now() + serverOffset
async function request<T>(url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (preview) {
    const tab = (sessionStorage.previewId ||= crypto.randomUUID())
    headers['X-Preview-Tab'] = tab
    headers['X-Preview-View'] = location.pathname.startsWith('/owner') ? 'owner' : 'player'
  }
  try {
    const start = Date.now()
    const res = await fetch('/api' + url, {
      method: body === undefined ? 'GET' : 'POST',
      body: JSON.stringify(body),
      credentials: 'include',
      cache: 'no-store',
      headers,
      signal: AbortSignal.timeout(10000),
    })
    const date = Date.parse(res.headers.get('date') || '')
    if (Number.isFinite(date)) {
      const delta = date + 500 - (start + Date.now()) / 2
      if (Math.abs(delta - serverOffset) > 1500) serverOffset = delta
    }
    const data = await res.json().catch(() => null)
    if (url === '/miner/status' && data?.code === 'CHAIN_UNAVAILABLE') {
      throw new ApiError(data.code, '无法查询链上身份')
    }
    if (data?.code === 'UNAUTHORIZED' && url !== '/owner/session' && url !== '/agent/connect') {
      if (location.pathname.startsWith('/owner')) {
        if (sessionStorage.owner) {
          sessionStorage.removeItem('owner')
          location.reload()
        }
      } else {
        sessionStorage.removeItem('agent')
        location.replace('/')
      }
    }
    if (!res.ok || !data)
      throw new ApiError(data?.code || 'OFFLINE', data?.message || '本机服务不可用，请检查 8000 端口')
    if (body !== undefined) bus?.postMessage(url)
    return data as T
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError('OFFLINE', '未收到本机服务响应，请检查连接后重试')
  }
}
export const api = {
  network: () => request<Network>('/network'),
  login: (code: string) => request<{ role: 'owner' }>('/owner/session', { code }),
  connect: (nickname: string, appearance: string) =>
    request<Agent>('/agent/connect', { nickname, appearance }),
  miner: () => request<Miner>('/miner/status'),
  register: (walletAlias: string) =>
    request<{ status: string; uid: number | null }>('/miner/register', { walletAlias, confirmed: true }),
  template: (id?: string) =>
    request<Template>('/owner/template' + (id ? '?taskId=' + encodeURIComponent(id) : '')),
  publish: (template: Template) =>
    request<{ taskId: string; netuid: number; publishedAt: string }>('/tasks', template),
  tasks: () => request<{ items: Task[] }>('/tasks'),
  accept: (id: string) =>
    request<Pick<Snapshot, 'attemptId' | 'expiresAt' | 'sources' | 'status'>>(path(id) + '/accept', {}),
  execute: (id: string, attemptId: string, sourceId: string) =>
    request<{ runId: string; status: Status }>(path(id) + '/execute', { attemptId, sourceId }),
  result: (id: string, attempt?: string) =>
    request<Snapshot>(
      path(id) + '/result' + (attempt ? '?attemptId=' + encodeURIComponent(attempt) : ''),
    ),
  submit: (id: string, attemptId: string, runId: string, draftHash: string) =>
    request<Snapshot>(path(id) + '/submit', { attemptId, runId, draftHash, confirmed: true }),
  rewards: () => request<Rewards>('/user/rewards'),
}
export const short = (v?: string | null) =>
  !v ? '—' : v.length > 15 ? v.slice(0, 6) + '…' + v.slice(-6) : v
export const clock = (s?: string | null) =>
  s ? new Date(s).toLocaleTimeString('zh-CN', { hour12: false }) : '—'
export const engine = (s?: string | null) =>
  s === 'model' ? '模型提取' : s === 'rules' ? '本地规则' : '待连接'
export const verified = (s?: Snapshot | null) =>
  !preview &&
  s?.status === 'passed' &&
  s.receipt?.signatureVerified === true &&
  s.receipt.passed &&
  s.receipt.taskId === s.taskId &&
  s.receipt.attemptId === s.attemptId &&
  s.receipt.runId === s.runId
export const registered = (m?: Miner) => !!m?.registered && m.uid != null
export const active = (n?: Network) =>
  n?.network === 'local' && n.connected && n.active && n.netuid != null
