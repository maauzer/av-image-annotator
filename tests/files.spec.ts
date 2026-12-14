import { test, expect, button, dot, draw } from './browser.ts'
import { PDFDocument } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { readProject } from '../src/files/project.ts'
import { readEnex } from '../src/files/enex.ts'

const image = 'public/main-hall.png'
async function save(p: Page, kind: string, extension: string) {
  await button(p, 'Export').click()
  const modal = p.getByRole('dialog', { name: 'Export' })
  await modal.getByRole('button', { name: new RegExp(kind) }).click()
  const download = p.waitForEvent('download')
  await modal.getByRole('button', { name: 'Export ' + extension.toUpperCase() }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(new RegExp('\\.' + extension + '$'))
  return readFile(await file.path())
}
async function load(p: Page, name: string, mimeType: string, buffer: Buffer) {
  await button(p, 'Import').click()
  await p.locator('input[type=file]').setInputFiles({ name, mimeType, buffer })
}
test('image, editable project, CSV and flattened PNG and JPEG downloads', async ({ app: p }) => {
  const data = await readFile(image)
  await load(p, 'Warehouse.png', 'image/png', data)
  await expect(p.locator('.title-button')).toHaveText('Warehouse')
  await button(p, 'Mixer').click()
  await dot(p, 0.47, 0.52)
  await button(p, 'Edit annotation').click()
  await p.getByLabel('ID / Channel').fill('A-07')
  await p.getByLabel('Notes').fill('Check AES50')
  const project = await save(p, 'Editable project', 'avmark')
  const reopened = readProject(project.toString())
  expect(reopened.pages[0].marks).toHaveLength(1)
  expect(reopened.pages[0].marks[0]).toMatchObject({
    symbol: 'mixer',
    ref: 'A-07',
    notes: 'Check AES50',
  })
  const table = await save(p, 'AV schedule', 'csv')
  expect(table.toString()).toContain('"A-07","","","Check AES50"')
  const png = await save(p, 'PNG image', 'png')
  expect(png.readUInt32BE(16)).toBe(1536)
  expect(png.readUInt32BE(20)).toBe(1024)
  expect(png.equals(data)).toBe(false)
  const jpg = await save(p, 'JPEG image', 'jpg')
  expect(jpg.readUInt16BE(0)).toEqual(0xffd8)
  await button(p, 'Delete layer').click()
  await load(p, 'Saved.avmark', 'application/json', project)
  await button(p, 'Layers').click()
  await expect(p.locator('.layer-row')).toHaveCount(1)
  await expect(button(p, 'Mixer')).toBeVisible()
})
test('real PDF import, page reorder, annotation, export and PDF reimport', async ({ app: p }) => {
  const pdf = await PDFDocument.create()
  pdf.addPage([612, 792]).drawText('Plan A - audio', { x: 40, y: 490, size: 32 })
  pdf.addPage([720, 420]).drawText('Plan B - video', { x: 50, y: 230, size: 30 })
  const bytes = Buffer.from(await pdf.save())
  await load(p, 'Rider.pdf', 'application/pdf', bytes)
  await expect(p.locator('.title-button')).toHaveText('Rider')
  await expect(button(p, 'Manage pages')).toHaveText('1 / 2')
  await button(p, 'Next page').click()
  await button(p, 'Arrow').click()
  await draw(p, 0.38, 0.53, 0.6, 0.47)
  await button(p, 'Manage pages').click()
  await button(p, 'Move page up').last().click()
  await button(p, 'Close').click()
  await expect(button(p, 'Manage pages')).toHaveText('1 / 2')
  const data = await save(p, 'PDF document', 'pdf')
  const out = await PDFDocument.load(data)
  expect(out.getPages()).toHaveLength(2)
  expect(out.getPages()[0].getSize()).toMatchObject({ width: 720, height: 420 })
  expect(out.getPages()[1].getSize()).toMatchObject({ width: 612, height: 792 })
  await load(p, 'Marked copy.pdf', 'application/pdf', data)
  await expect(p.locator('.title-button')).toHaveText('Marked copy')
  await expect(button(p, 'Manage pages')).toHaveText('1 / 2')
})
test('multi-note ENEX import lets user pick resources, maintains names and reexports to Evernote', async ({
  app: p,
}, info) => {
  const photo = (await readFile(image)).toString('base64')
  const small = (await readFile('public/icon-192.png')).toString('base64')
  const enex = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export4.dtd">
<en-export application="Evernote" version="10.0">
<note><title>Stage &amp; truss</title><content><![CDATA[<en-note>Stage photo</en-note>]]></content>
<resource><data encoding="base64">
${photo.match(/.{1,76}/g)!.join('\n')}
</data><mime>image/png</mime><resource-attributes><file-name>Stage.png</file-name></resource-attributes></resource>
<resource><data encoding="base64">YXZt</data><mime>audio/wav</mime></resource>
</note>
<note><title>Second note</title><content><![CDATA[<en-note>Sketch</en-note>]]></content>
<resource><data encoding="base64">${small}</data><mime>image/png</mime></resource>
</note></en-export>`
  await button(p, 'Import').click()
  await p.getByRole('button', { name: /Import from Evernote/ }).click()
  await p
    .locator('input[type=file]')
    .setInputFiles({ name: 'Note.enex', mimeType: 'application/xml', buffer: Buffer.from(enex) })
  await expect(p.locator('.attachment')).toHaveCount(2)
  await expect(p.getByText('Skipped 1 unsupported attachment.')).toBeVisible()
  await p.screenshot({ path: info.outputPath('attachments.png') })
  await p.getByLabel('Second note', { exact: false }).first().uncheck()
  await button(p, 'Import selected').click()
  await expect(p.locator('.title-button')).toHaveText('Stage & truss')
  await button(p, 'Camera').click()
  await dot(p, 0.5, 0.5)
  const out = await save(p, 'Evernote note', 'enex')
  await info.attach('export.enex', { body: out, contentType: 'application/xml' })
  const list = await readEnex(new Blob([new Uint8Array(out)]))
  expect(list.assets).toHaveLength(1)
  expect(list.assets[0].name).toContain('Stage')
  expect(list.assets[0].note).toBe('Stage & truss')
  expect(list.assets[0].base64).not.toEqual(photo)
  await load(p, 'Again.enex', 'application/xml', out)
  await button(p, 'Import selected').click()
  await button(p, 'Layers').click()
  await expect(p.getByText('No annotations yet')).toBeVisible()
})
test('malformed files report an error and keep the open project intact', async ({ app: p }) => {
  for (const [name, type, data] of [
    ['empty.enex', 'application/xml', '<en-export><note></note></en-export>'],
    ['broken.enex', 'application/xml', '<broken>'],
    ['bad.avmark', 'application/json', '{"format":"no"}'],
    ['broken.png', 'image/png', 'not an image'],
    ['broken.pdf', 'application/pdf', '%PDF-1.6'],
  ]) {
    await load(p, name, type, Buffer.from(data))
    await expect(p.getByRole('alert')).toBeVisible()
    await button(p, 'Close').click()
    await expect(p.locator('.title-button')).toHaveText('Main Hall Setup')
  }
})
test('vector image and multiple image import, append without replacing existing annotations', async ({
  app: p,
}) => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><circle cx="200" cy="120" r="85" fill="red"/></svg>',
  )
  await load(p, 'Stage.svg', 'image/svg+xml', svg)
  await expect(p.locator('.title-button')).toHaveText('Stage')
  await button(p, 'Speaker').click()
  await dot(p, 0.4, 0.5)
  await p.locator('.title-button').click()
  await button(p, 'Add pages').click()
  await p.locator('input[type=file]').setInputFiles(['public/icon-192.png', 'public/icon-512.png'])
  await button(p, 'Import selected').click()
  await expect(button(p, 'Manage pages')).toHaveText('2 / 3')
  await button(p, 'Previous page').click()
  await button(p, 'Layers').click()
  await expect(p.locator('.layer-row')).toHaveCount(1)
  const file = readProject((await save(p, 'Editable project', 'avmark')).toString())
  expect(file.pages.map((v) => v.width)).toEqual([640, 192, 512])
  expect(file.pages[0].src).toMatch(/^data:image\/png/)
})

test('Evernote PDF attachment renders and selected PDF pages extract at original size', async ({
  app: p,
}) => {
  const pdf = await PDFDocument.create()
  pdf.addPage([495, 827]).drawText('A')
  pdf.addPage([700, 350]).drawText('B')
  const data = Buffer.from(await pdf.save()).toString('base64')
  const file =
    '<en-export><note><title>FOH setup</title><content><![CDATA[<en-note/>]]></content><resource><data encoding="base64">' +
    data +
    '</data><mime>application/pdf</mime></resource></note></en-export>'
  await load(p, 'FOH.enex', 'application/xml', Buffer.from(file))
  await button(p, 'Import selected').click()
  await expect(p.locator('.title-button')).toHaveText('FOH setup')
  await button(p, 'Next page').click()
  await button(p, 'Export').click()
  await p.getByRole('button', { name: /PDF document/ }).click()
  const range = p.getByLabel('PDF pages')
  await range.fill('1, 7')
  await expect(button(p, 'Export PDF')).toBeDisabled()
  await button(p, 'All pages').click()
  await button(p, 'Current page').click()
  await expect(range).toHaveValue('2')
  const fileOut = p.waitForEvent('download')
  await button(p, 'Export PDF').click()
  const out = await PDFDocument.load(await readFile(await (await fileOut).path()))
  expect(out.getPages()).toHaveLength(1)
  expect(out.getPages()[0].getSize()).toMatchObject({ width: 700, height: 350 })
})
test('opens a password-protected test PDF via its password dialog and handles cancellation', async ({
  app,
}) => {
  // A single blank 600 × 320 pt page produced by PyPDF with the test password "stage".
  const encrypted = await readFile('tests/fixtures/blank-encrypted.pdf')
  await load(app, 'Test.pdf', 'application/pdf', encrypted)
  await button(app, 'Cancel').click()
  await expect(app.getByText('Import from Evernote')).toBeVisible()
  await button(app, 'Close').click()
  await expect(app.locator('.title-button')).toHaveText('Main Hall Setup')
  await load(app, 'Plan.pdf', 'application/pdf', encrypted)
  await app.getByLabel('Password', { exact: true }).fill('stage')
  await button(app, 'Open PDF').click()
  await expect(app.locator('.title-button')).toHaveText('Plan')
  const file = await save(app, 'PDF document', 'pdf')
  const doc = await PDFDocument.load(file)
  expect(doc.getPage(0).getSize()).toEqual({ width: 600, height: 320 })
})
