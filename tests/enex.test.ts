import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readEnex, writeEnex, identify } from '../src/files/enex.ts'
import { readFiles } from '../src/files/import.ts'
import { zipSync } from 'fflate'

const png =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
const xml = (value: string) => new Blob([value])
const resource = (data: string, mime: string, fields = '') =>
  `<resource><data encoding="base64">${data}</data><mime>${mime}</mime>${fields}</resource>`
const note = (title: string, resources: string) =>
  `<note><title>${title}</title><content><![CDATA[<en-note>Ignore this content</en-note>]]></content>${resources}</note>`
const enex = (notes: string) =>
  xml(
    `<?xml version="1.0"?><!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export3.dtd"><en-export>${notes}</en-export>`,
  )

test('reads mixed multi-note Evernote exports, newlines, XML escapes and resource file names', async () => {
  const first = note(
    'Plan &amp; site',
    resource(
      png.match(/.{1,14}/g)!.join('\n'),
      'image/png',
      '<resource-attributes><file-name>Hall &amp; lectern.png</file-name></resource-attributes>',
    ) + resource('YWJj', 'audio/wav'),
  )
  const next = note('Room B', resource('JVBERi0xLjQ=', 'application/pdf'))
  const result = await readEnex(enex(first + next))
  assert.equal(result.skipped, 1)
  assert.equal(result.assets.length, 2)
  assert.equal(result.assets[0].note, 'Plan & site')
  assert.equal(result.assets[0].name, 'Hall & lectern.png')
  assert.equal(result.assets[0].base64, png)
  assert.equal(result.assets[1].mime, 'application/pdf')
})
test('alternate PNG representations are used for unsupported ink attachments', async () => {
  const answer = await readEnex(
    enex(
      note(
        'Ink',
        resource(
          'YWJj',
          'application/vnd.evernote.ink',
          `<alternate-data encoding="base64">${png}</alternate-data>`,
        ),
      ),
    ),
  )
  assert.equal(answer.assets[0].preview, true)
  assert.equal(answer.assets[0].mime, 'image/png')
  assert.equal(answer.assets[0].base64, png)
})
test('invalid exports and custom entity declarations fail with a useful message', async () => {
  for (const bad of [
    '<other/>',
    '<en-export>',
    '<!DOCTYPE en-export [<!ENTITY x "x">]><en-export><note><title>&x;</title></note></en-export>',
  ]) {
    await assert.rejects(readEnex(xml(bad)), /valid Evernote export/)
  }
})
test('ENEX export has matching MD5 hash, date and recoverable PNG content', async () => {
  const value = writeEnex(
    'Stage A & B <new>',
    [{ name: 'Page 1', base64: png, width: 1, height: 1 }],
    new Date('2026-03-20T14:00:00Z'),
  )
  const hash = createHash('md5').update(Buffer.from(png, 'base64')).digest('hex')
  assert.ok(value.includes('hash="' + hash + '"'))
  assert.ok(value.includes('export-date="20260320T140000Z"'))
  const result = await readEnex(xml(value))
  assert.equal(result.assets[0].base64, png)
  assert.equal(result.assets[0].note, 'Stage A & B <new>')
})
test('reads image-backed Skitch files and ZIP-based previews', async () => {
  const image = Buffer.from(png, 'base64')
  const archive = new Uint8Array(zipSync({ 'preview.png': image, 'doc.xml': new Uint8Array([0]) }))
  const result = await readFiles([new File([image], 'one.skitch'), new File([archive], 'two.skitch')])
  assert.ok('assets' in result)
  assert.equal(result.assets.length, 2)
  assert.equal(result.assets[1].name, 'preview.png')
  assert.equal(identify('JVBERi0xLjQ='), 'application/pdf')
})
test('empty unsupported exports never replace the open project', async () => {
  await assert.rejects(
    readFiles([new File([enex(note('No images', resource('YWJj', 'audio/mpeg')))], 'audio.enex')]),
    /No supported images/,
  )
})

test('finds zipped previews in ENEX Skitch attachments and ignores unrelated archives', async () => {
  const zip = Buffer.from(zipSync({ 'media/preview.png': Buffer.from(png, 'base64') })).toString(
    'base64',
  )
  const attachment = resource(
    zip,
    'application/octet-stream',
    '<resource-attributes><file-name>drawing.skitch</file-name></resource-attributes>',
  )
  const data = await readEnex(
    enex(
      note(
        'Conference',
        attachment + resource(zip, 'application/zip') + resource('UEsD', 'application/x-skitch'),
      ),
    ),
  )
  assert.equal(data.assets.length, 1)
  assert.equal(data.skipped, 2)
  assert.deepEqual(data.assets[0], {
    name: 'preview.png',
    base64: png,
    note: 'Conference',
    mime: 'image/png',
    preview: true,
  })
})
