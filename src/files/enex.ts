import { SaxesParser } from 'saxes'
import { md5 } from '@noble/hashes/legacy.js'
import { bytesToHex } from '@noble/hashes/utils.js'

export interface Asset {
  name: string
  note?: string
  mime: string
  base64: string
  preview?: boolean
}
export const asURL = (a: Asset) => 'data:' + a.mime + ';base64,' + a.base64
export function toBytes(b64: string) {
  const raw = atob(b64)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}
export async function fileBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const chunks: string[] = []
  // Keep the argument count bounded and all intermediate chunks divisible by 3.
  const block = 24 * 1024
  for (let i = 0; i < bytes.length; i += block)
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + block))))
  return chunks.join('')
}
export function identify(value: string, mime = '') {
  if (value.startsWith('iVBORw0KGgo')) return 'image/png'
  if (value.startsWith('/9j/')) return 'image/jpeg'
  if (value.startsWith('R0lGOD')) return 'image/gif'
  if (value.startsWith('JVBER')) return 'application/pdf'
  if (value.startsWith('Qk')) return 'image/bmp'
  try {
    const start = atob(value.slice(0, 320))
    if (start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP') return 'image/webp'
    if (start.slice(4, 12) === 'ftypavif') return 'image/avif'
    if (/<svg(?:\s|>)/i.test(start)) return 'image/svg+xml'
  } catch {
    return ''
  }
  return /^(image\/(png|jpeg|gif|webp|bmp|avif|svg\+xml)|application\/pdf)$/.test(mime) ? mime : ''
}
export async function readArchive(
  input: Uint8Array,
  budget = { remaining: 96 * 1024 * 1024 },
): Promise<Asset[]> {
  const { unzipSync } = await import('fflate')
  const entries = unzipSync(input, {
    filter: (entry) => {
      if (!/\.(png|jpe?g|pdf|webp)$/i.test(entry.name) || entry.name.startsWith('__MACOSX/'))
        return false
      budget.remaining -= entry.originalSize
      if (budget.remaining < 0) throw new Error('This archive is too large.')
      return true
    },
  })
  const assets: Asset[] = []
  for (const [name, bytes] of Object.entries(entries)) {
    const base64 = await fileBase64(new Blob([new Uint8Array(bytes)]))
    const mime = identify(base64)
    if (mime) assets.push({ name: name.split('/').pop()!, mime, base64, preview: true })
  }
  return assets
}

interface Resource {
  data: string
  alternate: string
  name: string
  mime: string
}
export interface ImportList {
  assets: Asset[]
  skipped: number
}

// Saxes never loads an external DTD, follows links or interprets note HTML.
// Only attachment payloads and their display names cross into the editor.
export async function readEnex(blob: Blob): Promise<ImportList> {
  if (blob.size > 280 * 1024 * 1024)
    throw new Error('Export a smaller selection of Evernote notes (up to 280 MB per ENEX file).')
  const assets: Asset[] = []
  let skipped = 0,
    title = '',
    resource: Resource | undefined
  const path: string[] = []
  const parser = new SaxesParser()
  parser.on('doctype', (d) => {
    if (d.includes('[')) throw new Error('Custom XML entities are not supported.')
  })
  parser.on('opentag', (tag) => {
    path.push(tag.name)
    if (path.length > 60) throw new Error('Too many nested XML elements.')
    if (path.length === 1 && tag.name !== 'en-export')
      throw new Error('Select an Evernote ENEX export.')
    if (path.length === 2 && tag.name === 'note') title = ''
    if (path.length === 3 && tag.name === 'resource')
      resource = { data: '', alternate: '', name: '', mime: '' }
  })
  function text(value: string) {
    const tag = path.at(-1)
    if (tag === 'title' && path.length === 3) title = (title + value).slice(0, 255)
    if (!resource) return
    if (tag === 'mime') resource.mime += value
    if (tag === 'file-name') resource.name = (resource.name + value).slice(0, 255)
    if (tag === 'data') resource.data += value.replace(/\s+/g, '')
    if (tag === 'alternate-data') resource.alternate += value.replace(/\s+/g, '')
  }
  parser.on('text', text)
  parser.on('cdata', text)
  parser.on('closetag', (tag) => {
    if (tag.name === 'resource' && resource) {
      const r = resource
      resource = undefined
      const type = identify(r.data, r.mime.trim().toLowerCase())
      const previewType = identify(r.alternate)
      const isSketch =
        r.data.startsWith('UEsD') && (/\.skitch$/i.test(r.name) || /skitch/i.test(r.mime))
      const usePreview = (!(type && r.data) || isSketch) && !!previewType
      const base64 = usePreview ? r.alternate : r.data
      const mime = usePreview ? previewType : isSketch ? 'application/x-skitch' : type
      if (mime && base64 && /^[A-Za-z0-9+/]+={0,2}$/.test(base64) && base64.length % 4 !== 1) {
        const note = title.trim() || 'Evernote note'
        const name = r.name.trim() || note + '.' + mime.split('/')[1].split('+')[0]
        assets.push({ name, note, mime, base64, preview: usePreview })
      } else skipped++
    }
    path.pop()
  })
  const stream = blob.stream().pipeThrough(new TextDecoderStream()).getReader()
  try {
    for (;;) {
      const chunk = await stream.read()
      if (chunk.done) break
      parser.write(chunk.value)
    }
    parser.close()
  } catch {
    await stream.cancel().catch(() => {})
    throw new Error(
      'This is not a valid Evernote export. Export the note as ENEX in Evernote for desktop and try again.',
    )
  } finally {
    stream.releaseLock()
  }
  // Some older exports store the preview as an entry inside a Skitch
  // attachment. Decode only these archives, after XML parsing has finished.
  const expanded: Asset[] = []
  const budget = { remaining: 96 * 1024 * 1024 }
  for (const asset of assets) {
    if (asset.mime !== 'application/x-skitch') {
      expanded.push(asset)
      continue
    }
    try {
      const previews = await readArchive(toBytes(asset.base64), budget)
      if (!previews.length) skipped++
      for (const preview of previews) expanded.push({ ...preview, note: asset.note })
    } catch {
      skipped++
    }
  }
  return { assets: expanded, skipped }
}

function xml(s: string) {
  return s
    .replace(/[\u0000-\u001f]/g, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}
export function writeEnex(
  name: string,
  pages: { name: string; base64: string; width: number; height: number }[],
  date = new Date(),
) {
  const time = date.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const media: string[] = [],
    resources: string[] = []
  for (const [i, page] of pages.entries()) {
    // ENML requires the MD5 digest of the *binary* resource in en-media.
    const hash = bytesToHex(md5(toBytes(page.base64)))
    media.push(`<div><en-media type="image/png" hash="${hash}"/></div>`)
    const file = xml(page.name.slice(0, 200).replace(/[\\/:*?"<>|]/g, '_') || 'Page')
    resources.push(
      `<resource><data encoding="base64">${page.base64}</data><mime>image/png</mime><width>${page.width}</width><height>${page.height}</height><resource-attributes><file-name>${i + 1} - ${file}.png</file-name></resource-attributes></resource>`,
    )
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-export SYSTEM "http://xml.evernote.com/pub/evernote-export4.dtd">
<en-export export-date="${time}" application="AV Annotator" version="1.0">
<note><title>${xml(name.slice(0, 255))}</title>
<content><![CDATA[<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE en-note SYSTEM "http://xml.evernote.com/pub/enml2.dtd">
<en-note>${media.join('')}</en-note>]]></content>
<created>${time}</created><updated>${time}</updated>
${resources.join('\n')}</note></en-export>`
}
