import * as Cesium from 'cesium'
import { onDestroy } from 'svelte'
import { cardTiles, cardWaterHeight, cardWaterTile, defaultWaterIndex, isMobile, parseCamera, resolveCamera, vectorEntryToOptions, waterWavesEnabled, type Card, type Content, type VectorEntry, type VectorOptions, type PointShape } from './content'
import { createTileProvider } from './tiles'

type LoadedResource<T> = {
  source: string
  value: T
}

type PendingVector = {
  source: string
  dataSource?: Cesium.GeoJsonDataSource
}

type CardStateOptions = {
  getViewer: () => Cesium.Viewer | undefined
  getContent: () => Content | undefined
  // 地圖是否在視口內（useCesium 的 IntersectionObserver 狀態）；
  // 供水波動畫「捲走即停」使用，未提供時視為可見。
  getVisible?: () => boolean
}

const imageRectangle = Cesium.Rectangle.fromDegrees(
  121.5353550179566,
  25.01039707562923,
  121.53852914474925,
  25.012477589373418,
)

function entriesFor(
  cards: Card[],
  field: 'image',
): [number, string][] {
  return cards.flatMap((card, index) =>
    card[field] ? [[index, card[field]]] : [],
  )
}

// 效能改良：資源 reconcile（差異化增刪）。
// 切換卡片時不採「全部移除再全部重建」的做法，而是比對「目前應該存在的資源」
// 與「已載入的資源」兩份清單，只移除不再需要的、只新增缺少的。
// 圖磚圖層、疊加影像、標記都走這套機制，避免捲動換卡時
// 重複下載圖磚、重建 billboard 造成的閃爍與網路浪費。
function reconcile<T>({
  entries,
  activeIndex,
  loaded,
  add,
  remove,
  accumulate = true,
}: {
  entries: [number, string][]
  activeIndex: number
  loaded: Map<number, LoadedResource<T>>
  add: (source: string) => T | undefined
  remove: (value: T) => void
  accumulate?: boolean
}) {
  const active = accumulate
    ? entries.filter(([index]) => index <= activeIndex)
    : entries.filter(([index]) => index === activeIndex)

  const desired = new Map(
    active.filter(([, value]) => value !== 'none'),
  )

  // Re-key loaded entries whose source still exists in desired at a different index
  if (!accumulate) {
    const rekey: [number, number][] = []
    desired.forEach((source, desiredIndex) => {
      if (loaded.has(desiredIndex)) return
      for (const [loadedIndex, resource] of loaded) {
        if (resource.source === source && !desired.has(loadedIndex)) {
          rekey.push([loadedIndex, desiredIndex])
          break
        }
      }
    })
    for (const [from, to] of rekey) {
      const resource = loaded.get(from)!
      loaded.delete(from)
      loaded.set(to, resource)
    }
  }

  loaded.forEach((resource, index) => {
    if (desired.get(index) === resource.source) return

    remove(resource.value)
    loaded.delete(index)
  })

  desired.forEach((source, index) => {
    if (loaded.has(index)) return

    const value = add(source)
    if (value) loaded.set(index, { source, value })
  })
}

function fadeIn(
  layer: Cesium.ImageryLayer,
  layers: Cesium.ImageryLayerCollection,
  requestRender: () => void,
) {
  layer.alpha = 0
  const startTime = performance.now()
  const duration = 1000

  const animate = (now: number) => {
    if (!layers.contains(layer)) return

    layer.alpha = Math.min((now - startTime) / duration, 1)
    requestRender()
    if (layer.alpha < 1) requestAnimationFrame(animate)
  }

  requestAnimationFrame(animate)
}

