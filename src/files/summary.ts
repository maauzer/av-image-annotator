import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb, type RGB } from 'pdf-lib'
import { equipmentName } from '../engine/connections.ts'
import { formatDistance, ruleText } from '../engine/geometry.ts'
import { names, type Project, type Mark, type Page } from '../engine/model.ts'
import { symbolById } from '../engine/symbols.ts'

const width = 595.28,
  height = 841.89
const ink = rgb(0.1, 0.14, 0.17),
  muted = rgb(0.3, 0.36, 0.4),
  green = rgb(0, 0.52, 0.3),
  rule = rgb(0.86, 0.89, 0.9)
const markColor = (hex: string) =>
  rgb(
    parseInt(hex.slice(1, 3), 16) / 255,
    parseInt(hex.slice(3, 5), 16) / 255,
    parseInt(hex.slice(5, 7), 16) / 255,
  )
const textLimit = 347
const lineHeight = 14
const endY = 775

function describe(m: Mark, p: Page, devices: Map<string, string>) {
  let kind: string = names[m.type]
  let description = m.text
  if (m.type === 'symbol') {
    kind = symbolById.get(m.symbol!)!.name
    description = equipmentName(m)
    if (m.coverage) {
      const reach = formatDistance(
        [
          { x: 0, y: 0 },
          { x: m.coverage.reach, y: 0 },
        ],
        p.scale,
      )
      description += '  ·  ' + m.coverage.angle + '° spread  ·  ' + reach + ' reach'
    }
  }
  if (m.type === 'stamp') kind = m.number ? 'No. ' + m.number : m.badge || kind
  if (m.type === 'measure') description = ruleText(m, p.scale)
  if (m.type === 'cable') {
    kind = (m.cable || '') + ' cable'
    const from = devices.get(m.fromId || ''),
      to = devices.get(m.toId || '')
    const route = from && to ? from + ' to ' + to : from ? 'From ' + from : to ? 'To ' + to : ''
    description = [m.ref, m.text, route, formatDistance(m.points, p.scale)]
      .filter(Boolean)
      .join('  ·  ')
  }
  return { kind, description }
}

// Standard PDF fonts keep common labels selectable. Render a line with the
// browser font stack when the PDF font cannot encode all of its characters.
function typesetter(pdf: PDFDocument) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const glyphs = new Map<PDFFont, Set<number>>()
  function supports(s: string, font: PDFFont) {
    if (!glyphs.has(font)) glyphs.set(font, new Set(font.getCharacterSet()))
    const codes = glyphs.get(font)!
    return Array.from(s).every((c) => codes.has(c.codePointAt(0)!))
  }
  const face = (size: number, font: PDFFont) =>
    (font.name.includes('Bold') ? 'bold ' : '') + size + 'px Arial, sans-serif'
  function measure(s: string, font: PDFFont, size: number) {
    if (supports(s, font)) return font.widthOfTextAtSize(s, size)
    ctx.font = face(size, font)
    return ctx.measureText(s).width
  }
  async function draw(
    page: PDFPage,
    s: string,
    x: number,
    y: number,
    font: PDFFont,
    size: number,
    color: RGB,
    max: number,
  ) {
    if (!s) return
    if (supports(s, font)) {
      const actual = Math.min(size, (size * max) / Math.max(1, measure(s, font, size)))
      page.drawText(s, { x, y: height - y, font, size: actual, color })
      return
    }
    const scale = 3
    const w = Math.min(max, Math.ceil(measure(s, font, size)) + 4)
    canvas.width = Math.ceil(w * scale)
    canvas.height = Math.ceil(size * 1.65 * scale)
    ctx.scale(scale, scale)
    ctx.font = face(size, font)
    ctx.fillStyle = `rgb(${color.red * 255},${color.green * 255},${color.blue * 255})`
    ctx.fillText(s, 0, size * 1.25, max)
    const image = await pdf.embedPng(canvas.toDataURL())
    page.drawImage(image, {
      x,
      y: height - y + size * 1.25 - canvas.height / scale,
      width: canvas.width / scale,
      height: canvas.height / scale,
    })
  }
  function fit(s: string, font: PDFFont, size: number, max: number) {
    const text = Array.from(s.replace(/\s+/g, ' '))
    if (measure(text.join(''), font, size) <= max) return text.join('')
    while (text.length && measure(text.join('') + '…', font, size) > max) text.pop()
    return text.join('') + '…'
  }
  function lines(s: string, font: PDFFont, size: number) {
    const out: string[] = []
    for (const paragraph of s.split(/\r?\n/)) {
      let line = ''
      for (const word of paragraph.split(/\s+/)) {
        const candidate = line ? line + ' ' + word : word
        if (measure(candidate, font, size) <= textLimit) {
          line = candidate
          continue
        }
        if (line) out.push(line)
        line = ''
        for (const letter of word) {
          if (measure(line + letter, font, size) > textLimit) {
            out.push(line)
            line = ''
          }
          line += letter
        }
      }
      if (line) out.push(line)
    }
    return out
  }
  return { draw, fit, lines }
}

