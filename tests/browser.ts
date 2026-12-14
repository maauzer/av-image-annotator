import { test as base, expect, type Page } from '@playwright/test'
import { resolve, extname, sep } from 'node:path'
import { existsSync } from 'node:fs'

// Serve the exact production bundle to an isolated test origin. This avoids
// reliance on ports or a dev server and makes unexpected network I/O fail.
export const test = base.extend<{ app: Page }>({
  app: async ({ context, page, baseURL }, use) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    if (!process.env.AV_TEST_URL) {
      const root = resolve('dist')
      await context.route('**/*', async (route) => {
        const url = new URL(route.request().url())
        if (url.origin !== new URL(baseURL!).origin) {
          errors.push('Unexpected request to ' + url.origin)
          return route.abort()
        }
        const file = resolve(
          root,
          '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)),
        )
        if (!file.startsWith(root + sep) || !existsSync(file)) return route.fulfill({ status: 404 })
        const type: Record<string, string> = {
          '.mjs': 'text/javascript',
          '.wasm': 'application/wasm',
          '.webmanifest': 'application/manifest+json',
          '.bcmap': 'application/octet-stream',
        }
        return route.fulfill({ path: file, contentType: type[extname(file)] })
      })
    }
    await page.goto('./')
    await expect(page.locator('canvas')).toBeVisible()
    await expect(page.locator('.save-status')).toContainText('Saved')
    await use(page)
    expect(errors).toEqual([])
  },
})
export { expect }
export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
export const canvasPoint = async (p: Page, x: number, y: number) => {
  const box = (await p.locator('canvas').boundingBox())!
  return { x: box.x + x * box.width, y: box.y + y * box.height }
}
export async function draw(p: Page, x1: number, y1: number, x2: number, y2: number) {
  const a = await canvasPoint(p, x1, y1),
    b = await canvasPoint(p, x2, y2)
  await p.mouse.move(a.x, a.y)
  await p.mouse.down()
  await p.mouse.move(b.x, b.y, { steps: 10 })
  await p.mouse.up()
}
export async function dot(p: Page, x: number, y: number) {
  const a = await canvasPoint(p, x, y)
  await p.mouse.click(a.x, a.y)
}
