import * as Cesium from 'cesium'
import { onDestroy } from 'svelte'
import type { Card, Content, Option } from './content'

// 洪流流動視覺化引擎。與 CardState 並列，讀取同一個 viewer 與捲動狀態
//（activeIndex / scrollOffset），把「洪流前緣」沿 flood_flow.json 的河道推進：
//  ① 地圖上一條會生長的箭頭線（前緣＝箭頭）＋發光前緣點；
//  ② 由 waypoints 內插出的時間／時速／海拔（供浮標 UI）；
//  ⑤ 海拔剖面（waypoints 的 frac/elev）＋前緣位置（供剖面進度條 UI）。
// 皆由 Doc 欄位控制：floodFlow=資料網址即啟用；floodArrow/floodReadout/floodProfile 開關。

export type FloodWaypoint = {
  name: string
  frac: number
  time?: string
  speed?: number | null
  elev?: number | null
  lon?: number
  lat?: number
}
export type FloodData = {
  line: [number, number][]
  cumFrac: number[]
  waypoints: FloodWaypoint[]
}
export type FrontInfo = {
  time: string
  speed: number | null
  elev: number | null
  name: string
}

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}
function on(v: Option | undefined): boolean {
  return v !== 'no'
}
function hhmmToMin(s?: string): number | null {
  if (!s) return null
  const m = s.match(/^(\d{1,2}):(\d{2})/)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}
