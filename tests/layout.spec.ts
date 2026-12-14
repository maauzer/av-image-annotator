import { test, expect } from './browser.ts'

for (const [width, height] of [
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [390, 844],
  [768, 1024],
  [844, 390],
  [1920, 1080],
]) {
  test('editor layout at ' + width + '×' + height, async ({ app }, info) => {
    await app.setViewportSize({ width, height })
    await app.reload()
    await expect(app.locator('canvas')).toBeVisible()
    await expect(app.locator('.save-status')).toContainText('Saved')
    await expect
      .poll(() =>
        app
          .locator('canvas')
          .evaluate(
            (c: HTMLCanvasElement) =>
              c.getContext('2d')!.getImageData(c.width / 2, c.height / 2, 1, 1).data[3],
          ),
      )
      .toBe(255)
    await app.screenshot({ path: info.outputPath('editor.png') })
    const overlap = await app.evaluate(() => {
      const ui = ['.zoom', '.palette', '.tools', '.view-buttons', '.library-button']
        .map((s) => document.querySelector(s)?.getBoundingClientRect())
        .filter((r): r is DOMRect => !!r && r.width > 0)
      return ui.some((a, i) =>
        ui
          .slice(i + 1)
          .some((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top),
      )
    })
    expect(overlap).toBe(false)
    expect(await app.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  })
}
