import * as Cesium from 'cesium'
import { source } from '../constants/imagery'
import { parseParams, parseRectangle } from './tiles'

// 即時調色圖磚:前端讀取 terrain-RGB(Terrarium 編碼)高程磚,逐像素解碼海拔、
// 套用色帶,再乘上灰階陰影磚合成底圖。改色帶只需改設定字串,不必重烤圖磚。
//
// 設定格式(以 selfhostedBaseUrl 為根):
//   recolor:<目錄>;low=#ffffff;high=#e5ad7e;pivot=1700;span=330;contours=1;
//     interval=100;shade=news;minimumLevel=7;maximumLevel=14;
//     rectangle=120.60,23.09,121.79,24.38
// <目錄> 下需有 terrain-rgb/ 與陰影磚(預設 news/)兩套 {z}/{x}/{y}.png。
// low/high:低處與高處色;pivot:過渡起點海拔(m);span:過渡帶寬(m);
// contours=1 時以 interval(m)畫等高線。

interface RecolorOptions {
  terrainUrl: string
  shadeUrl: string
  low: [number, number, number]
  high: [number, number, number]
  pivot: number
  span: number
  contours: boolean
  interval: number
  rectangle: Cesium.Rectangle
  minimumLevel: number
  maximumLevel: number
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ]
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous' // 跨網域圖磚需 CORS 才能進 canvas 取像素
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  })
}

function emptyTile(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  return c
}

class RecolorImageryProvider {
  readonly tilingScheme = new Cesium.WebMercatorTilingScheme()
  readonly tileWidth = 256
  readonly tileHeight = 256
  readonly rectangle: Cesium.Rectangle
  readonly minimumLevel: number
  readonly maximumLevel: number
  readonly errorEvent = new Cesium.Event()
  readonly credit = undefined
  readonly tileDiscardPolicy = undefined
  readonly proxy = undefined
  readonly hasAlphaChannel = true
  private readonly opts: RecolorOptions

  constructor(opts: RecolorOptions) {
    this.opts = opts
    this.rectangle = opts.rectangle
    this.minimumLevel = opts.minimumLevel
    this.maximumLevel = opts.maximumLevel
  }

  getTileCredits(): undefined {
    return undefined
  }

  pickFeatures(): undefined {
    return undefined
  }

  requestImage(
    x: number,
    y: number,
    level: number,
  ): Promise<HTMLCanvasElement> {
    const o = this.opts
    const fill = (t: string) =>
      t
        .replace('{z}', String(level))
        .replace('{x}', String(x))
        .replace('{y}', String(y))
    return Promise.all([
      loadImage(fill(o.terrainUrl)),
      loadImage(fill(o.shadeUrl)).catch(() => null),
    ])
      .then(([terrainImg, shadeImg]) => {
        const canvas = emptyTile()
        const ctx = canvas.getContext('2d')
        if (!ctx) return canvas
        ctx.drawImage(terrainImg, 0, 0)
        const tile = ctx.getImageData(0, 0, 256, 256)
        let shade: Uint8ClampedArray | null = null
        if (shadeImg) {
          const c2 = emptyTile()
          const ctx2 = c2.getContext('2d')
          if (ctx2) {
            ctx2.drawImage(shadeImg, 0, 0)
            shade = ctx2.getImageData(0, 0, 256, 256).data
          }
        }
        const d = tile.data
        // 先解碼整張高程,等高線改用「高程帶跨越」偵測:相鄰像素的
        // floor(h/interval) 不同即畫線 → 實線、固定 1px,不因坡度斷裂
        const heights = new Float32Array(256 * 256)
        for (let p = 0, i = 0; p < heights.length; p++, i += 4) {
          heights[p] = d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768
        }
        for (let py = 0; py < 256; py++) {
          for (let px = 0; px < 256; px++) {
            const p = py * 256 + px
            const i = p * 4
            if (d[i + 3] === 0) continue // 海域/範圍外維持透明
            const h = heights[p]
            const t = Math.max(0, Math.min(1, (h - o.pivot) / o.span))
            let r = o.low[0] + (o.high[0] - o.low[0]) * t
            let g = o.low[1] + (o.high[1] - o.low[1]) * t
            let b = o.low[2] + (o.high[2] - o.low[2]) * t
            if (o.contours) {
              const band = Math.floor(h / o.interval)
              const right =
                px < 255 ? Math.floor(heights[p + 1] / o.interval) : band
              const down =
                py < 255 ? Math.floor(heights[p + 256] / o.interval) : band
              if (band !== right || band !== down) {
                r *= 0.25
                g *= 0.25
                b *= 0.25
              }
            }
            if (shade) {
              const f = 0.5 + 0.5 * Math.min(1, shade[i] / 252)
              r *= f
              g *= f
              b *= f
            }
            d[i] = r
            d[i + 1] = g
            d[i + 2] = b
          }
        }
        ctx.putImageData(tile, 0, 0)
        return canvas
      })
      .catch(() => emptyTile())
  }
}

export function createRecolorProvider(raw: string): Cesium.ImageryProvider {
  const [dir, ...rest] = raw.split(';')
  const p = parseParams(rest.join(';'))
  const base = `${source.selfhostedBaseUrl}/${dir.trim()}`
  const shade = p.shade ?? 'news'
  const provider = new RecolorImageryProvider({
    terrainUrl: `${base}/terrain-rgb/{z}/{x}/{y}.png`,
    shadeUrl: `${base}/${shade}/{z}/{x}/{y}.png`,
    low: hexToRgb(p.low ?? '#ffffff'),
    high: hexToRgb(p.high ?? '#e5ad7e'),
    pivot: p.pivot ? Number(p.pivot) : 1700,
    span: p.span ? Number(p.span) : 330,
    contours: p.contours === '1' || p.contours === 'true',
    interval: p.interval ? Number(p.interval) : 100,
    // ⚠️ 尼泊爾專案：recolor（等高著色）需另外自架 terrain-rgb + hillshade PNG 圖磚，
    // 目前 GCS 尚未產生；且 pivot/span 預設（1700/330）是為台灣山區調的，
    // 喜馬拉雅海拔 0–8850m，若要用請在 Doc 圖層參數指定較大的 pivot/span。
    rectangle:
      (p.rectangle ? parseRectangle(p.rectangle) : undefined) ??
      Cesium.Rectangle.fromDegrees(82.51, 25.45, 88.52, 29.74),
    minimumLevel: p.minimumLevel ? Number(p.minimumLevel) : 7,
    maximumLevel: p.maximumLevel ? Number(p.maximumLevel) : 14,
  })
  // 鴨子型別 provider:實作 ImageryProvider 介面所需成員,Cesium 1.104+ 可直接使用
  return provider as unknown as Cesium.ImageryProvider
}