function fadeOut(
  layer: Cesium.ImageryLayer,
  layers: Cesium.ImageryLayerCollection,
  requestRender: () => void,
) {
  const startAlpha = layer.alpha
  const startTime = performance.now()
  const duration = 1000

  const animate = (now: number) => {
    if (!layers.contains(layer)) return

    const t = Math.min((now - startTime) / duration, 1)
    layer.alpha = startAlpha * (1 - t)
    requestRender()

    if (t < 1) {
      requestAnimationFrame(animate)
    } else {
      layers.remove(layer)
    }
  }

  requestAnimationFrame(animate)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function normalizeAngle(a: number): number {
  a = a % (2 * Math.PI)
  if (a > Math.PI) a -= 2 * Math.PI
  if (a < -Math.PI) a += 2 * Math.PI
  return a
}

function lerpAngle(a: number, b: number, t: number): number {
  a = normalizeAngle(a)
  b = normalizeAngle(b)
  let diff = b - a
  if (diff > Math.PI) diff -= 2 * Math.PI
  if (diff < -Math.PI) diff += 2 * Math.PI
  return a + diff * t
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

const DPR = typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1

const LIST_INDENT = 8

type LabelLine = { text: string; prefix: string; indent: number }
type ParsedLabel = { lines: LabelLine[]; hasList: boolean }

// Parse a marker label into renderable lines. Supports plain text (split by
// literal "\n"), and single-level <ul>/<ol> lists which can be mixed with
// plain text. Labels without list tags keep the previous behavior exactly.
function parseLabel(label: string): ParsedLabel {
  if (typeof document === 'undefined' || !/<(ul|ol|li)\b/i.test(label)) {
    return {
      lines: label.split('\\n').map((text) => ({ text, prefix: '', indent: 0 })),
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

function createDefaultCanvas(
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
      ctx.fillText(line.prefix + line.text, px + line.indent, py + lineH * i + lineH / 2)
    })
  } else {
    ctx.textAlign = 'center'
    lines.forEach((line, i) => {
      ctx.fillText(line.text, logicalW / 2, py + lineH * i + lineH / 2)
    })
  }

  return canvas
}

function createPinCanvas(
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

  const margin = opts.shadow ? opts.shadowBlur + Math.max(opts.shadowOffsetX, opts.shadowOffsetY) : 0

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

type MarkerBillboard = {
  billboard: Cesium.Billboard
  sourceCanvas: HTMLCanvasElement
  animateIn: boolean
  animateOut: boolean
}

type MarkerAnimation = { cancelled: boolean }

const MARKER_ANIM_DURATION = 500

function animateMarker(
  billboard: Cesium.Billboard,
  direction: 'in' | 'out',
  targetScale: number,
  anim: MarkerAnimation,
  requestRender: () => void,
  onComplete?: () => void,
) {
  const startTime = performance.now()

  const step = (now: number) => {
    if (anim.cancelled) return

    let t = Math.min((now - startTime) / MARKER_ANIM_DURATION, 1)
    const eased = direction === 'in'
      ? 1 - Math.pow(1 - t, 3)
      : Math.pow(1 - t, 3)

    billboard.scale = targetScale * (0.3 + 0.7 * eased)
    billboard.color = new Cesium.Color(1, 1, 1, eased)
    requestRender()

    if (t < 1) {
      requestAnimationFrame(step)
    } else {
      if (direction === 'in') {
        billboard.scale = targetScale
        billboard.color = Cesium.Color.WHITE
      }
      onComplete?.()
    }
  }

  requestAnimationFrame(step)
}

function createShapeCanvas(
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

export class CardState {
  activeIndex = $state(0)
  scrollOffset = $state(0)
  // 水位滑桿卡片目前選中的檔位；換卡或內容更新時重置為該卡預設（見 Effect 1）。
  waterLevelIndex = $state(-1)
  private lastWaterCardIndex = -1
  private lastWaterContent: Content | null = null

  private viewer?: Cesium.Viewer
  // 卡片圖磚可多張，key 用 `${cardIndex}-${tileIndex}`（比照 vectors）。
  private readonly tileLayers = new Map<
    string,
    LoadedResource<Cesium.ImageryLayer>
  >()
  private readonly imageLayers = new Map<
    number,
    LoadedResource<Cesium.ImageryLayer>
  >()
  // 標記改為「逐顆」追蹤：key 用 `${cardIndex}-${markerIndex}`，
  // 每顆標記各自為一筆，source 為單顆標記的 JSON。這樣跨卡共有的同一顆標記
  // 可透過 re-key 沿用既有 billboard，不重播淡入淡出（見 syncMarkers）。
  private readonly markerBillboards = new Map<
    string,
    LoadedResource<MarkerBillboard>
  >()
  private globalMarkerBillboards: MarkerBillboard[] = []
  private globalMarkersSource: string | null = null
  private readonly vectors = new Map<string, PendingVector>()
  private billboardCollection?: Cesium.BillboardCollection
  private readonly activeAnimations = new Set<MarkerAnimation>()
  private initialViewSet = false
  private rafId = 0

  // ---- 3D 水面（waterSurface=yes）：多邊形實體 + 高度連續補間 + 水波 primitive ----
  private waterEntity?: Cesium.Entity
  private wavePrimitive?: Cesium.Primitive
  private waterPolygonSource: string | null = null
  private waterPositions: Cesium.Cartesian3[] | null = null
  private waterUp: Cesium.Cartesian3 | null = null
  private waterHeight = 0
  private waterTweenSeq = 0
  private waterLoadSeq = 0
  private savedDepthTest: boolean | null = null
  private savedRequestRenderMode: boolean | null = null

  constructor(private readonly options: CardStateOptions) {
    // Effect 1: Viewer initialization and resource management (discrete, only on activeIndex change)
    $effect(() => {
      const viewer = this.options.getViewer()
      const content = this.options.getContent()

      if (!viewer || !content?.cards.length) return

      if (this.activeIndex >= content.cards.length) {
        this.activeIndex = 0
        return
      }

      if (this.viewer && this.viewer !== viewer) {
        this.destroyResources()
        this.initialViewSet = false
      }
      this.viewer = viewer

      if (!this.initialViewSet) {
        const card = content.cards[0]
        const { position, orientation } = parseCamera(resolveCamera(card))
        viewer.camera.setView({
          destination: Cesium.Cartesian3.fromArray([
            position.x,
            position.y,
            position.z,
          ]),
          orientation,
        })
        viewer.scene.requestRender()
        this.initialViewSet = true
      }

      // 換卡（或內容更新）時把水位滑桿重置為該卡的預設檔位
      // （讀者捲走再回來狀態才一致）。賦值會讓本 effect 重跑一次，第二輪值相同即穩定。
      if (
        this.lastWaterCardIndex !== this.activeIndex ||
        this.lastWaterContent !== content
      ) {
        this.lastWaterCardIndex = this.activeIndex
        this.lastWaterContent = content
        const def = defaultWaterIndex(content.cards[this.activeIndex])
        if (this.waterLevelIndex !== def) this.waterLevelIndex = def
      }

      // Only reads activeIndex (not scrollOffset), so only runs on card switch
      // （水位滑桿卡片另外讀 waterLevelIndex，拖動滑桿也會觸發同步；
      //  水波動畫另外讀 getVisible()，地圖捲出視口也會觸發同步）
      const visible = this.options.getVisible ? this.options.getVisible() : true
      this.syncGlobalMarkers(content.globalMarkers)
      this.syncResources(content.cards)
      this.syncWaterSurface(content.cards, visible)
    })

    // Effect 2: Camera interpolation (continuous, throttled to one setView per frame)
    // 效能改良：rAF 節流相機更新。
    // 捲動事件觸發頻率可能高於螢幕更新率，若每次 scrollOffset 變動都直接
    // setView 會做多餘的計算與重繪。這裡改用 requestAnimationFrame 合併：
    // 同一幀內多次捲動只保留最後一次，每幀最多執行一次相機內插與重繪。
    $effect(() => {
      const viewer = this.options.getViewer()
      const content = this.options.getContent()
      if (!viewer || !content?.cards.length) return

      const index = this.activeIndex
      const offset = this.scrollOffset

      if (this.rafId) cancelAnimationFrame(this.rafId)
      this.rafId = requestAnimationFrame(() => {
        this.rafId = 0
        if (viewer.isDestroyed()) return
        this.interpolateCameraAt(content.cards, index, offset)
      })
    })

    onDestroy(() => {
      if (this.rafId) cancelAnimationFrame(this.rafId)
      this.destroyResources()
    })
  }

  get cards() {
    return this.options.getContent()?.cards ?? []
  }

  get hasCards() {
    return this.cards.length > 0
  }

  private requestRender() {
    if (this.viewer && !this.viewer.isDestroyed()) {
      this.viewer.scene.requestRender()
    }
  }

  private interpolateCameraAt(cards: Card[], currentIndex: number, offset: number) {
    if (!this.viewer || cards.length === 0) return

    const t = Math.max(0, Math.min(1, offset))

    const currentCard = cards[currentIndex]
    const nextCard = cards[Math.min(currentIndex + 1, cards.length - 1)]

    // parseCamera 內部有結果快取（見 content.ts），此處每幀呼叫不會重複解析字串
    const camA = parseCamera(resolveCamera(currentCard))
    const camB = parseCamera(resolveCamera(nextCard))

    const easedT = currentCard === nextCard ? 0 : easeInOutCubic(t)

    const position = Cesium.Cartesian3.fromArray([
      lerp(camA.position.x, camB.position.x, easedT),
      lerp(camA.position.y, camB.position.y, easedT),
      lerp(camA.position.z, camB.position.z, easedT),
    ])

    this.viewer.camera.setView({
      destination: position,
      orientation: {
        heading: lerpAngle(
          camA.orientation.heading,
          camB.orientation.heading,
          easedT,
        ),
        pitch: lerpAngle(camA.orientation.pitch, camB.orientation.pitch, easedT),
        roll: lerpAngle(camA.orientation.roll, camB.orientation.roll, easedT),
      },
    })
    this.requestRender()
  }

  private syncGlobalMarkers(markers: Content['globalMarkers']) {
    const source = markers ? JSON.stringify(markers) : null

    if (source === this.globalMarkersSource) return

    this.globalMarkerBillboards.forEach((item) =>
      this.billboardCollection?.remove(item.billboard),
    )
    this.globalMarkerBillboards = []
    this.globalMarkersSource = source

    if (markers?.length) {
      this.globalMarkerBillboards = this.addMarkers(markers, false) ?? []
    }
  }

  private syncResources(cards: Card[]) {
    if (!this.viewer) return

    this.syncVectors(cards)
    this.syncTiles(cards)
    this.syncMarkers(cards)

    reconcile({
      entries: entriesFor(cards, 'image'),
      activeIndex: this.activeIndex,
      loaded: this.imageLayers,
      add: (image) => this.addImage(image),
      remove: (layer) => this.viewer?.imageryLayers.remove(layer),
    })
  }

  // 標記逐顆差異化增刪（比照 syncTiles / syncVectors）：只顯示當前卡片的標記，
  // key 用 `${cardIndex}-${markerIndex}`，source 用單顆標記的 JSON。
  // 換卡時內容相同的標記透過 re-key 沿用既有 billboard，不重播淡入淡出；
  // 只有真正新增／移除的標記才播動畫。標記順序改變也不再誤判整包重建。
  private syncMarkers(cards: Card[]) {
    if (!this.viewer) return

    const desired = new Map<string, string>()
    cards.forEach((card, cardIndex) => {
      if (cardIndex !== this.activeIndex || !card.markers) return
      card.markers.forEach((marker, markerIndex) => {
        desired.set(`${cardIndex}-${markerIndex}`, JSON.stringify(marker))
      })
    })

    // Re-key：既載入標記的來源若對應到不同 key 的需求，直接沿用（不重播動畫）
    const rekey: [string, string][] = []
    desired.forEach((source, desiredKey) => {
      if (this.markerBillboards.has(desiredKey)) return
      for (const [loadedKey, resource] of this.markerBillboards) {
        if (resource.source === source && !desired.has(loadedKey)) {
          rekey.push([loadedKey, desiredKey])
          break
        }
      }
    })
    for (const [from, to] of rekey) {
      const resource = this.markerBillboards.get(from)!
      this.markerBillboards.delete(from)
      this.markerBillboards.set(to, resource)
    }

    // 移除不再需要的標記（依 animateOut 決定是否播淡出後再移除）
    this.markerBillboards.forEach((resource, key) => {
      if (desired.get(key) === resource.source) return
      const item = resource.value
      if (item.animateOut) {
        const anim: MarkerAnimation = { cancelled: false }
        this.activeAnimations.add(anim)
        animateMarker(item.billboard, 'out', 1 / DPR, anim, () => this.requestRender(), () => {
          this.activeAnimations.delete(anim)
          this.billboardCollection?.remove(item.billboard)
        })
      } else {
        this.billboardCollection?.remove(item.billboard)
      }
      this.markerBillboards.delete(key)
    })

    // 新增缺少的標記（座標無效時 addMarkers 會回空陣列，略過不存）
    desired.forEach((source, key) => {
      if (this.markerBillboards.has(key)) return
      const value = this.addMarkers([JSON.parse(source)], true)?.[0]
      if (value) this.markerBillboards.set(key, { source, value })
    })
  }

  // 卡片圖磚差異化增刪（比照 syncVectors）：只顯示當前卡片的圖磚清單，
  // key 用 `${cardIndex}-${tileIndex}`，讓一張卡放得下多張且各自為獨立圖層。
  // 換卡時若相同來源仍在需求中，透過 re-key 沿用既有圖層，避免重載與閃爍。
  private syncTiles(cards: Card[]) {
    if (!this.viewer) return

    const desired = new Map<string, string>()
    cards.forEach((card, cardIndex) => {
      if (cardIndex !== this.activeIndex) return
      cardTiles(card).forEach((tile, tileIndex) => {
        if (tile && tile !== 'none') desired.set(`${cardIndex}-${tileIndex}`, tile)
      })
      // 水位滑桿／折線圖卡片：把目前檔位的水面圖磚疊在卡片圖磚之上。
      // 換檔時 key 不變、來源改變 → 走既有的移除/新增（含淡入淡出）。
      // （waterSurface=yes 時水面改由 3D 實體呈現，不載圖磚）
      if (
        (card.waterSlider === 'yes' || card.waterChart === 'yes') &&
        card.waterSurface !== 'yes'
      ) {
        const waterTile = cardWaterTile(card, this.waterLevelIndex)
        if (waterTile) desired.set(`${cardIndex}-water`, waterTile)
      }
    })

    // Re-key：既載入圖層的來源若對應到不同 key 的需求，直接沿用
    const rekey: [string, string][] = []
    desired.forEach((source, desiredKey) => {
      if (this.tileLayers.has(desiredKey)) return
      for (const [loadedKey, resource] of this.tileLayers) {
        if (resource.source === source && !desired.has(loadedKey)) {
          rekey.push([loadedKey, desiredKey])
          break
        }
      }
    })
    for (const [from, to] of rekey) {
      const resource = this.tileLayers.get(from)!
      this.tileLayers.delete(from)
      this.tileLayers.set(to, resource)
    }

    // 移除不再需要的圖層
    this.tileLayers.forEach((resource, key) => {
      if (desired.get(key) === resource.source) return
      if (this.viewer) {
        fadeOut(resource.value, this.viewer.imageryLayers, () => this.requestRender())
      }
      this.tileLayers.delete(key)
    })

    // 新增缺少的圖層
    desired.forEach((source, key) => {
      if (this.tileLayers.has(key)) return
      const value = this.addTile(source)
      if (value) this.tileLayers.set(key, { source, value })
    })
  }

  private addTile(tile: string) {
    if (!this.viewer) return

    const provider = createTileProvider(tile)
    if (!provider) return

    const layer = this.viewer.imageryLayers.addImageryProvider(provider)
    fadeIn(layer, this.viewer.imageryLayers, () => this.requestRender())
    return layer
  }

  // ---- 3D 水面 ----

  private syncWaterSurface(cards: Card[], visible: boolean) {
    if (!this.viewer) return
    const card = cards[this.activeIndex]
    const wants =
      !!card &&
      card.waterSurface === 'yes' &&
      !!card.waterPolygon &&
      !!card.waterLevels?.length
    if (!wants) {
      this.teardownWaterSurface()
      return
    }
    const target = cardWaterHeight(card, this.waterLevelIndex)
    if (target === null) return
    if (this.waterPolygonSource !== card.waterPolygon) {
      this.teardownWaterSurface()
      this.waterPolygonSource = card.waterPolygon!
      void this.loadWaterSurface(card, target)
      return
    }
    if (this.waterEntity) this.tweenWaterTo(target)
    this.updateWaves(card, visible)
  }

  private async loadWaterSurface(card: Card, initialHeight: number) {
    const seq = ++this.waterLoadSeq
    try {
      const res = await fetch(card.waterPolygon!)
      const gj = await res.json()
      let ring = gj.features?.[0]?.geometry?.coordinates?.[0]
      if (Array.isArray(ring?.[0]?.[0])) ring = ring[0] // MultiPolygon 取第一環
      if (!ring?.length || seq !== this.waterLoadSeq || !this.viewer) return
      const lonLat = ring as [number, number][]
      this.waterPositions = Cesium.Cartesian3.fromDegreesArray(
        lonLat.flatMap(([lon, lat]) => [lon, lat]),
      )
      // 多邊形中心的地表法線：水波 primitive 幾何固定在海拔 0，
      // 靠 modelMatrix 沿法線平移到水位，補間時不需重建幾何。
      let cx = 0
      let cy = 0
      lonLat.forEach(([lon, lat]) => {
        cx += lon
        cy += lat
      })
      this.waterUp = Cesium.Cartesian3.normalize(
        Cesium.Cartesian3.fromDegrees(cx / lonLat.length, cy / lonLat.length),
        new Cesium.Cartesian3(),
      )
      // waterAnimateIn=yes 時從最低檔位高度升起到目標高度
      const animateIn = card.waterAnimateIn === 'yes'
      const startHeight = animateIn
        ? (cardWaterHeight(card, 0) ?? initialHeight)
        : initialHeight
      this.waterHeight = startHeight
      // 地形要能遮住高於水位的水面（billboard 已設 disableDepthTestDistance，不受影響）
      if (this.savedDepthTest === null) {
        this.savedDepthTest = this.viewer.scene.globe.depthTestAgainstTerrain
        this.viewer.scene.globe.depthTestAgainstTerrain = true
      }
      this.waterEntity = this.viewer.entities.add({
        polygon: {
          hierarchy: new Cesium.PolygonHierarchy(this.waterPositions),
          height: new Cesium.CallbackProperty(() => this.waterHeight, false),
          material: Cesium.Color.fromCssColorString('#3d6f8e').withAlpha(0.82),
        },
      })
      if (animateIn && startHeight !== initialHeight) {
        const duration = card.waterAnimateInDuration
          ? Number(card.waterAnimateInDuration)
          : 1200
        this.tweenWaterTo(initialHeight, duration)
      }
      const card2 = this.options.getContent()?.cards[this.activeIndex]
      if (card2) {
        this.updateWaves(
          card2,
          this.options.getVisible ? this.options.getVisible() : true,
        )
      }
      this.requestRender()
    } catch (e) {
      console.error('Failed to load water polygon:', card.waterPolygon, e)
    }
  }

  // 水位補間：換檔時水面連續升降、淹沒線沿地形爬升
  private tweenWaterTo(target: number, duration = 800) {
    if (Math.abs(target - this.waterHeight) < 0.01) return
    const seq = ++this.waterTweenSeq
    const from = this.waterHeight
    const t0 = performance.now()
    const frame = (now: number) => {
      if (seq !== this.waterTweenSeq || !this.waterEntity) return
      const t = Math.min((now - t0) / duration, 1)
      this.waterHeight = from + (target - from) * easeInOutCubic(t)
      this.syncWaveMatrix()
      this.requestRender()
      if (t < 1) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  private syncWaveMatrix() {
    if (this.wavePrimitive && this.waterUp) {
      this.wavePrimitive.modelMatrix = Cesium.Matrix4.fromTranslation(
        Cesium.Cartesian3.multiplyByScalar(
          this.waterUp,
          this.waterHeight,
          new Cesium.Cartesian3(),
        ),
      )
    }
  }

  // 水波開關生命週期：卡片 active＋地圖可見＋文件開關 三者成立才動畫；
  // 波紋是時間動畫，開啟期間停用 requestRenderMode（持續渲染），
  // 關閉即恢復省電模式。
  private updateWaves(card: Card, visible: boolean) {
    const viewer = this.viewer
    if (!viewer) return
    const want = visible && waterWavesEnabled(card) && !!this.waterPositions
    if (want && !this.wavePrimitive) {
      this.wavePrimitive = viewer.scene.primitives.add(
        new Cesium.Primitive({
          geometryInstances: new Cesium.GeometryInstance({
            geometry: new Cesium.PolygonGeometry({
              polygonHierarchy: new Cesium.PolygonHierarchy(this.waterPositions!),
              height: 0,
              vertexFormat: Cesium.EllipsoidSurfaceAppearance.VERTEX_FORMAT,
            }),
          }),
          appearance: new Cesium.EllipsoidSurfaceAppearance({
            material: Cesium.Material.fromType('Water', {
              baseWaterColor: new Cesium.Color(0.24, 0.435, 0.557, 0.85),
              normalMap: Cesium.buildModuleUrl('Assets/Textures/waterNormals.jpg'),
              frequency: 2000.0,
              animationSpeed: 0.02,
              amplitude: 4.0,
            }),
          }),
        }),
      ) as Cesium.Primitive
      this.syncWaveMatrix()
    }
    const on = want && !!this.wavePrimitive
    if (this.wavePrimitive) this.wavePrimitive.show = on
    if (this.waterEntity) this.waterEntity.show = !on
    if (on && this.savedRequestRenderMode === null) {
      this.savedRequestRenderMode = viewer.scene.requestRenderMode
      viewer.scene.requestRenderMode = false
    } else if (!on && this.savedRequestRenderMode !== null) {
      viewer.scene.requestRenderMode = this.savedRequestRenderMode
      this.savedRequestRenderMode = null
      this.requestRender()
    }
  }

  private teardownWaterSurface() {
    this.waterTweenSeq++
    this.waterLoadSeq++
    const viewer = this.viewer
    if (viewer && !viewer.isDestroyed()) {
      if (this.waterEntity) viewer.entities.remove(this.waterEntity)
      if (this.wavePrimitive) viewer.scene.primitives.remove(this.wavePrimitive)
      if (this.savedDepthTest !== null) {
        viewer.scene.globe.depthTestAgainstTerrain = this.savedDepthTest
      }
      if (this.savedRequestRenderMode !== null) {
        viewer.scene.requestRenderMode = this.savedRequestRenderMode
      }
      this.requestRender()
    }
    this.waterEntity = undefined
    this.wavePrimitive = undefined
    this.waterPositions = null
    this.waterUp = null
    this.waterPolygonSource = null
    this.savedDepthTest = null
    this.savedRequestRenderMode = null
  }

  private addImage(image: string) {
    if (!this.viewer) return

    const layer = Cesium.ImageryLayer.fromProviderAsync(
      Cesium.SingleTileImageryProvider.fromUrl(image, {
        /** TODO: change to dynamic size and location */
        rectangle: imageRectangle,
      }),
    )
    this.viewer.imageryLayers.add(layer)
    fadeIn(layer, this.viewer.imageryLayers, () => this.requestRender())
    return layer
  }

  private addMarkers(markers: NonNullable<Card['markers']>, allowAnimation = true): MarkerBillboard[] | undefined {
    if (!this.viewer) return

    const bbCol =
      this.billboardCollection ??
      (this.billboardCollection = this.viewer.scene.primitives.add(
        new Cesium.BillboardCollection({ scene: this.viewer.scene }),
      ))

    const baseScale = 1 / DPR

    return markers.flatMap(
      ({ x, y, label, color, bgColor, size, offsetY, markerStyle, lineHeight, dotRadius, animate, lineSpacing, shadow, shadowBlur, shadowOffsetX, shadowOffsetY, shadowColor }) => {
        const longitude = Number(x)
        const latitude = Number(y)
        if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) {
          console.warn(`Invalid marker coordinates: ${x}, ${y}`)
          return []
        }

        const fontSize = Number((size ?? '16px').replace('px', ''))
        const spacing = lineSpacing ? Number(lineSpacing) : 1.4

        const parsedLabel = parseLabel(label)

        const sourceCanvas =
          markerStyle === 'pin'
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

        const animMode = animate ?? 'both'
        const animateIn = allowAnimation && (animMode === 'both' || animMode === 'in')
        const animateOut = allowAnimation && (animMode === 'both' || animMode === 'out')

        const billboard = bbCol.add({
          position: Cesium.Cartesian3.fromDegrees(longitude, latitude),
          image: sourceCanvas as any,
          verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
          horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
          pixelOffset: new Cesium.Cartesian2(0, offsetY ? Number(offsetY) : 0),
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          scale: animateIn ? baseScale * 0.3 : baseScale,
          ...(animateIn
            ? { color: new Cesium.Color(1, 1, 1, 0) }
            : {}),
        })

        if (animateIn) {
          const anim: MarkerAnimation = { cancelled: false }
          this.activeAnimations.add(anim)
          animateMarker(billboard, 'in', baseScale, anim, () => this.requestRender(), () => {
            this.activeAnimations.delete(anim)
          })
        }

        return [{ billboard, sourceCanvas, animateIn, animateOut }]
      },
    )
  }

  private syncVectors(cards: Card[]) {
    if (!this.viewer) return

    const desired = new Map<string, VectorEntry>()
    cards.forEach((card, cardIndex) => {
      if (cardIndex !== this.activeIndex || !card.vectors?.length) return
      card.vectors.forEach((entry, vecIndex) => {
        if (!entry.url) return
        desired.set(`${cardIndex}-${vecIndex}`, entry)
      })
    })

    const desiredUrls = new Set<string>()
    desired.forEach((entry) => desiredUrls.add(entry.url.trim()))

    // Re-key: if a loaded vector's url matches a desired entry at a different key, adopt it
    const rekey: [string, string][] = []
    desired.forEach((entry, desiredKey) => {
      if (this.vectors.has(desiredKey)) return
      for (const [loadedKey, resource] of this.vectors) {
        if (resource.source === entry.url.trim() && !desired.has(loadedKey)) {
          rekey.push([loadedKey, desiredKey])
          break
        }
      }
    })
    for (const [from, to] of rekey) {
      const resource = this.vectors.get(from)!
      this.vectors.delete(from)
      this.vectors.set(to, resource)
    }

    this.vectors.forEach((resource, key) => {
      const entry = desired.get(key)
      if (entry && entry.url.trim() === resource.source) return

      if (resource.dataSource) {
        this.viewer?.dataSources.remove(resource.dataSource)
      }
      this.vectors.delete(key)
    })

    desired.forEach((entry, key) => {
      if (this.vectors.has(key)) return

      const pending: PendingVector = { source: entry.url.trim() }
      this.vectors.set(key, pending)

      const vectorOpts = vectorEntryToOptions(entry)

      // clampToGround: true → 高精度逐點貼地（耗記憶體，適合局部小圖層，如洪水範圍/水體）。
      // clampToGround: false → 輕量路徑：改用 Cesium 內建 GPU 貼地，不做逐點取樣，
      //   記憶體大幅降低，適合大範圍圖層（如洲級國界）。兩者都會貼合地形、都可見。
      if (vectorOpts.clampToGround) {
        this.loadVectorWithTerrainHeight(vectorOpts, key, pending)
      } else {
        this.loadVectorSimple(vectorOpts, key, pending)
      }
    })
  }

  // 輕量向量載入（clampToGround: false 走這條）：用「一般 polyline + depthFailMaterial」
  // 取代 Cesium 的 GPU 貼地線體（GroundPolylinePrimitive）。洲級長線做 GPU 貼地會產生
  // 大量線體幾何、在 iOS 有限的顯示記憶體上容易撐爆分頁；改一般測地線 polyline 幾何很輕，
  // 再用 depthFailMaterial 讓被地形遮住的部分也可見（不會沉入地形被擋），從空景/俯視看
  // 等同貼在地圖上的參考線。適合大範圍不需精準貼地形的圖層（如國界）。
  private async loadVectorSimple(
    opts: VectorOptions,
    key: string,
    pending: PendingVector,
  ) {
    try {
      const dataSource = await Cesium.GeoJsonDataSource.load(opts.url, {
        stroke: Cesium.Color.fromCssColorString(opts.stroke),
        strokeWidth: opts.strokeWidth,
        fill: Cesium.Color.fromCssColorString(opts.fill),
        clampToGround: false,
      })
      if (this.vectors.get(key) !== pending || !this.viewer) return

      const color = Cesium.Color.fromCssColorString(opts.stroke)
      const makeMaterial = () =>
        opts.dash > 0
          ? new Cesium.PolylineDashMaterialProperty({
              color,
              dashLength: opts.dash,
              dashPattern: opts.dashPattern,
            })
          : new Cesium.ColorMaterialProperty(color)

      dataSource.entities.values.slice().forEach((entity) => {
        if (entity.polyline) {
          entity.polyline.clampToGround = new Cesium.ConstantProperty(false)
          entity.polyline.arcType = new Cesium.ConstantProperty(
            Cesium.ArcType.GEODESIC,
          )
          entity.polyline.width = new Cesium.ConstantProperty(opts.strokeWidth)
          entity.polyline.material = makeMaterial()
          entity.polyline.depthFailMaterial = makeMaterial()
        }
        if (entity.polygon) {
          // 面：關掉填色與內建外框，沿邊界另畫一條同樣輕量、可透視的 polyline。
          entity.polygon.outline = new Cesium.ConstantProperty(false)
          entity.polygon.material = new Cesium.ColorMaterialProperty(
            Cesium.Color.TRANSPARENT,
          )
          if (opts.strokeWidth <= 0) return
          const hierarchy = entity.polygon.hierarchy?.getValue(
            Cesium.JulianDate.now(),
          )
          if (!hierarchy?.positions?.length) return
          dataSource.entities.add({
            polyline: {
              positions: new Cesium.ConstantProperty([
                ...hierarchy.positions,
                hierarchy.positions[0],
              ]),
              width: new Cesium.ConstantProperty(opts.strokeWidth),
              material: makeMaterial(),
              depthFailMaterial: makeMaterial(),
              arcType: new Cesium.ConstantProperty(Cesium.ArcType.GEODESIC),
              clampToGround: new Cesium.ConstantProperty(false),
            },
          })
        }
      })

      pending.dataSource = dataSource
      this.viewer.dataSources.add(dataSource)
      this.requestRender()
    } catch (e) {
      console.error(`Failed to load vector: ${opts.url}`, e)
    }
  }

  private async loadVectorWithTerrainHeight(
    opts: VectorOptions,
    key: string,
    pending: PendingVector,
  ) {
    const { url, stroke, strokeWidth, fill, pointSize, pointColor, pointShape, pointIcon, pointOutlineColor, pointOutlineWidth } = opts

    try {
      const dataSource = await Cesium.GeoJsonDataSource.load(url, {
        stroke: Cesium.Color.fromCssColorString(stroke),
        strokeWidth,
        fill: Cesium.Color.fromCssColorString(fill),
        clampToGround: false,
      })

      if (this.vectors.get(key) !== pending || !this.viewer) return

      const terrainProvider = this.viewer.terrainProvider
      const entities = dataSource.entities.values

      const allCartographics: Cesium.Cartographic[] = []
      type PositionRef = {
        entity: Cesium.Entity
        type: 'polygon' | 'polyline' | 'point'
        startIndex: number
        count: number
      }
      const refs: PositionRef[] = []

      // 大範圍向量（如洲級國界，單一線段可長達數百公里）若逐 10m 細分，會產生
      // 天文數量的點：既會讓 `push(...bigArray)` 爆呼叫堆疊（Maximum call stack
      // size exceeded），也會讓 sampleTerrainMostDetailed 記憶體暴衝。以下三個
      // 上限保護：細分間距、每段細分數上限、以及全體取樣點數上限（超過後僅保留
      // 原始頂點、不再細分）。局部小型向量（洪水範圍、水體）邊長短，通常碰不到上限。
      // 手機記憶體有限（iOS Safari 分頁超標會被強制重載），故手機用更嚴格的上限：
      // 放寬細分間距（40m）、砍半總點數（30000），大幅降低記憶體尖峰。
      const mobile = isMobile()
      const MAX_EDGE_METERS = mobile ? 40 : 10
      const MAX_SEG_PER_EDGE = 32
      const MAX_TOTAL_POINTS = mobile ? 30000 : 120000

      for (const entity of entities) {
        if (entity.billboard || entity.point) {
          const pos = entity.position?.getValue(Cesium.JulianDate.now())
          if (!pos) continue

          const startIndex = allCartographics.length
          allCartographics.push(Cesium.Cartographic.fromCartesian(pos))
          refs.push({ entity, type: 'point', startIndex, count: 1 })
          continue
        }

        let positions: Cesium.Cartesian3[] | undefined
        const isPolygon = !!entity.polygon

        if (entity.polygon) {
          const hierarchy = entity.polygon.hierarchy?.getValue(
            Cesium.JulianDate.now(),
          )
          if (hierarchy) positions = hierarchy.positions
        } else if (entity.polyline) {
          positions = entity.polyline.positions?.getValue(
            Cesium.JulianDate.now(),
          )
        }

        if (!positions?.length) continue

        const cartos = positions.map(p => Cesium.Cartographic.fromCartesian(p))

        // 直接推入 allCartographics（不先建暫存陣列再 spread），避免 push(...bigArray)
        // 在大型幾何上爆呼叫堆疊。
        const startIndex = allCartographics.length
        for (let i = 0; i < cartos.length; i++) {
          allCartographics.push(cartos[i])
          const nextIdx = (i + 1) % cartos.length
          if (!isPolygon && i === cartos.length - 1) break
          // 超過總點數上限就不再細分（原始頂點仍會保留，只是不加密），避免暴衝。
          if (allCartographics.length >= MAX_TOTAL_POINTS) continue
          const dist = Cesium.Cartesian3.distance(positions[i], positions[nextIdx])
          const segments = Math.min(
            Math.ceil(dist / MAX_EDGE_METERS),
            MAX_SEG_PER_EDGE,
          )
          for (let s = 1; s < segments; s++) {
            const t = s / segments
            allCartographics.push(new Cesium.Cartographic(
              cartos[i].longitude + (cartos[nextIdx].longitude - cartos[i].longitude) * t,
              cartos[i].latitude + (cartos[nextIdx].latitude - cartos[i].latitude) * t,
            ))
          }
        }

        refs.push({ entity, type: isPolygon ? 'polygon' : 'polyline', startIndex, count: allCartographics.length - startIndex })
      }

      if (allCartographics.length === 0) {
        pending.dataSource = dataSource
        this.viewer.dataSources.add(dataSource)
        this.requestRender()
        return
      }

      const sampled = await Cesium.sampleTerrainMostDetailed(
        terrainProvider,
        allCartographics,
      )

      if (this.vectors.get(key) !== pending || !this.viewer) return

      const HEIGHT_OFFSET = 15

      const pointImage: HTMLCanvasElement | string | undefined = pointIcon
        ? pointIcon
        : createShapeCanvas(pointShape, pointSize, pointColor, pointOutlineColor, pointOutlineWidth)

      for (const ref of refs) {
        if (ref.type === 'point') {
          const carto = sampled[ref.startIndex]
          const newPos = Cesium.Cartesian3.fromRadians(
            carto.longitude,
            carto.latitude,
            (carto.height ?? 0) + HEIGHT_OFFSET,
          )

          ref.entity.position = new Cesium.ConstantPositionProperty(newPos)
          ref.entity.point = undefined as any
          ref.entity.billboard = new Cesium.BillboardGraphics({
            image: pointImage as any,
            heightReference: Cesium.HeightReference.NONE,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          })
          continue
        }

        const newPositions: Cesium.Cartesian3[] = []
        for (let i = 0; i < ref.count; i++) {
          const carto = sampled[ref.startIndex + i]
          newPositions.push(
            Cesium.Cartesian3.fromRadians(
              carto.longitude,
              carto.latitude,
              (carto.height ?? 0) + HEIGHT_OFFSET,
            ),
          )
        }

        if (ref.entity.polygon) {
          ref.entity.polygon.hierarchy = new Cesium.ConstantProperty(
            new Cesium.PolygonHierarchy(newPositions),
          )
          ref.entity.polygon.heightReference = new Cesium.ConstantProperty(
            Cesium.HeightReference.NONE,
          )
          ref.entity.polygon.perPositionHeight = new Cesium.ConstantProperty(true)
          ref.entity.polygon.outline = new Cesium.ConstantProperty(false)

          if (strokeWidth > 0) {
            const outlinePositions = [...newPositions, newPositions[0]]
            dataSource.entities.add({
              polyline: {
                positions: new Cesium.ConstantProperty(outlinePositions),
                width: new Cesium.ConstantProperty(strokeWidth),
                material: new Cesium.ColorMaterialProperty(
                  Cesium.Color.fromCssColorString(stroke),
                ),
                clampToGround: new Cesium.ConstantProperty(false),
              },
            })
          }
        } else if (ref.entity.polyline) {
          ref.entity.polyline.positions = new Cesium.ConstantProperty(newPositions)
          ref.entity.polyline.clampToGround = new Cesium.ConstantProperty(false)
        }
      }

      pending.dataSource = dataSource
      this.viewer.dataSources.add(dataSource)
      this.requestRender()
    } catch (error) {
      if (this.vectors.get(key) === pending) this.vectors.delete(key)
      console.error(`Failed to load vector with terrain height: ${url}`, error)
    }
  }

  private destroyResources() {
    this.activeAnimations.forEach((anim) => (anim.cancelled = true))
    this.activeAnimations.clear()
    this.teardownWaterSurface()

    if (this.viewer && !this.viewer.isDestroyed()) {
      this.tileLayers.forEach(({ value }) =>
        this.viewer?.imageryLayers.remove(value),
      )
      this.imageLayers.forEach(({ value }) =>
        this.viewer?.imageryLayers.remove(value),
      )
      this.vectors.forEach(({ dataSource }) => {
        if (dataSource) this.viewer?.dataSources.remove(dataSource)
      })
      if (this.billboardCollection) {
        this.viewer.scene.primitives.remove(this.billboardCollection)
      }
    }

    this.tileLayers.clear()
    this.imageLayers.clear()
    this.markerBillboards.clear()
    this.globalMarkerBillboards = []
    this.globalMarkersSource = null
    this.vectors.clear()
    this.billboardCollection = undefined
    this.viewer = undefined
  }
}
