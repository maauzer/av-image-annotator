import { test, expect, button } from './browser.ts'
import { readFile } from 'node:fs/promises'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { stagePlan } from '../src/engine/stagePlan.ts'
import { serialize } from '../src/files/project.ts'
import type { Page } from '@playwright/test'

async function exportSummary(app: Page, path: string) {
  await button(app, 'Export').click()
  await app.getByRole('button', { name: /PDF document/ }).click()
  await expect(app.getByLabel('Include annotation summary')).not.toBeChecked()
  await app.getByText('Include annotation summary').click()
  const file = app.waitForEvent('download')
  await button(app, 'Export PDF').click()
  await (await file).saveAs(path)
  const task = getDocument({ data: new Uint8Array(await readFile(path)), useSystemFonts: true })
  const pdf = await task.promise
  const texts: string[] = []
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      texts.push(
        content.items
          .map((t) => ('str' in t ? t.str : ''))
          .join(' ')
          .replace(/\s+/g, ' '),
      )
    }
    return texts
  } finally {
    await task.destroy()
  }
}
test('optional PDF summary lists page numbers, visible notes, lengths and equipment', async ({
  app,
}, info) => {
  await button(app, 'Import').click()
  await app.getByRole('button', { name: /Use the stage plan template/ }).click()
  await button(app, 'Layers').click()
  await app.locator('.layer-row').filter({ hasText: 'Camera' }).getByLabel('Layer properties').click()
  await app.getByLabel('Notes').fill('Check focus before doors open')
  await button(app, 'Close properties').click()
  await button(app, 'Layers').click()
  await app.locator('.layer-row').filter({ hasText: 'Audience L' }).getByLabel('Hide').click()
  const pages = await exportSummary(app, info.outputPath('summary.pdf'))
  expect(pages).toHaveLength(2)
  expect(pages[0]).toBe('')
  expect(pages[1]).toContain('Annotation summary')
  expect(pages[1]).toContain('Check focus before doors open')
  expect(pages[1]).toContain('Camera to Switcher')
  expect(pages[1]).toContain('10.4 m')
  expect(pages[1]).toContain('Audience R')
  expect(pages[1]).not.toContain('Audience L')
})
test('multilingual and long summary details paginate without losing the last entry', async ({
  app,
}, info) => {
  const doc = stagePlan()
  doc.pages[0].marks[0].text = 'Οθόνη σκηνής'
  doc.pages[0].marks[0].notes = 'Check monitor positions. '.repeat(65)
  doc.pages[0].marks.at(-1)!.notes = 'Final label'
  await button(app, 'Import').click()
  await app.locator('input[type=file]').setInputFiles({
    name: 'Audio.avmark',
    mimeType: 'application/json',
    buffer: Buffer.from(serialize(doc)),
  })
  await expect(app.locator('.title-button')).toHaveText('Conference stage plan')
  const pages = await exportSummary(app, info.outputPath('multi.pdf'))
  expect(pages.length).toBeGreaterThan(2)
  expect(pages.at(-1)).toContain('Final label')
})
