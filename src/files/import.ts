import { demoSource, newPage, newProject, type Page, type Project } from '../engine/model.ts'
import { decodeImage } from '../engine/render.ts'
import {
  asURL,
  fileBase64,
  identify,
  readArchive,
  readEnex,
  type Asset,
  type ImportList,
} from './enex.ts'
import type { AskPassword } from './pdf.ts'
import { limitPages, limitPixels, readProject, validSize } from './project.ts'

export const accept =
  '.enex,.avmark,.png,.jpg,.jpeg,.pdf,.webp,.gif,.bmp,.avif,.svg,.skitch,.skitchpng,image/*,application/pdf'
export const cleanName = (name: string) =>
  name
    .replace(/\.[a-z0-9]{2,12}$/i, '')
    .trim()
    .slice(0, 200) || 'Untitled'

export async function readFiles(files: File[]): Promise<ImportList | Project> {
  const assets: Asset[] = []
  let skipped = 0
  for (const file of files) {
    if (/\.avmark$/i.test(file.name)) {
      if (files.length !== 1) throw new Error('Open one editable project at a time.')
      const doc = readProject(await file.text())
      for (const page of doc.pages) if (page.src && page.src !== demoSource) await decodeImage(page.src)
      return doc
    }
    if (/\.enex$/i.test(file.name)) {
      const list = await readEnex(file)
      assets.push(...list.assets)
      skipped += list.skipped
      continue
    }
    if (file.size > 100 * 1024 * 1024) throw new Error(file.name + ' exceeds the 100 MB file limit.')
    if (/\.skitch$/i.test(file.name) && (await file.slice(0, 2).text()) === 'PK') {
      assets.push(...(await readArchive(new Uint8Array(await file.arrayBuffer()))))
      continue
    }
    const base64 = await fileBase64(file)
    const mime = identify(base64, file.type)
    if (mime && base64) assets.push({ name: file.name, mime, base64 })
    else skipped++
  }
  if (!assets.length)
    throw new Error(
      'No supported images or PDFs found. For a legacy sketch, save it as a PNG or PDF in Evernote first.',
    )
  return { assets, skipped }
}

export async function openAssets(
  assets: Asset[],
  remaining: number,
  ask: AskPassword,
  progress: (text: string) => void,
): Promise<Project> {
  const pages: Page[] = []
  for (const [i, asset] of assets.entries()) {
    if (pages.length >= remaining)
      throw new Error(`Choose fewer pages. A project can contain ${limitPages} pages.`)
    progress('Opening ' + (i + 1) + ' of ' + assets.length + '…')
    if (asset.mime === 'application/pdf') {
      const { pdfPages } = await import('./pdf.ts')
      pages.push(...(await pdfPages(asset, remaining - pages.length, ask, progress)))
      continue
    }
    const name = cleanName(asset.name)
    let src = asURL(asset)
    // SVGs only enter the browser's inert image decoder. They never enter the DOM.
    const image = await decodeImage(src)
    const w = image.naturalWidth,
      h = image.naturalHeight
    if (w < 1 || h < 1) throw new Error('Empty image in ' + asset.name)
    const ratio = Math.min(1, 16384 / Math.max(w, h), Math.sqrt(limitPixels / (w * h)))
    const width = Math.max(1, Math.floor(w * ratio)),
      height = Math.max(1, Math.floor(h * ratio))
    if (!validSize(width, height)) throw new Error('Image size is unsupported.')
    if (ratio < 1 || ['image/svg+xml', 'image/gif', 'image/bmp'].includes(asset.mime)) {
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      canvas.getContext('2d')!.drawImage(image, 0, 0, width, height)
      src = canvas.toDataURL('image/png')
      if (src === 'data:,') throw new Error('Image is too large for this browser.')
      canvas.width = 0
    }
    pages.push(newPage(name, width, height, src))
  }
  const multiple = assets.some((a) => a.note !== assets[0].note)
  return newProject(multiple ? 'Evernote diagrams' : assets[0].note || cleanName(assets[0].name), pages)
}
