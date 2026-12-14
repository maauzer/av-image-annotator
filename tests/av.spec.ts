import { test, expect, button, dot, draw } from './browser.ts'
import { readFile } from 'node:fs/promises'
import { readProject } from '../src/files/project.ts'
import type { Page } from '@playwright/test'
async function snapshot(app: Page) {
  const file = app.waitForEvent('download')
  await app.keyboard.press('Control+s')
  const download = await file
  return readProject((await readFile(await download.path())).toString())
}

test('connected stage plan and coverage are editable and exportable', async ({ app }, info) => {
  await button(app, 'Import').click()
  await app.getByRole('button', { name: /Use the stage plan template/ }).click()
  await expect(app.locator('.title-button')).toHaveText('Conference stage plan')
  await expect(app.locator('.save-status')).toContainText('Saved')
  await app.screenshot({ path: info.outputPath('plan.png') })
  await button(app, 'Layers').click()
  const layer = app.locator('.layer-row').filter({ hasText: 'Camera' })
  await layer.getByLabel('Layer properties').click()
  await app.getByLabel('Spread', { exact: true }).fill('52')
  await app.getByLabel('Spread', { exact: true }).press('Enter')
  await app.getByLabel('Reach', { exact: true }).fill('6')
  await app.getByLabel('Reach', { exact: true }).press('Enter')
  await button(app, 'Close properties').click()
  await app.keyboard.press('ArrowUp')
  const doc = await snapshot(app)
  const camera = doc.pages[0].marks.find((m) => m.symbol === 'camera')!
  expect(camera.coverage).toEqual({ angle: 52, reach: 600 })
  expect(camera.points[0].y).toBe(708)
  expect(doc.pages[0].marks.find((m) => m.cable === 'SDI')?.points[0]).toEqual(camera.points[0])
})
test('a cable snaps to two symbols and follows the one dragged', async ({ app }) => {
  await button(app, 'Camera').click()
  await dot(app, 0.35, 0.4)
  await button(app, 'Switcher').click()
  await dot(app, 0.65, 0.6)
  await button(app, 'Cable routes').click()
  await button(app, 'HDMI').click()
  await draw(app, 0.35, 0.4, 0.65, 0.6)
  await button(app, 'Edit annotation').click()
  await expect(app.locator('.inspector select').nth(1).locator('option:checked')).toHaveText(
    '1. Camera',
  )
  await expect(app.locator('.inspector select').nth(2).locator('option:checked')).toHaveText(
    '2. Switcher',
  )
  await button(app, 'Close properties').click()
  await app.keyboard.press('Escape')
  await draw(app, 0.35, 0.4, 0.5, 0.5)
  const page = (await snapshot(app)).pages[0]
  const cable = page.marks.find((m) => m.cable === 'HDMI')!
  const camera = page.marks.find((m) => m.symbol === 'camera')!
  expect(cable.fromId).toBe(camera.id)
  expect(cable.points[0]).toEqual(camera.points[0])
  expect(camera.points[0].x).toBeGreaterThan(675)
})
