import { test, expect, button, canvasPoint } from './browser.ts'
test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  deviceScaleFactor: 2,
  isMobile: true,
})

test('places a symbol on a phone, changes properties and reopens layers', async ({ app: p }) => {
  await button(p, 'Show AV library').tap()
  await button(p, 'Camera').tap()
  const a = await canvasPoint(p, 0.44, 0.49)
  await p.touchscreen.tap(a.x, a.y)
  await button(p, 'Edit annotation').tap()
  await p.getByLabel('ID / Channel').fill('B1')
  await button(p, 'Back to layers').tap()
  await expect(button(p, 'Camera')).toBeVisible()
  await button(p, 'Hide panel').tap()
  await button(p, 'Delete').tap()
  await button(p, 'Undo').tap()
  await button(p, 'Show AV library').tap()
  await button(p, 'Layers').tap()
  await expect(button(p, 'Camera')).toBeVisible()
})
test('pinching zooms without adding ink or moving annotations, then touch draws an arrow', async ({
  app: p,
  context,
}) => {
  const cdp = await context.newCDPSession(p)
  const pinch = (type: 'touchStart' | 'touchMove' | 'touchEnd', d?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: d
        ? [
            { x: 190 - d, y: 400, id: 1 },
            { x: 190 + d, y: 400, id: 2 },
          ]
        : [],
    })
  await button(p, 'Pen').tap()
  const before = await button(p, 'Zoom options').innerText()
  await pinch('touchStart', 30)
  await pinch('touchMove', 44)
  await pinch('touchMove', 80)
  await pinch('touchEnd')
  await expect(button(p, 'Zoom options')).not.toHaveText(before)
  await button(p, 'Fit to window').tap()
  await button(p, 'Arrow').tap()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: 390 }] })
  for (let i = 1; i <= 16; i++)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 150 + (60 * i) / 16, y: 390 + (27 * i) / 16 }],
    })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(button(p, 'Edit annotation')).toBeVisible()
  await expect(p.locator('.save-status')).toContainText('Saved')
  await button(p, 'Show AV library').tap()
  await button(p, 'Layers').tap()
  await expect(p.locator('.layer-row')).toHaveCount(6)
  await expect(p.locator('.layer-row').first()).toContainText('Arrow')
})
