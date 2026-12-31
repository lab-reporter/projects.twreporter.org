import type { Marker, PointShape } from './content'

// 共用的標記（marker）canvas 繪製工具。
// 這些原本內嵌在 card.svelte.ts，抽出成獨立模組後，
// 敘事捲動頁（CardState）與設計出圖頁（CesiumDesign）可共用同一套繪製邏輯。

export const DPR =
  typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1

const LIST_INDENT = 8

export type LabelLine = { text: string; prefix: string; indent: number }
export type ParsedLabel = { lines: LabelLine[]; hasList: boolean }

// Parse a marker label into renderable lines. Supports plain text (split by
// literal "\n"), and single-level <ul>/<ol> lists which can be mixed with
// plain text. Labels without list tags keep the previous behavior exactly.
export function parseLabel(label: string): ParsedLabel {
  if (typeof document === 'undefined' || !/<(ul|ol|li)\b/i.test(label)) {
    return {
      lines: label
        .split('\\n')
        .map((text) => ({ text, prefix: '', indent: 0 })),
      hasList: false,
    }
  }

  const container = document.createElement('div')
  container.innerHTML = label

  const lines: LabelLine[] = []
  let hasList = false

  const pushText = (raw: string) => {
    raw.split('\\n').forEach((seg) => {
      const text = seg.trim()
      if (text !== '') lines.push({ text, prefix: '', indent: 0 })
    })
  }

  container.childNodes.forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pushText(node.textContent ?? '')
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return

    const el = node as HTMLElement
    const tag = el.tagName.toLowerCase()
    if (tag === 'ul' || tag === 'ol') {
      hasList = true
      const items = Array.from(el.children).filter(
        (c) => c.tagName.toLowerCase() === 'li',
      )
      items.forEach((li, i) => {
        lines.push({
          text: (li.textContent ?? '').trim(),
          prefix: tag === 'ol' ? `${i + 1}. ` : '• ',
          indent: LIST_INDENT,
        })
      })
    } else if (tag === 'br') {
      lines.push({ text: '', prefix: '', indent: 0 })
    } else {
      pushText(el.textContent ?? '')
    }
  })

  return { lines, hasList }
}

export function createDefaultCanvas(
  parsed: ParsedLabel,
  opts: {
    fontSize: number
    textColor: string
    bgColor: string
    lineSpacing: number
  },
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const px = 12
  const py = 8

  const { lines, hasList } = parsed
  const lineH = opts.fontSize * opts.lineSpacing

  ctx.font = `${opts.fontSize}px sans-serif`
  const maxW = Math.max(
    ...lines.map((l) => l.indent + ctx.measureText(l.prefix + l.text).width),
  )

  const logicalW = maxW + px * 2
  const logicalH = lineH * lines.length + py * 2

  canvas.width = logicalW * DPR
  canvas.height = logicalH * DPR
  ctx.scale(DPR, DPR)

  ctx.fillStyle = opts.bgColor
  ctx.fillRect(0, 0, logicalW, logicalH)

  ctx.fillStyle = opts.textColor
  ctx.font = `${opts.fontSize}px sans-serif`
  ctx.textBaseline = 'middle'
  if (hasList) {
    ctx.textAlign = 'left'
    lines.forEach((line, i) => {
      ctx.fillText(
        line.prefix + line.text,
        px + line.indent,
        py + lineH * i + lineH / 2,
      )
    })
  } else {
    ctx.textAlign = 'center'
    lines.forEach((line, i) => {
      ctx.fillText(line.text, logicalW / 2, py + lineH * i + lineH / 2)
    })
  }

  return canvas
}

export function createPinCanvas(
  parsed: ParsedLabel,
  opts: {
    lineHeight: number
    dotRadius: number
    fontSize: number
    color: string
    textColor: string
    lineSpacing: number
    shadow: boolean
    shadowBlur: number
    shadowOffsetX: number
    shadowOffsetY: number
    shadowColor: string
  },
): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  const px = 12
  const py = 8

  const margin = opts.shadow
    ? opts.shadowBlur + Math.max(opts.shadowOffsetX, opts.shadowOffsetY)
    : 0

  const { lines, hasList } = parsed
  const textLineH = opts.fontSize * opts.lineSpacing

  ctx.font = `${opts.fontSize}px sans-serif`
  const maxW = Math.max(
    ...lines.map((l) => l.indent + ctx.measureText(l.prefix + l.text).width),
  )
  const labelW = maxW + px * 2
  const labelH = textLineH * lines.length + py * 2

  const logicalW = Math.max(labelW, opts.dotRadius * 2) + 2 + margin * 2
  const logicalH = labelH + opts.lineHeight + opts.dotRadius + 1 + margin

  canvas.width = logicalW * DPR
  canvas.height = logicalH * DPR
  ctx.scale(DPR, DPR)

  const cx = logicalW / 2
  const top = margin

  const setShadow = () => {
    ctx.shadowColor = opts.shadowColor
    ctx.shadowBlur = opts.shadowBlur
    ctx.shadowOffsetX = opts.shadowOffsetX
    ctx.shadowOffsetY = opts.shadowOffsetY
  }
  const clearShadow = () => {
    ctx.shadowColor = 'transparent'
    ctx.shadowBlur = 0
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 0
  }

  if (opts.shadow) setShadow()
  ctx.fillStyle = opts.color
  const labelX = cx - labelW / 2
  ctx.fillRect(labelX, top, labelW, labelH)
  if (opts.shadow) clearShadow()

  ctx.fillStyle = opts.textColor
  ctx.font = `${opts.fontSize}px sans-serif`
  ctx.textBaseline = 'middle'
  if (hasList) {
    ctx.textAlign = 'left'
    lines.forEach((line, i) => {
      ctx.fillText(
        line.prefix + line.text,
        labelX + px + line.indent,
        top + py + textLineH * i + textLineH / 2,
      )
    })
  } else {
    ctx.textAlign = 'center'
    lines.forEach((line, i) => {
      ctx.fillText(line.text, cx, top + py + textLineH * i + textLineH / 2)
    })
  }

  ctx.strokeStyle = opts.color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx, top + labelH)
  ctx.lineTo(cx, top + labelH + opts.lineHeight)
  ctx.stroke()

  if (opts.shadow) setShadow()
  ctx.fillStyle = opts.color
  ctx.beginPath()
  ctx.arc(cx, top + labelH + opts.lineHeight, opts.dotRadius, 0, Math.PI * 2)
  ctx.fill()
  if (opts.shadow) clearShadow()

  return canvas
}