export async function appendSummary(pdf: PDFDocument, doc: Project) {
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const { draw, fit, lines } = typesetter(pdf)
  let page: PDFPage
  let y = 0
  let number = 0
  const count = doc.pages.reduce((n, p) => n + p.marks.filter((m) => !m.hidden).length, 0)
  function line(at: number) {
    page.drawLine({
      start: { x: 36, y: height - at },
      end: { x: width - 36, y: height - at },
      thickness: 0.65,
      color: rule,
    })
  }
  async function start() {
    number++
    page = pdf.addPage([width, height])
    await draw(page, 'AV Annotator', 36, 44, bold, 11, green, 200)
    await draw(page, 'Annotation summary', 36, 79, bold, 24, ink, 370)
    await draw(
      page,
      count + ' visible mark' + (count === 1 ? '' : 's'),
      440,
      78,
      normal,
      11,
      muted,
      116,
    )
    await draw(page, fit(doc.name, normal, 12, 515), 36, 101, normal, 12, muted, 518)
    line(116)
    await draw(page, 'PAGE', 36, 135, bold, 8, muted, 34)
    await draw(page, 'ANNOTATION', 85, 135, bold, 8, muted, 102)
    await draw(page, 'DETAILS AND NOTES', 210, 135, bold, 8, muted, 220)
    line(145)
    line(790)
    await draw(
      page,
      'Page numbers refer to the drawings. Verify measured lengths on site.',
      36,
      808,
      normal,
      9,
      muted,
      410,
    )
    await draw(page, 'Summary  ' + number, 499, 808, bold, 9, muted, 60)
    y = 145
  }
  await start()
  if (!count) await draw(page!, 'No visible annotations.', 36, 174, normal, 11, muted, 480)
  for (const [i, p] of doc.pages.entries()) {
    const visible = p.marks.filter((m) => !m.hidden)
    const devices = new Map(
      visible.filter((m) => m.type === 'symbol').map((m) => [m.id, equipmentName(m)]),
    )
    for (const m of visible) {
      const { kind, description } = describe(m, p, devices)
      const details = lines(description, normal, 10.5).map((text) => ({ text, note: false }))
      if (m.notes) details.push(...lines(m.notes, normal, 10.5).map((text) => ({ text, note: true })))
      if (!details.length) details.push({ text: '—', note: false })
      if (y + details.length * lineHeight + 16 > endY && y > 145) await start()
      for (let pos = 0; pos < details.length;) {
        if (y + lineHeight + 16 > endY) await start()
        const amount = Math.min(Math.floor((endY - y - 16) / lineHeight), details.length - pos)
        await draw(page!, String(i + 1), 36, y + 18, bold, 10.5, ink, 42)
        page!.drawCircle({
          x: 89,
          y: height - y - 14.5,
          size: 4,
          color: markColor(m.color),
          borderColor: rule,
          borderWidth: 0.4,
        })
        await draw(page!, fit(kind, bold, 10.5, 100), 99, y + 18, bold, 10.5, ink, 101)
        for (let j = 0; j < amount; j++) {
          const { text, note } = details[pos + j]
          await draw(
            page!,
            text,
            210,
            y + 18 + j * lineHeight,
            normal,
            10.5,
            note ? muted : ink,
            textLimit,
          )
        }
        pos += amount
        y += 16 + amount * lineHeight
        line(y)
      }
    }
  }
}
