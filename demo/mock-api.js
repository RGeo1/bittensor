/* Prototype-only browser API. No chain, wallets, real signatures or XP.
 * It lets the real React UI run on a static host (Vercel/Netlify).
 * Owner and player must be two tabs in the same browser profile so
 * localStorage is shared; roles are per-tab in sessionStorage.
 */
(() => {
  'use strict'

  const STATE_KEY = 'tao-demo-state-v1'
  const ROLE_KEY = 'tao-demo-role'
  const OWNER_CODE = 'demo-owner-code'
  const NETUID = 2
  const started = Date.now()
  const realFetch = window.fetch.bind(window)

  const DEFAULT_TEMPLATE = {
    title: '情报工厂 · 第一条可信情报',
    description: '选择能证明产品已正式发布的来源，提交公司、产品、日期及证据原句。',
    type: 'product_launch',
    ttlSeconds: 120,
    rewardXp: 100,
    sources: [
      {
        id: 'wire',
        label: '科技周报 · 新品前瞻',
        text: '消息人士称，星港科技预计发布星环一号，具体时间尚未确认。',
      },
      {
        id: 'press',
        label: '星港科技 · 新闻室',
        text: '星港科技于2026年12月12日正式发布星环一号。该设备将于下周开放体验。',
      },
    ],
    answerKey: { company: '星港科技', product: '星环一号', eventDate: '2026-12-12' },
  }

  const now = () => new Date().toISOString()
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16)).slice(0, 8)
  const role = () => sessionStorage.getItem(ROLE_KEY) || ''
  const block = () => 7000 + Math.floor((Date.now() - started) / 3000)

  function load() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STATE_KEY) || 'null')
      if (parsed && parsed.tasks) return parsed
    } catch {
      /* ignore */
    }
    return { tasks: {}, receipts: [], seq: 0, receiptSeq: 0 }
  }

  function save(state) {
    localStorage.setItem(STATE_KEY, JSON.stringify(state))
  }

  function send(data, status = 200) {
    return new Response(JSON.stringify(data), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    })
  }

  const fail = (code, message, status = 400) => send({ code, message }, status)

  async function digest(draft) {
    const bytes = new TextEncoder().encode(JSON.stringify(draft, Object.keys(draft).sort()))
    const buffer = await crypto.subtle.digest('SHA-256', bytes)
    return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('')
  }

  function extract(source) {
    const text = String(source.text || '')
    const sentences = text
      .split(/(?<=[。！？!?；;])/)
      .map((s) => s.trim())
      .filter(Boolean)
    const uncertain =
      /预计|预期|传闻|据传|网传|传言|传出|计划|拟于|将于|即将|定于|有望|或将|可能|消息人士|尚未|未确认|未经|否认|并未|并非|没有|暂未|疑似|预告|据说|如果|假如|假设|示例|猜测|辟谣|[？?]/
    const launch = /^(.{1,80}?)于(\d{4})年(\d{1,2})月(\d{1,2})日正式发布(?:了)?(.{1,100}?)[。！!；;]?$/
    for (const sentence of sentences) {
      if (uncertain.test(sentence)) continue
      const match = launch.exec(sentence)
      if (!match) continue
      const [, company, year, month, day, product] = match
      const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      const parsed = new Date(`${date}T00:00:00Z`)
      if (Number.isNaN(parsed.getTime()) || parsed.getUTCMonth() + 1 !== Number(month)) continue
      return {
        company: company.trim(),
        product: product.trim(),
        eventDate: date,
        sourceId: source.id,
        quote: sentence,
      }
    }
    return { error: 'NO_EVIDENCE' }
  }

  function refresh(state, entry) {
    const snap = entry.snap
    if (
      snap &&
      snap.status !== 'passed' &&
      snap.expiresAt &&
      Date.parse(snap.expiresAt) <= Date.now()
    ) {
      snap.status = 'expired'
      snap.draft = null
      snap.draftHash = null
      save(state)
    }
    return snap
  }

  function item(state, entry) {
    const snap = refresh(state, entry)
    return {
      ...entry.item,
      status: snap ? snap.status : 'available',
      attemptId: snap ? snap.attemptId : null,
    }
  }

  function checks() {
    return [
      { key: 'structure', points: 20, passed: true, message: '五个字段完整，日期格式正确，来源有效' },
      { key: 'company', points: 20, passed: true, message: '公司与标准答案一致' },
      { key: 'product', points: 20, passed: true, message: '产品与标准答案一致' },
      { key: 'date', points: 20, passed: true, message: '日期与标准答案一致' },
      { key: 'evidence', points: 20, passed: true, message: '引文与原文一致，是完整句' },
    ]
  }

  async function handle(path, method, body, url) {
    const state = load()
    const parts = path.split('/').filter(Boolean)

    if (path === '/network' && method === 'GET') {
      return send({
        network: 'local',
        connected: true,
        active: true,
        netuid: NETUID,
        genesisHash: 'demo-mock-genesis',
        block: block(),
        owner: 'demo-owner',
        lastSyncAt: now(),
      })
    }

    if (path === '/owner/session' && method === 'POST') {
      if (body.code !== OWNER_CODE) return fail('FORBIDDEN', '管理码无效或已使用。', 403)
      sessionStorage.setItem(ROLE_KEY, 'owner')
      return send({ role: 'owner' })
    }

    if (path === '/agent/connect' && method === 'POST') {
      sessionStorage.setItem(ROLE_KEY, 'player')
      const look = String(body.appearance || '')
      const hair = look.includes('白') ? 'white' : look.includes('黑') ? 'black' : 'default'
      const coat = look.includes('蓝') ? 'blue' : look.includes('红') ? 'red' : 'default'
      return send({
        sessionId: uid(),
        avatar: { name: String(body.nickname || 'Oracle'), hair, coat },
        engine: 'rules',
        capabilities: ['read_sources', 'request_signature'],
      })
    }

    const who = role()

    if (path === '/owner/template' && method === 'GET') {
      if (who !== 'owner') return fail('FORBIDDEN', '需要 Owner 会话。', 403)
      const taskId = url.searchParams.get('taskId')
      return send(taskId ? state.tasks[taskId]?.template : DEFAULT_TEMPLATE)
    }

    if (path === '/tasks' && method === 'POST') {
      if (who !== 'owner') return fail('FORBIDDEN', '需要 Owner 会话。', 403)
      if (
        !Array.isArray(body.sources) ||
        body.sources.length !== 2 ||
        !body.answerKey?.company ||
        !body.answerKey?.product ||
        !body.answerKey?.eventDate
      ) {
        return fail('INVALID_REQUEST', '模板不完整。', 400)
      }
      const taskId = 'DEMO-' + String(++state.seq).padStart(3, '0')
      const publishedAt = now()
      state.tasks[taskId] = {
        template: body,
        item: {
          taskId,
          title: body.title,
          description: body.description,
          ttlSeconds: body.ttlSeconds || 120,
          rewardXp: body.rewardXp ?? 100,
          publishedAt,
          status: 'available',
          attemptId: null,
        },
        snap: null,
      }
      save(state)
      return send({ taskId, netuid: NETUID, publishedAt }, 201)
    }

    if (path === '/tasks' && method === 'GET') {
      if (!who) return fail('UNAUTHORIZED', '会话不存在。', 401)
      return send({ items: Object.values(state.tasks).map((entry) => item(state, entry)).reverse() })
    }

    if (path === '/miner/status' && method === 'GET') {
      if (who !== 'player') return fail('FORBIDDEN', '需要玩家会话。', 403)
      return send({
        walletAlias: 'demo-miner',
        hotkey: '5DEMOMINERHOTKEY',
        uid: 2,
        registered: true,
        registrationCost: 0,
      })
    }

    if (path === '/miner/register' && method === 'POST') {
      if (who !== 'player') return fail('FORBIDDEN', '需要玩家会话。', 403)
      return send({ status: 'registered', uid: 2 })
    }

    if (path === '/user/rewards' && method === 'GET') {
      if (who !== 'player') return fail('FORBIDDEN', '需要玩家会话。', 403)
      const receipts = state.receipts
      return send({
        totalXp: receipts.reduce((sum, receipt) => sum + receipt.xpGranted, 0),
        badges: receipts.length ? ['见习情报员'] : [],
        receipts,
      })
    }

    if (parts[0] === 'tasks' && parts[1]) {
      const taskId = parts[1]
      const op = parts[2]
      const entry = state.tasks[taskId]
      if (!entry) return fail('NOT_FOUND', '任务不存在。', 404)
      const snap = refresh(state, entry)

      if (op === 'accept' && method === 'POST') {
        if (who !== 'player') return fail('FORBIDDEN', '需要玩家会话。', 403)
        if (snap && snap.status !== 'expired') {
          return send({
            attemptId: snap.attemptId,
            expiresAt: snap.expiresAt,
            sources: snap.sources,
            status: snap.status,
          })
        }
        const attemptId = 'a-' + uid()
        entry.snap = {
          taskId,
          attemptId,
          runId: null,
          status: 'accepted',
          expiresAt: new Date(Date.now() + entry.item.ttlSeconds * 1000).toISOString(),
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
        save(state)
        return send({
          attemptId,
          expiresAt: entry.snap.expiresAt,
          sources: entry.snap.sources,
          status: 'accepted',
        })
      }

      if (op === 'result' && method === 'GET') {
        if (!who) return fail('UNAUTHORIZED', '会话不存在。', 401)
        if (!snap) return fail('MISSING', '尚未领取。', 404)
        return send(snap)
      }

      if (op === 'execute' && method === 'POST') {
        if (who !== 'player') return fail('FORBIDDEN', '需要玩家会话。', 403)
        if (!snap || snap.attemptId !== body.attemptId)
          return fail('MISSING', '尝试不存在。', 404)
        if (snap.status === 'expired') return fail('EXPIRED', '请重新领取。', 409)
        if (snap.status === 'passed') return fail('INVALID_REQUEST', '任务已通过。', 400)
        const source = snap.sources.find((candidate) => candidate.id === body.sourceId)
        if (!source) return fail('INVALID_REQUEST', '来源无效。', 400)
        const runId = 'r-' + uid()
        Object.assign(snap, {
          runId,
          sourceId: source.id,
          status: 'running',
          engine: null,
          draft: null,
          draftHash: null,
          score: null,
          checks: [],
          receipt: null,
          error: null,
          events: [{ at: now(), message: 'Agent 正在查证 ' + source.label }],
        })
        save(state)
        setTimeout(async () => {
          const latest = load()
          const current = latest.tasks[taskId]?.snap
          if (!current || current.runId !== runId || current.status !== 'running') return
          const draft = extract(source)
          if (draft.error) {
            current.status = 'no_evidence'
            current.error = { code: 'NO_EVIDENCE', message: '没有找到已正式发布的证据。' }
            current.events.push({ at: now(), message: '证据不足：材料不能证明已经发布' })
          } else {
            current.status = 'review'
            current.engine = 'rules'
            current.draft = draft
            current.draftHash = await digest(draft)
            current.events.push({ at: now(), message: '规则提取完成，等待复核' })
          }
          save(latest)
        }, 300)
        return send({ runId, status: 'running' }, 202)
      }

      if (op === 'submit' && method === 'POST') {
        if (who !== 'player') return fail('FORBIDDEN', '需要玩家会话。', 403)
        if (!snap || snap.attemptId !== body.attemptId || snap.runId !== body.runId)
          return fail('STALE_DRAFT', '草稿已变化，请重新复核。', 409)
        if (snap.status === 'expired') return fail('EXPIRED', '请重新领取。', 409)
        if (snap.status !== 'review' || !snap.draftHash || snap.draftHash !== body.draftHash)
          return fail('STALE_DRAFT', '草稿已变化，请重新复核。', 409)
        const existing = state.receipts.find((receipt) => receipt.taskId === taskId)
        if (existing) {
          snap.status = 'passed'
          snap.score = existing.score
          snap.receipt = existing
          save(state)
          return send(snap)
        }
        const receipt = {
          receiptId: 'DEMO-' + String(++state.receiptSeq).padStart(4, '0'),
          network: 'local',
          netuid: NETUID,
          taskId,
          attemptId: snap.attemptId,
          runId: snap.runId,
          minerUid: 2,
          membershipCheckedAtBlock: block(),
          // Prototype only: the banner says this is simulated.
          signatureVerified: true,
          engine: 'rules',
          score: 100,
          passed: true,
          xpGranted: 100,
          settlement: 'app_only',
        }
        snap.status = 'passed'
        snap.score = 100
        snap.checks = checks()
        snap.receipt = receipt
        snap.events.push({ at: now(), message: '模拟签名已验证，交付通过' })
        state.receipts.push(receipt)
        save(state)
        return send(snap)
      }
    }

    return fail('NOT_FOUND', '未知接口。', 404)
  }

  window.fetch = async function (input, init = {}) {
    const rawUrl = typeof input === 'string' ? input : input.url
    const url = new URL(rawUrl, location.origin)
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/api') {
      return realFetch(input, init)
    }
    let rawBody = init.body
    if (rawBody instanceof Request) rawBody = await rawBody.text()
    let body = {}
    if (typeof rawBody === 'string' && rawBody) {
      try {
        body = JSON.parse(rawBody)
      } catch {
        body = {}
      }
    }
    const method = (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase()
    try {
      return await handle(url.pathname.slice(4), method, body, url)
    } catch (error) {
      return fail('INTERNAL', String(error), 500)
    }
  }

  function banner() {
    if (document.getElementById('tao-demo-banner')) return
    const bar = document.createElement('div')
    bar.id = 'tao-demo-banner'
    bar.style.cssText = [
      'position:fixed',
      'top:0',
      'left:0',
      'right:0',
      'z-index:99999',
      'display:flex',
      'gap:14px',
      'align-items:center',
      'justify-content:center',
      'padding:7px 12px',
      'background:#2a1b4d',
      'color:#d9c9ff',
      'font:12px/1.4 system-ui,sans-serif',
      'border-bottom:1px solid #5a4590',
    ].join(';')
    bar.innerHTML =
      '原型 MVP 演示 · 模拟链/模拟签名，不产生真实 XP' +
      ' · Owner 码 <b>demo-owner-code</b>' +
      ' · <button id="tao-demo-reset" style="all:unset;cursor:pointer;color:#7ef7d4;text-decoration:underline">重置演示数据</button>'
    document.body.prepend(bar)
    document.body.style.paddingTop = '32px'
    document.getElementById('tao-demo-reset').addEventListener('click', () => {
      localStorage.removeItem(STATE_KEY)
      sessionStorage.clear()
      location.reload()
    })
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', banner)
  } else {
    banner()
  }
})()
