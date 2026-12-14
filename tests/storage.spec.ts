import { test, expect, button, dot } from './browser.ts'
import type { Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { readProject } from '../src/files/project.ts'

async function keep(app: Page) {
  const file = app.waitForEvent('download')
  await app.keyboard.press('Control+s')
  return readProject((await readFile(await (await file).path())).toString())
}
async function saved(app: Page) {
  await expect(app.locator('.save-status')).toContainText('Saved')
}
async function assets(app: Page) {
  return app.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const query = indexedDB.open('av-annotator')
        query.onsuccess = () => {
          const db = query.result
          const request = db.transaction('images').objectStore('images').count()
          request.onsuccess = () => {
            resolve(request.result)
            db.close()
          }
          request.onerror = () => reject(request.error)
        }
      }),
  )
}
test('restores images across edits, rotation and undo, isolates duplicates and removes old assets', async ({
  app,
}) => {
  await button(app, 'Import').click()
  await app.locator('input[type=file]').setInputFiles('public/icon-192.png')
  await expect(app.locator('.title-button')).toHaveText('icon-192')
  await saved(app)
  expect(await assets(app)).toBe(1)
  await button(app, 'Speaker').click()
  await dot(app, 0.53, 0.45)
  await saved(app)
  const src = (await keep(app)).pages[0].src!
  await button(app, 'Crop and rotate').click()
  await button(app, 'Rotate 90°').click()
  await expect(button(app, 'Undo')).toBeEnabled()
  await saved(app)
  const rotated = (await keep(app)).pages[0].src
  expect(rotated).not.toEqual(src)
  expect(await assets(app)).toBe(1)
  await button(app, 'Undo').click()
  await saved(app)
  expect((await keep(app)).pages[0].src === src).toBe(true)
  await app.reload()
  await saved(app)
  const doc = await keep(app)
  expect(doc.pages[0].marks[0].symbol).toEqual('speaker')
  expect(doc.pages[0].src === src).toBe(true)
  await app.locator('.title-button').click()
  await button(app, 'Duplicate project').click()
  await expect(app.locator('.title-button')).toHaveText('icon-192 copy')
  await saved(app)
  expect(await assets(app)).toBe(2)
  await app.locator('.title-button').click()
  await button(app, 'Saved projects').click()
  await app
    .locator('.recent')
    .filter({ hasText: 'icon-192' })
    .filter({ hasNotText: 'copy' })
    .getByLabel('Delete project')
    .click()
  await app.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(app.locator('.recent')).toHaveCount(2)
  await button(app, 'Close').click()
  expect(await assets(app)).toBe(1)
  await app.reload()
  await saved(app)
  expect((await keep(app)).pages[0].src === src).toBe(true)
})
test('unavailable storage prompts to keep an editable backup before switching', async ({ app }) => {
  await app.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
  await app.reload()
  await expect(app.locator('.save-status')).toContainText('Save a copy')
  await button(app, 'Camera').click()
  await dot(app, 0.48, 0.46)
  await expect(app.locator('.storage-warning')).toBeVisible()
  await button(app, 'Import').click()
  await app.getByRole('button', { name: /Use the stage plan template/ }).click()
  const modal = app.getByRole('dialog', { name: 'Local save failed' })
  await expect(modal).toBeVisible()
  const file = app.waitForEvent('download')
  await modal.getByRole('button', { name: 'Save a copy' }).click()
  const project = readProject((await readFile(await (await file).path())).toString())
  expect(project.pages[0].marks.at(-1)?.symbol).toBe('camera')
  await button(app, 'Continue').click()
  await expect(app.locator('.title-button')).toHaveText('Conference stage plan')
})
