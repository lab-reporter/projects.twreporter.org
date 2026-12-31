import type { Marker, VectorEntry } from './content'

// 產生可貼回 Google Doc 的 ArchieML 片段。
// 序列化眉角:ArchieML 的物件陣列靠「第一個 key 重複」分項
// (向量=url、標記=x),因此 url / x 必須排在每個項目的第一行。

export function serializeVector(entry: VectorEntry): string {
  const lines = [`url: ${entry.url}`]
  const keys: (keyof VectorEntry)[] = [
    'stroke',
    'strokeWidth',
    'fill',
    'clampToGround',
    'pointSize',
    'pointColor',
    'pointShape',
    'pointIcon',
    'pointOutlineColor',
    'pointOutlineWidth',
  ]
  keys.forEach((k) => {
    const v = entry[k]
    if (v !== undefined && v !== '') lines.push(`${k}: ${v}`)
  })
  return lines.join('\n')
}

export function serializeMarker(m: Marker): string {
  const lines = [`x: ${m.x}`, `y: ${m.y}`, `label: ${m.label}`]
  const keys: (keyof Marker)[] = [
    'color',
    'bgColor',
    'size',
    'offsetY',
    'markerStyle',
    'lineHeight',
    'dotRadius',
    'animate',
    'lineSpacing',
    'shadow',
    'shadowBlur',
    'shadowOffsetX',
    'shadowOffsetY',
    'shadowColor',
  ]
  keys.forEach((k) => {
    const v = m[k]
    if (v !== undefined && v !== '') lines.push(`${k}: ${v}`)
  })
  return lines.join('\n')
}

// 地形光照為頂層 scalar 欄位（與 basemap/brightness 同層），逐行輸出即可貼回文件。
export function serializeLighting(o: {
  enabled: boolean
  azimuth: number
  elevation: number
  strength: number
  color: string
}): string {
  return [
    `lighting: ${o.enabled ? 'yes' : 'no'}`,
    `lightAzimuth: ${o.azimuth}`,
    `lightElevation: ${o.elevation}`,
    `lightStrength: ${o.strength}`,
    `lightColor: ${o.color}`,
  ].join('\n')
}

// 以區塊標頭包起多個項目,可整段貼回文件對應區塊
export function wrapBlock(name: string, items: string[]): string {
  return `[${name}]\n${items.join('\n\n')}\n[]`
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // 剪貼簿 API 不可用(非 https 等):退回隱藏 textarea 方案
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}
