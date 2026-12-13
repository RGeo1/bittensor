// Real-browser end-to-end check against the live Localnet + API.
// Run from the repository root: node scripts/e2e_real.mjs
import { createRequire } from 'node:module'

const require = createRequire(new URL('../web/package.json', import.meta.url))
const { chromium } = require('playwright')

const WEB = process.env.TAO_E2E_WEB || 'http://127.0.0.1:5173'
const OWNER_CODE = process.env.TAO_OWNER_CODE || 'demo-owner-code'
const PRODUCT = process.env.TAO_E2E_PRODUCT || '星环三号'
const SINGLE_CONTEXT = process.env.TAO_E2E_SINGLE_CONTEXT === '1'

const log = (...args) => console.log('[e2e]', ...args)

async function main() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const ownerContext = await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const playerContext = SINGLE_CONTEXT
    ? ownerContext
    : await browser.newContext({ viewport: { width: 1280, height: 720 } })
  const owner = await ownerContext.newPage()
  const player = await playerContext.newPage()
  const errors = []
  for (const page of [owner, player]) {
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text())
    })
  }

  try {
    log('owner login')
    await owner.goto(WEB + '/owner', { waitUntil: 'domcontentloaded' })
    await owner.getByLabel('本机一次性管理码').fill(OWNER_CODE)
    await owner.getByRole('button', { name: '登录控制台', exact: true }).click()
    await owner.getByText('载入示例', { exact: true }).waitFor({ timeout: 30000 })
    await owner.screenshot({ path: 'artifacts/00-owner-console.png', fullPage: true })

    log('owner loads template and publishes', PRODUCT)
    await owner.getByText('载入示例', { exact: true }).click()
    await owner.locator('input').fill(PRODUCT)
    await owner.getByText('发布到情报工厂').click()
    const notice = owner.locator('.notice .copy')
    await notice.waitFor({ timeout: 30000 })
    const taskId = (await notice.innerText()).trim()
    log('task published:', taskId)

    log('player connects')
    await player.goto(WEB + '/', { waitUntil: 'domcontentloaded' })
    await player.screenshot({ path: 'artifacts/01-player-home.png', fullPage: true })
    await player.getByLabel('角色昵称').fill('浩邦')
    await player.getByLabel('角色外观').fill('白发、蓝色外套')
    await player.getByRole('button', { name: '启动本机 Agent', exact: true }).click()
    await player.getByText('本机 Agent 已就绪').waitFor({ timeout: 60000 })
    await player.getByText(/Miner UID 2/).waitFor({ timeout: 60000 })
    log('miner identity visible: UID 2')
    await player.screenshot({ path: 'artifacts/02-player-identity.png', fullPage: true })

    await player.getByRole('button', { name: '进入像素城市', exact: true }).click()
    await player.getByRole('button', { name: '情报工厂', exact: true }).waitFor()
    await player.screenshot({ path: 'artifacts/03-world.png', fullPage: true })
    await player.getByRole('button', { name: '情报工厂', exact: true }).click()
    await player.getByRole('button', { name: '领取委托', exact: true }).waitFor()
    await player.screenshot({ path: 'artifacts/04-station.png', fullPage: true })
    await player.getByRole('button', { name: '领取委托', exact: true }).click()
    log('task accepted')

    log('rumor source returns no evidence')
    await player.getByText(/科技周报/).click()
    await player.getByRole('button', { name: '派 Agent 查证', exact: true }).click()
    await player.getByText('证据不足', { exact: true }).waitFor({ timeout: 30000 })

    log('release source reviews')
    await player.getByText(/新闻室/).click()
    await player.getByRole('button', { name: '派 Agent 查证', exact: true }).click()
    await player.getByRole('button', { name: '复核签名', exact: true }).waitFor({ timeout: 30000 })
    await player.screenshot({ path: 'artifacts/05-review.png', fullPage: true })

    log('confirm and submit real signature')
    await player.getByRole('button', { name: '复核签名', exact: true }).click()
    const dialog = player.getByRole('dialog')
    await dialog.waitFor({ timeout: 10000 })
    await dialog.getByRole('button', { name: '确认签名并交付', exact: true }).click()

    const receipt = player.locator('.receipt .copy')
    await receipt.waitFor({ timeout: 60000 })
    const receiptId = (await receipt.innerText()).trim()
    log('player receipt:', receiptId)
    if (!/^(TW|DEMO|PREVIEW)-/.test(receiptId))
      throw new Error('unexpected receipt id: ' + receiptId)
    await player.getByText('+100 XP', { exact: false }).waitFor({ timeout: 10000 })
    await player.locator('.factory.verified').waitFor({ timeout: 10000 })

    log('owner sees the same receipt')
    await owner.locator('.tasklist button').filter({ hasText: taskId }).click()
    const ownerReceipt = owner.locator('.receipt .copy').first()
    await ownerReceipt.waitFor({ timeout: 30000 })
    const ownerReceiptId = (await ownerReceipt.innerText()).trim()
    log('owner receipt:', ownerReceiptId)
    if (ownerReceiptId !== receiptId) throw new Error('receipt mismatch')

    await player.screenshot({ path: 'artifacts/e2e-real-player.png', fullPage: true })
    await owner.screenshot({ path: 'artifacts/e2e-real-owner.png', fullPage: true })
    if (errors.length) throw new Error('browser errors: ' + errors.join(' | '))
    log('PASS', { taskId, receiptId })
  } catch (error) {
    await owner.screenshot({ path: 'artifacts/e2e-real-owner-failure.png', fullPage: true }).catch(() => {})
    await player.screenshot({ path: 'artifacts/e2e-real-player-failure.png', fullPage: true }).catch(() => {})
    console.error('[e2e] FAIL', error)
    process.exitCode = 1
  } finally {
    await browser.close()
  }
}

await main()