export function createShapeCanvas(
  shape: PointShape,
  size: number,
  color: string,
  outlineColor: string,
  outlineWidth: number,
): HTMLCanvasElement {
  const padding = outlineWidth + 1
  const canvas = document.createElement('canvas')
  const dim = size * 2 + padding * 2
  canvas.width = dim
  canvas.height = dim
  const ctx = canvas.getContext('2d')!
  const cx = dim / 2
  const cy = dim / 2
  const r = size

  ctx.fillStyle = color
  ctx.strokeStyle = outlineColor
  ctx.lineWidth = outlineWidth

  ctx.beginPath()
  switch (shape) {
    case 'circle':
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      break
    case 'square':
      ctx.rect(cx - r, cy - r, r * 2, r * 2)
      break
    case 'triangle': {
      const h = r * Math.sqrt(3)
      ctx.moveTo(cx, cy - r)
      ctx.lineTo(cx + h / 2, cy + r / 2)
      ctx.lineTo(cx - h / 2, cy + r / 2)
      ctx.closePath()
      break
    }
    case 'diamond':
      ctx.moveTo(cx, cy - r)
      ctx.lineTo(cx + r, cy)
      ctx.lineTo(cx, cy + r)
      ctx.lineTo(cx - r, cy)
      ctx.closePath()
      break
    case 'star': {
      const spikes = 5
      const outerR = r
      const innerR = r * 0.4
      for (let i = 0; i < spikes * 2; i++) {
        const rad = (Math.PI / 2) * -1 + (Math.PI / spikes) * i
        const sr = i % 2 === 0 ? outerR : innerR
        const px = cx + Math.cos(rad) * sr
        const py = cy + Math.sin(rad) * sr
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      break
    }
  }

  ctx.fill()
  if (outlineWidth > 0) ctx.stroke()

  return canvas
}

// 依單一 marker 設定產生對應的 canvas（pin 樣式或預設方框樣式）。
// 封裝原本內嵌在 CardState.addMarkers 的樣式選擇邏輯，供多處共用。
export function buildMarkerCanvas(marker: Marker): HTMLCanvasElement {
  const {
    label,
    color,
    bgColor,
    size,
    markerStyle,
    lineHeight,
    dotRadius,
    lineSpacing,
    shadow,
    shadowBlur,
    shadowOffsetX,
    shadowOffsetY,
    shadowColor,
  } = marker

  const fontSize = Number((size ?? '16px').replace('px', ''))
  const spacing = lineSpacing ? Number(lineSpacing) : 1.4
  const parsedLabel = parseLabel(label)

  return markerStyle === 'pin'
    ? createPinCanvas(parsedLabel, {
        lineHeight: lineHeight ? Number(lineHeight) : 80,
        dotRadius: dotRadius ? Number(dotRadius) : 6,
        fontSize,
        color: bgColor ?? 'rgba(160, 32, 32, 0.9)',
        textColor: color ?? '#FFFFFF',
        lineSpacing: spacing,
        shadow: shadow === 'yes',
        shadowBlur: shadowBlur ? Number(shadowBlur) : 6,
        shadowOffsetX: shadowOffsetX ? Number(shadowOffsetX) : 2,
        shadowOffsetY: shadowOffsetY ? Number(shadowOffsetY) : 2,
        shadowColor: shadowColor ?? 'rgba(0,0,0,0.4)',
      })
    : createDefaultCanvas(parsedLabel, {
        fontSize,
        textColor: color ?? '#FFFFFF',
        bgColor: bgColor ?? 'rgba(0, 0, 0, 0.65)',
        lineSpacing: spacing,
      })
}
