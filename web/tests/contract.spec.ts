// Browser boundary tests. These injected responses are not evidence of a chain operation.
import { test, expect, type Page } from '@playwright/test'
import type { Snapshot } from '../src/api'

const base = 'http://127.0.0.1:5195'
const sources = [
  { id: 'first', label: '公告', text: '远山于2026年1月2日正式发布云。' },
  { id: 'second', label: '预告', text: '预计发布云。' },
]
const draft = {
  company: '远山',
  product: '云',
  quote: sources[0].text,
  sourceId: 'first',
  eventDate: '2026-01-02',
}
const digest = 'b'.repeat(64)
const exp = () => new Date(Date.now() + 120000).toISOString()
async function mock(p: Page) {
  const s: Snapshot = {
    taskId: 'test',
    attemptId: 'old',
    runId: null,
    expiresAt: exp(),
    status: 'accepted',
    sources,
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
  const state = {
    connected: true,
    registered: true,
    s,
    accepts: 0,
    execs: 0,
    submits: 0,
    results: 0,
    registers: 0,
    stale: false,
    drop: false,
    fail: false,
    signError: '',
    reject: false,
    unauthorized: false,
  }
  await p.route('**/api/**', async (route) => {
    const r = route.request(),
      path = new URL(r.url()).pathname.slice(4)
    const send = (json: unknown, status = 200) => route.fulfill({ status, json })
    const err = (code: string, status: number) => send({ code, message: code }, status)
    const body = r.postDataJSON()
    if (path === '/network')
      return send({
        network: 'local',
        connected: state.connected,
        genesisHash: 'testnet-local',
        netuid: 71,
        owner: 'testOwner',
        active: state.connected,
        block: 162,
        lastSyncAt: '2026-12-13T01:01:01Z',
      })
    if (path === '/agent/connect')
      return send({
        sessionId: 'client',
        avatar: { name: body.nickname, hair: 'white', coat: 'blue' },
        engine: 'rules',
        capabilities: ['read_sources', 'request_signature'],
      })
    if (state.unauthorized) return err('UNAUTHORIZED', 401)
    if (path === '/miner/status')
      return state.connected
        ? send({
            walletAlias: 'test-miner',
            hotkey: 'sample-miner-hotkey',
            registered: state.registered,
            uid: state.registered ? 0 : null,
            registrationCost: 0,
          })
        : err('CHAIN_UNAVAILABLE', 503)
    if (path === '/miner/register') {
      expect(body).toEqual({ walletAlias: 'test-miner', confirmed: true })
      state.registers++
      return send({ status: 'pending', uid: null })
    }
    if (path === '/tasks')
      return send({
        items: [
          {
            title: '契约测试',
            taskId: 'test',
            description: '从一条来源提取证据。',
            publishedAt: exp(),
            attemptId: s.attemptId,
            status: s.status,
            ttlSeconds: 120,
            rewardXp: 100,
          },
        ],
      })
    if (path === '/user/rewards')
      return send({
        totalXp: s.receipt ? 100 : 0,
        badges: s.receipt ? ['见习情报员'] : [],
        receipts: s.receipt ? [s.receipt] : [],
      })
    if (path === '/tasks/test/result') {
      state.results++
      if (state.stale) {
        state.stale = false
        return send({
          ...s,
          runId: 'old-run',
          status: 'failed',
          error: { code: 'INTERNAL', message: '过时的结果' },
        })
      }
      if (s.status === 'validating') {
        s.status = 'passed'
        s.score = 100
        s.receipt = {
          receiptId: 'TEST-ONLY',
          taskId: 'test',
          attemptId: s.attemptId!,
          runId: s.runId!,
          network: 'local',
          netuid: 71,
          minerUid: 0,
          membershipCheckedAtBlock: 165,
          signatureVerified: true,
          engine: 'rules',
          passed: true,
          score: 100,
          xpGranted: 100,
          settlement: 'app_only',
        }
      }
      return send(s)
    }
    if (path === '/tasks/test/accept') {
      expect(body).toEqual({})
      state.accepts++
      Object.assign(s, { attemptId: 'new', status: 'accepted', expiresAt: exp(), runId: null })
      return send({ attemptId: 'new', status: s.status, expiresAt: s.expiresAt, sources })
    }
    if (path === '/tasks/test/execute') {
      expect(body).toEqual({ sourceId: 'first', attemptId: s.attemptId })
      state.execs++
      Object.assign(s, {
        runId: 'run' + state.execs,
        sourceId: 'first',
        draft,
        draftHash: digest,
        engine: 'rules',
        status: 'review',
        checks: [],
        error: null,
      })
      if (state.fail) {
        s.status = 'failed'
        s.error = { code: 'INTERNAL', message: '引擎不可用' }
        state.fail = false
      }
      if (state.drop) {
        state.drop = false
        return route.abort()
      }
      return send({ runId: s.runId, status: 'running' }, 202)
    }
    if (path === '/tasks/test/submit') {
      expect(body).toEqual({
        attemptId: s.attemptId,
        runId: s.runId,
        draftHash: digest,
        confirmed: true,
      })
      state.submits++
      if (state.signError) {
        if (state.signError === 'CHAIN_UNAVAILABLE') state.connected = false
        return err(state.signError, state.connected ? 422 : 503)
      }
      if (state.reject) {
        Object.assign(s, {
          status: 'rejected',
          score: 80,
          checks: [{ key: 'evidence', points: 0, passed: false, message: '引文不成立' }],
        })
        return send(s)
      }
      s.status = 'validating'
      return send(s)
    }
    return err('NOT_FOUND', 404)
  })
  const click = (name: string) => p.getByRole('button', { name, exact: true }).click()
  async function connect() {
    await p.goto(base)
    await expect(p.locator('.preview')).toHaveCount(0)
    await click('启动本机 Agent')
  }
  async function open() {
    await connect()
    await click('进入像素城市')
    await click('情报工厂')
  }
  async function run() {
    await p.getByText('公告', { exact: true }).click()
    await click('派 Agent 查证')
  }
  async function submit() {
    await click('复核签名')
    await expect(p.getByRole('dialog')).toContainText(digest)
    await click('确认签名并交付')
  }
  return { state, click, connect, open, run, submit }
}
test('registration requires explicit confirmation, pending then UID zero', async ({ page: p }) => {
  const { state, connect, click } = await mock(p)
  state.registered = false
  await connect()
  await expect(p.getByText(/本地注册成本 0 TAO/)).toBeVisible()
  await click('注册本地 Miner')
  expect(state.registers).toBe(0)
  await click('确认注册')
  await expect(p.getByText(/正在查询注册结果/)).toBeVisible()
  await expect(p.getByText('Miner UID 0')).toHaveCount(0)
  state.registered = true
  await expect(p.getByText('Miner UID 0')).toBeVisible()
  expect(state.registers).toBe(1)
  state.unauthorized = true
  await expect(p.getByText('启动本机 Agent')).toBeVisible()
})
test('one explicit reaccept, stale run ignored, failure and recovery after lost response', async ({
  page: p,
}) => {
  const { state, open, click, run } = await mock(p)
  state.s.expiresAt = new Date(Date.now() - 1000).toISOString()
  await open()
  await expect(p.getByText('重新领取', { exact: true })).toBeVisible()
  expect(state.accepts).toBe(0)
  await click('重新领取')
  state.stale = true
  state.fail = true
  await run()
  await expect(p.getByText('引擎不可用')).toBeVisible()
  await expect(p.getByText('过时的结果')).toHaveCount(0)
  state.drop = true
  await run()
  await expect(p.getByText('复核签名', { exact: true })).toBeVisible()
  expect(state.accepts).toBe(1)
  expect(state.execs).toBe(2)
  expect(state.submits).toBe(0)
})
test('chain offline, reconfirm, invalid signature, rejected evidence, validation and receipt', async ({
  page: p,
}) => {
  const { state, open, run, submit } = await mock(p)
  await open()
  await run()
  state.signError = 'CHAIN_UNAVAILABLE'
  await submit()
  await expect(p.getByText(/最近同步/)).toBeVisible()
  await expect(p.getByText(digest)).toBeVisible()
  expect(state.s.receipt).toBe(null)
  state.connected = true
  state.signError = 'INVALID_SIGNATURE'
  await expect(p.getByText('复核签名')).toBeEnabled()
  expect(state.submits).toBe(1)
  await submit()
  await expect(p.getByText('INVALID_SIGNATURE')).toBeVisible()
  await expect(p.locator('.receipt')).toHaveCount(0)
  state.signError = ''
  state.reject = true
  await submit()
  await expect(p.getByText(/引文不成立/)).toBeVisible()
  await expect(p.locator('.receipt')).toHaveCount(0)
  state.reject = false
  await run()
  await submit()
  await expect(p.getByText('验收中', { exact: true })).toBeVisible()
  await expect(p.getByText('TEST-ONLY')).toBeVisible()
  await expect(p.locator('.factory')).toHaveClass(/verified/)
  await expect(p.getByText(/徽章 · 见习情报员/)).toBeVisible()
  await expect(p.locator('.profile')).toContainText('应用 100 XP')
  const count = state.results
  await p.waitForTimeout(2150)
  expect(state.results).toBe(count)
  expect(state.submits).toBe(4)
})
test('default API failure stays offline with no preview or automatic registration', async ({
  page: p,
}) => {
  const posts: string[] = []
  await p.route('**/api/**', async (route) => {
    if (route.request().method() === 'POST') posts.push(new URL(route.request().url()).pathname)
    await route.fulfill({ status: 503, json: { code: 'CHAIN_UNAVAILABLE', message: '测试链离线' } })
  })
  await p.goto(base)
  await expect(p.getByText('测试链离线')).toBeVisible()
  await p.getByText('重试').click()
  await expect(p.locator('.preview')).toHaveCount(0)
  expect(posts).toEqual([])
  await p.getByText('启动本机 Agent').click()
  await expect.poll(() => posts).toEqual(['/api/agent/connect'])
  await expect(p.getByText('进入像素城市')).toHaveCount(0)
})

test('Owner exchanges a code only in POST body and uses session cookie via relative API', async ({
  page: p,
}) => {
  const code = crypto.randomUUID()
  let session = false
  await p.route('**/api/**', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    expect(url.origin).toBe(base)
    expect(url.href).not.toContain(code)
    if (url.pathname === '/api/network')
      return route.fulfill({
        json: {
          network: 'local',
          connected: true,
          active: true,
          netuid: 9,
          owner: 'owner',
          block: 10,
          genesisHash: 'test',
          lastSyncAt: exp(),
        },
      })
    if (url.pathname === '/api/owner/session') {
      expect(req.method()).toBe('POST')
      expect(req.postDataJSON()).toEqual({ code })
      session = true
      return route.fulfill({
        headers: { 'Set-Cookie': 'testsid=authorized; HttpOnly; SameSite=Strict; Path=/' },
        json: { role: 'owner' },
      })
    }
    expect(session).toBeTruthy()
    expect(await req.headerValue('cookie')).toContain('testsid=authorized')
    if (url.pathname === '/api/tasks') return route.fulfill({ json: { items: [] } })
    expect(url.pathname).toBe('/api/owner/template')
    return route.fulfill({
      json: {
        title: '模板',
        description: '教学材料',
        type: 'product_launch',
        ttlSeconds: 120,
        rewardXp: 100,
        sources,
        answerKey: { company: '远山', product: '云', eventDate: '2026-01-02' },
      },
    })
  })
  await p.goto(base + '/owner')
  await p.locator('input[type=password]').fill(code)
  await p.getByText('登录控制台').click()
  await p.getByText('载入示例', { exact: true }).click()
  await expect(p.getByLabel('产品名称')).toHaveValue('云')
  expect(
    await p.evaluate(() => JSON.stringify([localStorage, sessionStorage, document.cookie])),
  ).not.toContain(code)
})
