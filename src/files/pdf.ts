import { getDocument, GlobalWorkerOptions, PasswordResponses } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { newPage, type Page } from '../engine/model.ts'
import { toBytes, type Asset } from './enex.ts'

GlobalWorkerOptions.workerSrc = worker

export type AskPassword = (name: string, incorrect: boolean) => Promise<string | null>

export async function pdfPages(
  asset: Asset,
  remaining: number,
  ask: AskPassword,
  progress: (value: string) => void,
) {
  const base = new URL(import.meta.env.DEV ? './node_modules/pdfjs-dist/' : './pdf/', document.baseURI)
    .href
  const task = getDocument({
    data: toBytes(asset.base64),
    cMapUrl: base + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: base + 'standard_fonts/',
    wasmUrl: base + 'wasm/',
    iccUrl: base + 'iccs/',
    enableXfa: false,
    maxImageSize: 64_000_000,
  })
  let cancelled = false
  task.onPassword = (send: (value: string | Error) => void, reason: number) => {
    void ask(asset.name, reason === PasswordResponses.INCORRECT_PASSWORD).then((value) => {
      if (value === null) {
        cancelled = true
        send(new Error('Cancelled'))
      } else send(value)
    })
  }
  try {
    const pdf = await task.promise
    if (pdf.numPages > remaining)
      throw new RangeError(
        'This document has too many pages. Choose up to ' + remaining + ' more pages.',
      )
    const result: Page[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      progress('Opening PDF page ' + i + ' of ' + pdf.numPages + '…')
      const pdfPage = await pdf.getPage(i)
      const points = pdfPage.getViewport({ scale: 1 })
      if (Math.max(points.width, points.height) > 14400)
        throw new RangeError('This PDF exceeds the supported page size of 200 inches.')
      const ratio = Math.min(2.5, 3400 / Math.max(points.width, points.height))
      const viewport = pdfPage.getViewport({ scale: ratio })
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.ceil(viewport.width))
      canvas.height = Math.max(1, Math.ceil(viewport.height))
      await pdfPage.render({ canvas, viewport }).promise
      const title = asset.name.replace(/\.pdf$/i, '') + (pdf.numPages > 1 ? ' · ' + i : '')
      const src = canvas.toDataURL('image/png')
      if (src === 'data:,') throw new RangeError('This page is too large to open on this device.')
      const page = newPage(title, canvas.width, canvas.height, src)
      page.pdfPoints = { width: points.width, height: points.height }
      result.push(page)
      pdfPage.cleanup()
      canvas.width = 0
    }
    return result
  } catch (error) {
    if (cancelled) throw new DOMException('Import cancelled', 'AbortError')
    if (error instanceof RangeError) throw error
    throw new Error('Could not render ' + asset.name + '. Check that it is a valid PDF.')
  } finally {
    await task.destroy()
  }
}
