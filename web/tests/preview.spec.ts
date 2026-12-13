import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
for (const [width, height] of [
  [1280, 720],
  [1440, 900],
])
  test('preview ' + width + ' × ' + height, async ({ page: p, context }, info) => {
    const o = await context.newPage()
    const errors: string[] = [],
      playerBodies: string[] = [],
      writes: string[] = []
    for (const page of [p, o]) {
      await page.setViewportSize({ width, height })
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (e) => {
        if (e.type() === 'error') errors.push(e.text())
      })
    }
    p.on('response', async (r) => {
      if (r.url().includes('/api/')) playerBodies.push(await r.text().catch(() => ''))
    })
    p.on('request', (r) => {
      if (r.method() === 'POST') writes.push(r.url())
    })
    const button = (name: string) => p.getByRole('button', { name, exact: true })
    async function shot(name: string, page = p) {
      await page.waitForTimeout(250)
      await page.screenshot({ path: info.outputPath(name + '.png') })
      if (page === p)
        expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(
          true,
        )
    }
    await Promise.all([o.goto('/owner'), p.goto('/')])
    await expect(p.getByText('开发预览 · 未连接真实链')).toBeVisible()
    await shot('home')
    await p.getByLabel('角色昵称').fill('Nova')
    await button('换个造型').click()
    await expect(p.getByLabel('角色外观')).toHaveValue('粉发、紫色外套')
    await p.getByLabel('角色外观').fill('白发、蓝色外套')
    await button('启动本机 Agent').click()
    await expect(p.getByText('Miner UID 0')).toBeVisible()
    await button('进入像素城市').click()
    await button('任务大厅').click()
    await o.getByText('进入 Owner 预览').click()
    await o.getByText('载入示例', { exact: true }).click()
    const product = '云舟' + width
    await o.locator('input').fill(product)
    await expect(o.locator('.edit')).toContainText(product)
    expect((await o.locator('.edit').innerText()).split(product).length).toBe(4)
    await shot('owner', o)
    const published = Date.now()
    await o.getByText('发布到情报工厂').click()
    const key = await o.locator('.notice .copy').innerText()
    await expect(p.getByText(key, { exact: false })).toBeVisible({ timeout: 2000 })
    console.log('publish to hall ms', Date.now() - published)
    await button('关闭侧栏').click()
    await shot('city')
    await button('情报工厂').click()
    await expect(button('领取委托')).toBeVisible({ timeout: 800 })
    await button('领取委托').click()
    await p.getByText(/科技周报/).click()
    await button('派 Agent 查证').click()
    await expect(p.getByText('证据不足', { exact: true })).toBeVisible()
    await shot('no-evidence')
    await expect(button('复核模拟交付')).toHaveCount(0)
    await p.getByText(/新闻室/).click()
    const result = p.waitForResponse(
      async (r) => r.url().endsWith('/result') && (await r.json()).status === 'review',
    )
    await button('派 Agent 查证').click()
    const s = await (await result).json()
    expect(s.draft.product).toBe(product)
    expect(s.draftHash).toBe(
      createHash('sha256')
        .update(JSON.stringify(s.draft, Object.keys(s.draft).sort()))
        .digest('hex'),
    )
    await expect(button('复核模拟交付')).toBeEnabled()
    await button('关闭侧栏').click()
    await button('情报工厂').click()
    await p.reload()
    await expect(p.getByText(product, { exact: true })).toBeVisible()
    await shot('review')
    await button('复核模拟交付').click()
    await expect(p.getByRole('dialog')).toContainText(s.draftHash)
    expect(writes.filter((w) => w.endsWith('/submit'))).toHaveLength(0)
    await shot('confirm')
    await button('确认模拟交付').dblclick()
    await expect(p.locator('.receipt .copy')).toBeVisible()
    const receipt = await p.locator('.receipt .copy').innerText()
    expect(receipt).toMatch(/^PREVIEW-/)
    await expect(o.locator('.receipt .copy')).toHaveText(receipt)
    await expect(p.locator('.receipt')).toContainText('+0 XP')
    await expect(p.locator('.factory')).not.toHaveClass(/verified/)
    await shot('receipt')
    await shot('owner-receipt', o)
    await p.reload()
    await expect(p.locator('.receipt .copy')).toHaveText(receipt)
    expect(writes.filter((w) => w.endsWith('/submit'))).toHaveLength(1)
    expect(writes.filter((w) => w.endsWith('/accept'))).toHaveLength(1)
    expect(writes.filter((w) => w.endsWith('/register'))).toHaveLength(0)
    expect(playerBodies.join('')).not.toMatch(/answerKey|"signatureVerified":true/)
    await o.getByText('复制为新任务').click()
    await expect(o.locator('input')).toHaveValue(product)
    await o.locator('input').fill(product + '号')
    await o.getByText('发布到情报工厂').click()
    await expect(o.locator('.notice .copy')).not.toHaveText(key)
    await o.getByText(key, { exact: false }).click()
    await expect(o.locator('.receipt .copy')).toHaveText(receipt)
    expect(errors).toEqual([])
  })
