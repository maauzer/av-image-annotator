import { test, expect, button, dot } from './browser.ts'

// Chrome refuses installation inside disposable incognito tabs. Run this one
// spec in a fresh non-incognito profile on the loopback test origin.
test.use({
  serviceWorkers: 'allow',
  baseURL: process.env.AV_TEST_URL || 'http://localhost/',
  context: async ({ playwright, baseURL }, use) => {
    const context = await playwright.chromium.launchPersistentContext('', {
      executablePath: process.env.CHROMIUM_PATH,
      baseURL,
      headless: true,
      serviceWorkers: 'allow',
    })
    try {
      await use(context)
    } finally {
      await context.close()
    }
  },
})
test('installable manifest, offline application and editing after offline reload', async ({
  app: p,
  context,
}) => {
  const cdp = await context.newCDPSession(p)
  await cdp.send('Page.enable')
  const result = await cdp.send('Page.getAppManifest')
  expect(result.errors.filter((e) => e.critical)).toHaveLength(0)
  expect(JSON.parse(result.data!).display).toBe('standalone')
  await expect
    .poll(() => p.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 12000 })
    .toBe(true)
  expect((await cdp.send('Page.getInstallabilityErrors')).installabilityErrors).toEqual([])
  const count = await p.evaluate(async () => {
    const [key] = await caches.keys()
    return (await (await caches.open(key)).keys()).length
  })
  expect(count).toBeGreaterThan(15)
  await button(p, 'Speaker').click()
  await dot(p, 0.58, 0.55)
  await expect(p.locator('.save-status')).toContainText('Saved')
  await context.unrouteAll({ behavior: 'wait' })
  await context.setOffline(true)
  await p.reload()
  await expect(p.locator('canvas')).toBeVisible()
  await button(p, 'Layers').click()
  await expect(p.locator('.layer-row')).toHaveCount(6)
  await button(p, 'Text').click()
  await dot(p, 0.45, 0.5)
  await p.getByLabel('Annotation text').fill('Offline')
  await p.keyboard.press('Enter')
  await expect(button(p, 'Offline')).toBeVisible()
  await button(p, 'Export').click()
  await p.getByRole('button', { name: /PDF document/ }).click()
  const file = p.waitForEvent('download')
  await button(p, 'Export PDF').click()
  expect((await file).suggestedFilename()).toMatch(/\.pdf$/)
  await context.setOffline(false)
})