function minToHHMM(m: number): string {
  const h = Math.floor(m / 60)
  const mm = Math.round(m % 60)
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

const HEIGHT_OFFSET = 20
const MAX_LINE_POINTS = 420

export class FloodFlow {
  frontFrac = $state(0)
  data = $state<FloodData | null>(null)
  // 是否已到達「開始顯示洪流」的卡片（第一張設定 floodFront 的卡片）。
  // 在此之前地圖前緣線與時間浮標都不顯示。
  visible = $state(false)
  // 前緣點在畫面上的像素座標（供 HTML 圓點＋時間跟著跑）；不可見／投影失敗時為 null。
  tip = $state<{ x: number; y: number } | null>(null)

  private viewer?: Cesium.Viewer
  private worldPos: Cesium.Cartesian3[] = []
  private fracArr: number[] = []
  private lineEntity?: Cesium.Entity
  private removeTipListener?: () => void
  private loadSeq = 0
  private lastUrl: string | null = null
  private rafId = 0
  private filledFronts: number[] = []
  private filledSig = ''
  private firstFloodIndex = Number.POSITIVE_INFINITY

  constructor(
    private readonly options: {
      getViewer: () => Cesium.Viewer | undefined
      getContent: () => Content | undefined
      getActiveIndex: () => number
      getScrollOffset: () => number
    },
  ) {
    // 載入 / 重建洪流資料與地圖前緣實體
    $effect(() => {
      const viewer = this.options.getViewer()
      const content = this.options.getContent()
      if (!viewer) return
      const url = content?.floodFlow?.trim()
      if (this.viewer && this.viewer !== viewer) {
        this.teardown()
        this.lastUrl = null
      }
      this.viewer = viewer
      if (!url) {
        this.teardown()
        this.lastUrl = null
        return
      }
      if (url === this.lastUrl) return
      this.lastUrl = url
      const color = content?.floodColor ?? '#c40d23'
      const width = content?.floodWidth ? Number(content.floodWidth) : 10
      const showArrow = on(content?.floodArrow)
      void this.load(url, color, width, showArrow)
    })

    // 依捲動更新前緣位置（rAF 節流，比照 CardState 相機內插）
    $effect(() => {
      const content = this.options.getContent()
      const index = this.options.getActiveIndex()
      const offset = this.options.getScrollOffset()
      if (!content?.cards?.length || !content.floodFlow) return
      if (this.rafId) cancelAnimationFrame(this.rafId)
      this.rafId = requestAnimationFrame(() => {
        this.rafId = 0
        this.frontFrac = this.computeFront(content.cards, index, offset)
        this.visible = index >= this.firstFloodIndex
        this.requestRender()
      })
    })

    onDestroy(() => {
      if (this.rafId) cancelAnimationFrame(this.rafId)
      this.teardown()
    })
  }

  get enabled(): boolean {
    return !!this.options.getContent()?.floodFlow && !!this.data
  }

  // 由各卡片的 floodFront（稀疏，未填沿用前值）＋捲動位移內插出前緣 frac
  private computeFront(cards: Card[], index: number, offset: number): number {
    const sig = cards.map((c) => c.floodFront ?? '').join('|')
    if (sig !== this.filledSig) {
      this.filledSig = sig
      let prev = 0
      this.filledFronts = cards.map((c) => {
        const v = c.floodFront !== undefined ? Number(c.floodFront) : NaN
        if (Number.isFinite(v)) prev = Math.max(0, Math.min(1, v))
        return prev
      })
      // 第一張設定 floodFront 的卡片＝洪流動畫開始顯示的位置
      const fi = cards.findIndex((c) => c.floodFront !== undefined)
      this.firstFloodIndex = fi < 0 ? Number.POSITIVE_INFINITY : fi
    }
    const a = this.filledFronts[index] ?? 0
    const b = this.filledFronts[Math.min(index + 1, this.filledFronts.length - 1)] ?? a
    return a + (b - a) * ease(Math.max(0, Math.min(1, offset)))
  }

  private async load(url: string, color: string, width: number, showArrow: boolean) {
    const seq = ++this.loadSeq
    try {
      const res = await fetch(url)
      const data = (await res.json()) as FloodData
      if (seq !== this.loadSeq || !this.viewer) return
      // 抽稀線段（原始 ~數千點），加密度上限以省 terrain 取樣
      const line = data.line
      const step = Math.max(1, Math.ceil(line.length / MAX_LINE_POINTS))
      const idx: number[] = []
      for (let i = 0; i < line.length; i += step) idx.push(i)
      if (idx[idx.length - 1] !== line.length - 1) idx.push(line.length - 1)
      const cartos = idx.map((i) =>
        Cesium.Cartographic.fromDegrees(line[i][0], line[i][1]),
      )
      const sampled = await Cesium.sampleTerrainMostDetailed(
        this.viewer.terrainProvider,
        cartos,
      )
      if (seq !== this.loadSeq || !this.viewer) return
      this.worldPos = sampled.map((c) =>
        Cesium.Cartesian3.fromRadians(
          c.longitude,
          c.latitude,
          (c.height ?? 0) + HEIGHT_OFFSET,
        ),
      )
      this.fracArr = idx.map((i) => data.cumFrac[i] ?? 0)
      this.data = data

      this.teardownEntities()
      const cesColor = Cesium.Color.fromCssColorString(color)
      if (showArrow) {
        this.lineEntity = this.viewer.entities.add({
          polyline: {
            show: new Cesium.CallbackProperty(() => this.visible, false),
            positions: new Cesium.CallbackProperty(
              () => this.frontPositions(),
              false,
            ),
            width,
            material: new Cesium.PolylineArrowMaterialProperty(cesColor),
            clampToGround: false,
          },
        })
      }
      // 前緣點的螢幕座標：每幀（postRender）把前緣世界座標投影到視窗像素，
      // 供 HTML 圓點＋時間跟著跑。不可見時清為 null（圓點與時間一併隱藏）。
      const scene = this.viewer.scene
      this.removeTipListener = scene.postRender.addEventListener(() => {
        if (!this.visible || this.worldPos.length < 1) {
          if (this.tip !== null) this.tip = null
          return
        }
        const win = Cesium.SceneTransforms.worldToWindowCoordinates(
          scene,
          this.frontTip(),
        )
        const next = win ? { x: win.x, y: win.y } : null
        const changed =
          (this.tip === null) !== (next === null) ||
          (this.tip !== null &&
            next !== null &&
            (Math.abs(this.tip.x - next.x) > 0.5 ||
              Math.abs(this.tip.y - next.y) > 0.5))
        if (changed) this.tip = next
      })
      this.requestRender()
    } catch (e) {
      console.error('Failed to load flood_flow:', url, e)
    }
  }

  private frontPositions(): Cesium.Cartesian3[] {
    const p = this.worldPos
    if (p.length < 2) return p.length ? [p[0], p[0]] : []
    const frac = Math.max(0, Math.min(1, this.frontFrac))
    let k = 0
    while (k < this.fracArr.length - 1 && this.fracArr[k + 1] <= frac) k++
    const out = p.slice(0, k + 1)
    if (k < p.length - 1) {
      const f0 = this.fracArr[k]
      const f1 = this.fracArr[k + 1]
      const t = f1 > f0 ? (frac - f0) / (f1 - f0) : 0
      out.push(
        Cesium.Cartesian3.lerp(
          p[k],
          p[k + 1],
          Math.max(0, Math.min(1, t)),
          new Cesium.Cartesian3(),
        ),
      )
    }
    return out.length >= 2 ? out : [p[0], p[0]]
  }

  private frontTip(): Cesium.Cartesian3 {
    const out = this.frontPositions()
    return out[out.length - 1] ?? this.worldPos[0] ?? Cesium.Cartesian3.ZERO
  }

  // 供 UI：由前緣 frac 內插目前時間／時速／海拔／站名
  frontInfo(): FrontInfo | null {
    const wps = this.data?.waypoints
    if (!wps?.length) return null
    const frac = Math.max(0, Math.min(1, this.frontFrac))
    let i = 0
    while (i < wps.length - 1 && wps[i + 1].frac <= frac) i++
    const cur = wps[i]
    const next = wps[Math.min(i + 1, wps.length - 1)]
    const span = next.frac - cur.frac
    const t = span > 1e-9 ? Math.max(0, Math.min(1, (frac - cur.frac) / span)) : 0
    // 時間內插
    const tA = hhmmToMin(cur.time)
    const tB = hhmmToMin(next.time)
    const time =
      tA !== null && tB !== null ? minToHHMM(tA + (tB - tA) * t) : cur.time ?? ''
    // 海拔內插
    let elev: number | null = null
    if (cur.elev != null && next.elev != null)
      elev = Math.round(cur.elev + (next.elev - cur.elev) * t)
    else elev = cur.elev ?? next.elev ?? null
    // 時速：沿用目前站已知值
    let speed: number | null = cur.speed ?? null
    if (speed == null) {
      for (let j = i; j >= 0; j--)
        if (wps[j].speed != null) {
          speed = wps[j].speed!
          break
        }
    }
    // 站名取較近的一站（過半程即顯示下一站），與內插的時間/海拔一致
    const name = t < 0.5 ? cur.name : next.name
    return { time, speed, elev, name }
  }

  private requestRender() {
    if (this.viewer && !this.viewer.isDestroyed())
      this.viewer.scene.requestRender()
  }

  private teardownEntities() {
    this.removeTipListener?.()
    this.removeTipListener = undefined
    if (this.viewer && !this.viewer.isDestroyed()) {
      if (this.lineEntity) this.viewer.entities.remove(this.lineEntity)
    }
    this.lineEntity = undefined
    this.tip = null
  }

  private teardown() {
    this.loadSeq++
    this.teardownEntities()
    this.worldPos = []
    this.fracArr = []
    this.data = null
    this.requestRender()
  }
}
