import { createQuery } from '@tanstack/svelte-query'
import archieml from 'archieml'
import { useSearchParam } from './runes/search-params.svelte'

// 尼泊爾山崩洪災報導
const defaultDocId = '1TZj3f4iCcVlNankBOdJO-f_fhi8wiSmXnmxqwrtqNYU'

export function resolveDocId(docId?: string) {
  const paramDoc = useSearchParam('doc')
  return docId || paramDoc || defaultDocId
}

export async function getDoc(docId?: string) {
  const docsId = resolveDocId(docId)

  const response = await fetch(
    `https://docs.google.com/document/d/${docsId}/export?format=txt`,
    { cache: 'no-store' },
  )

  if (!response.ok) {
    throw new Error('Failed to fetch doc')
  }

  const doc = await response.text()
  return doc
}

export type Marker = {
  x: string
  y: string
  label: string
  color?: string
  bgColor?: string
  size?: string
  offsetY?: string
  markerStyle?: 'default' | 'pin'
  lineHeight?: string
  dotRadius?: string
  animate?: 'both' | 'in' | 'out' | 'no'
  lineSpacing?: string
  shadow?: 'yes' | 'no'
  shadowBlur?: string
  shadowOffsetX?: string
  shadowOffsetY?: string
  shadowColor?: string
}

export type CardStyle = {
  bgColor?: string
  textColor?: string
  cardWidth?: string
  fontSize?: string
  lineHeight?: string
  titleSize?: string
}

export type VectorEntry = {
  url: string
  stroke?: string
  strokeWidth?: string
  fill?: string
  clampToGround?: string
  // 虛線：dash 為虛線段長（px），>0 才啟用虛線；dashPattern 為 16-bit 樣式
  //（255=標準虛線、預設；用小 dash + 較稀疏 pattern 可做點線）。線與面外框都適用。
  dash?: string
  dashPattern?: string
  pointSize?: string
  pointColor?: string
  pointShape?: string
  pointIcon?: string
  pointOutlineColor?: string
  pointOutlineWidth?: string
}

// 水位滑桿檔位（卡片內巢狀陣列 [.waterLevels]，以 date 為分項 key）。
// tile 僅圖磚模式需要；3D 水面模式（waterSurface=yes）只用 date/height。
export type WaterLevel = {
  date: string
  height: string
  tile?: string
}

// 水位圖表註解（卡片內巢狀陣列 [.waterNotes]，以 text 為分項 key）。
// 以「資料座標」定位：date 決定橫向、height 決定縱向位置；
// text 支援 \n 換行；align 為文字對齊（start/middle/end，預設 middle）。
export type WaterNote = {
  text: string
  date: string
  height: string
  align?: string
  color?: string
}

// 縱剖面資料（waterSection 網址指向的 JSON）。座標皆為公尺：
// x＝沿河谷距離、z＝海拔。surface＝現況地表線（湖床＋壩體表面）、
// preBed＝壩體下方的形成前河床（有值才畫壩體填色與虛線）、
// seep＝滲水點 [x, z, 標籤?]（標籤留空則只畫星號）。
export type WaterSectionData = {
  surface: [number, number][]
  preBed?: [number, number][]
  seep?: [number, number, string?][]
}

export type Card = {
  name: string
  title?: string
  camera: string
  cameraMobile?: string
  contents?: string
  style?: 'fullscreen' | 'right'
  video?: string
  // 影片播放方式：yes＝自動播放（靜音循環、不顯示控制介面）；
  // 未填或 no＝由讀者自行決定是否播放（預設）。
  videoAutoplay?: Option
  // 影片控制介面樣式（僅非自動播放時生效）：
  // 未填＝覆疊式（點影片播放/暫停、置中播放鍵、底部細進度條與靜音鈕，預設）；
  // native＝瀏覽器原生控制列。
  videoControlStyle?: 'native'
  audio?: string
  embed?: string
  // 卡片專屬圖磚。tile 為單張（向後相容舊文件）；tiles 可放多張，
  // 用卡片內巢狀陣列 [.tiles] 撰寫，陣列順序＝疊放順序（後者疊在上）。
  tile?: string
  tiles?: string[]
  vectors?: VectorEntry[]
  // 洪流前緣（floodFlow 功能）：此卡片時洪流前緣應到達的位置，0～1 沿 flood_flow.json
  // 的 line 前進。捲動時於前後卡片的 floodFront 間補間；未填的卡片沿用前一張的值
  //（前緣停住）。通常只在「洪水抵達某站」的卡片設定。
  floodFront?: string
  image?: string
  photo?: string
  // 媒體圖說與來源註記：顯示在 photo/video/audio/embed 下方、內文上方。
  // caption＝圖說（小字）；credit＝影像來源（更小字、右對齊），
  // 兩者都只在卡片有媒體時顯示，樣式與 contents 內文區隔。
  caption?: string
  credit?: string
  markers?: Marker[]
  bgColor?: string
  textColor?: string
  cardWidth?: string
  fontSize?: string
  lineHeight?: string
  titleSize?: string
  // 水位滑桿卡片：waterSlider=yes 時卡片內顯示滑桿，讀者拖動即切換
  // [.waterLevels] 檔位的水面圖磚（詳見 cardWaterTile / defaultWaterIndex）。
  waterSlider?: Option
  waterSliderDefault?: string
  waterSliderHint?: string
  waterTileParams?: string
  waterLevels?: WaterLevel[]
  // 水位折線圖卡片：waterChart=yes 時以互動折線圖取代滑桿
  // （點選/刮動圖表切換水位；資料同樣來自 [.waterLevels]）。
  waterChart?: Option
  // 溢流口海拔（公尺）：圖表頂部畫紅色虛線，並用於「距溢流口」計算。
  waterOverflowLevel?: string
  // 紅線標籤文字，預設「溢流口 {高度}m」。
  waterOverflowLabel?: string
  // 溢流模擬按鈕文字，預設「模擬溢流 {高度}m」。
  waterOverflowButtonLabel?: string
  // 溢流模擬圖磚名：有填才顯示「模擬溢流」按鈕。
  waterOverflowTile?: string
  // 播放按鈕文字：有填才顯示播放鍵。
  waterPlayLabel?: string
  // 播放速度（毫秒／檔位），預設 450。
  waterPlaySpeed?: string
  // 讀數的距離文案樣板，{gap} 會代入距溢流口的公尺數，
  // 預設「距溢流口 {gap} 公尺」。
  waterGapLabel?: string
  // 圖表註解（僅 waterChart 模式顯示），位置與文字全由文件控制。
  waterNotes?: WaterNote[]
  // 水位折線圖副標題（顯示在圖表區塊最上方，未填不顯示）。
  waterChartSubtitle?: string
  // 3D 水面模式：yes 時水面改用「多邊形實體 + 高度連續補間」呈現
  // （水位上漲動畫、平坦湖面），不再載入水面圖磚；圖磚模式維持原樣。
  waterSurface?: Option
  // 水面邊界 GeoJSON 網址（Polygon，通常放 GCS vectors/ 目錄）。
  waterPolygon?: string
  // 水波材質開關（桌機）；行動裝置用 waterWavesMobile，未填時沿用 waterWaves。
  // 注意：波紋為時間動畫，開啟時該卡片可見期間會持續渲染（耗電較高）。
  // 水面進場動畫：yes 時水面從最低檔位高度升起到目標高度（預設直接出現）。
  waterAnimateIn?: Option
  // 水面進場動畫時間（毫秒），預設 1200。
  waterAnimateInDuration?: string
  waterWaves?: Option
  waterWavesMobile?: Option
  // 縱剖面圖：填剖面資料 JSON 網址（WaterSectionData，通常放 GCS）即顯示。
  // 水面高度跟著目前水位檔位補間升降；溢流線沿用 waterOverflowLevel/Label。
  waterSection?: string
  // 剖面垂直放大倍率（預設 3；1 為真實比例）。圖上會自動標注比例。
  waterSectionExaggeration?: string
  // 剖面 Y 軸（海拔）範圍，寫法「925-1100」；未填時依資料自動決定。
  waterSectionRange?: string
  // 縱剖面圖副標題（顯示在剖面圖上方，未填不顯示）。
  waterSectionSubtitle?: string
}

export type Option = 'yes' | 'no'

export type Content = {
  tiles: string[]
  cards: Card[]
  start?: string
  startMobile?: string
  vectors: VectorEntry[]
  images?: string[]
  basemap?: Option
  brightness?: string
  contrast?: string
  saturation?: string
  gamma?: string
  // 全域影像來源標註：顯示在地圖左下角的一行小字，整篇文章每屏都在。
  // imageryCredit 填文字即啟用，支援 <a> 超連結（其餘 HTML 會被過濾）。
  // imageryCreditSize 控制字級，可填任意 CSS 長度（如 0.7rem、11px、0.65em）；未填用預設。
  imageryCredit?: string
  imageryCreditSize?: string
  // 洪流流動視覺化（flood_flow.json）。floodFlow 填資料網址即啟用；子開關預設開、
  // 可個別關閉：floodArrow=地圖前緣箭頭線、floodReadout=時間浮標。
  // floodColor（預設 #c40d23）/floodWidth 控制前緣線與圓點；
  // 時間文字另外控制：floodTextColor（預設白 #ffffff）、floodTextSize（如 1.4rem 或 22）、
  // floodTextBg（有填才加底色方塊，如 rgba(0,0,0,.6)）。
  // 顯示起點：第一張設定卡片 floodFront 的分鏡起才顯示，之前不顯示。
  floodFlow?: string
  floodArrow?: Option
  floodReadout?: Option
  floodColor?: string
  floodWidth?: string
  floodTextColor?: string
  floodTextSize?: string
  floodTextBg?: string
  animation?: string
  globalMarkers?: Marker[]
  cardStyle?: CardStyle
  // 地形光照（hillshade）：全域一組，讀者頁與設計頁共用同一份設定。
  lighting?: Option
  lightAzimuth?: string
  lightElevation?: string
  lightStrength?: string
  lightColor?: string
}

export async function getContent(docId?: string) {
  const doc = await getDoc(docId)

  const content = archieml.load<Content>(doc)

  return content
}

export const queryContent = (docId?: string) =>
  createQuery(() => ({
    queryKey: ['content', resolveDocId(docId)],
    queryFn: () => getContent(docId),
  }))

export function getCard({
  content,
  name,
}: {
  content: Content
  name: string | null
}) {
  if (!name) {
    return null
  }

  return {
    card: content.cards.find((card) => card.name === name),
    index: content.cards.findIndex((card) => card.name === name),
  }
}

// 取得卡片的圖磚清單：優先用 tiles 陣列，否則退回單張 tile（向後相容）。
export function cardTiles(card: Card): string[] {
  if (card.tiles?.length) return card.tiles
  return card.tile ? [card.tile] : []
}

// 水位檔位的完整圖磚字串：共用參數（waterTileParams）只需在卡片寫一次。
// index === levels.length 為「模擬溢流」哨兵值，回傳 waterOverflowTile。
export function cardWaterTile(card: Card, index: number): string | null {
  const levels = card.waterLevels ?? []
  const tile =
    index === levels.length && card.waterOverflowTile
      ? card.waterOverflowTile
      : levels[Math.max(0, Math.min(index, levels.length - 1))]?.tile
  if (!tile) return null
  return card.waterTileParams ? `${tile};${card.waterTileParams}` : tile
}

// 「模擬溢流」是否可用：圖磚模式需要 waterOverflowTile；
// 3D 水面模式只需要 waterOverflowLevel（高度即可推水面）。
export function hasOverflowSim(card: Card): boolean {
  return card.waterSurface === 'yes'
    ? !!card.waterOverflowLevel
    : !!card.waterOverflowTile
}

// 取得檔位的水位數值（公尺；容忍千分位逗號）。
// index === levels.length 為「模擬溢流」哨兵值。回傳 null 表示無法解析。
export function cardWaterHeight(card: Card, index: number): number | null {
  const parse = (s?: string) => {
    const n = Number(String(s ?? '').replace(/,/g, ''))
    return Number.isFinite(n) ? n : null
  }
  const levels = card.waterLevels ?? []
  if (index === levels.length && hasOverflowSim(card)) {
    return parse(card.waterOverflowLevel)
  }
  return parse(levels[Math.max(0, Math.min(index, levels.length - 1))]?.height)
}

// 水波開關：行動裝置優先讀 waterWavesMobile，未填沿用 waterWaves。
export function waterWavesEnabled(card: Card): boolean {
  const v = isMobile() ? (card.waterWavesMobile ?? card.waterWaves) : card.waterWaves
  return v === 'yes'
}

// 卡片進場（或捲回）時的預設檔位：waterSliderDefault 比對 height，
// 找不到就用最後一檔（通常是最高水位）。無檔位回傳 -1。
export function defaultWaterIndex(card: Card): number {
  const levels = card.waterLevels ?? []
  if (!levels.length) return -1
  if (card.waterSliderDefault) {
    const i = levels.findIndex((l) => l.height === card.waterSliderDefault)
    if (i >= 0) return i
  }
  return levels.length - 1
}

export type PointShape = 'circle' | 'square' | 'triangle' | 'diamond' | 'star'

export type VectorOptions = {
  url: string
  stroke: string
  strokeWidth: number
  fill: string
  clampToGround: boolean
  dash: number
  dashPattern: number
  pointSize: number
  pointColor: string
  pointShape: PointShape
  pointIcon?: string
  pointOutlineColor: string
  pointOutlineWidth: number
}

export function parseVector(vectorStr: string): VectorOptions {
  const [url, ...params] = vectorStr.split(';')
  const options: Record<string, string> = {}
  params.forEach((p) => {
    const [key, val] = p.split('=')
    if (key && val) options[key.trim()] = val.trim()
  })
  return {
    url: url.trim(),
    stroke: options.stroke ?? '#FFFFFF',
    strokeWidth: Number(options.strokeWidth ?? 2),
    fill: options.fill ?? '#FFFFFF80',
    clampToGround: options.clampToGround !== 'false',
    dash: Number(options.dash ?? 0),
    dashPattern: Number(options.dashPattern ?? 255),
    pointSize: Number(options.pointSize ?? 10),
    pointColor: options.pointColor ?? options.fill ?? '#FF4444',
    pointShape: (options.pointShape as PointShape) ?? 'circle',
    pointIcon: options.pointIcon,
    pointOutlineColor: options.pointOutlineColor ?? '#FFFFFF',
    pointOutlineWidth: Number(options.pointOutlineWidth ?? 2),
  }
}

export function vectorEntryToOptions(entry: VectorEntry): VectorOptions {
  return {
    url: entry.url.trim(),
    stroke: entry.stroke ?? '#FFFFFF',
    strokeWidth: Number(entry.strokeWidth ?? 2),
    fill: entry.fill ?? '#FFFFFF80',
    clampToGround: entry.clampToGround !== 'false',
    dash: Number(entry.dash ?? 0),
    dashPattern: Number(entry.dashPattern ?? 255),
    pointSize: Number(entry.pointSize ?? 10),
    pointColor: entry.pointColor ?? entry.fill ?? '#FF4444',
    pointShape: (entry.pointShape as PointShape) ?? 'circle',
    pointIcon: entry.pointIcon,
    pointOutlineColor: entry.pointOutlineColor ?? '#FFFFFF',
    pointOutlineWidth: Number(entry.pointOutlineWidth ?? 2),
  }
}

export type LightingOptions = {
  enabled: boolean
  azimuth: number
  elevation: number
  strength: number
  color: string
}

// 光照預設值須與設計頁滑桿初值一致：315＝西北（地圖慣例左上光）、
// 仰角 28（低角立體感明顯）、強度 1.0（lambertDiffuseMultiplier）。
export const LIGHTING_DEFAULTS = {
  azimuth: 315,
  elevation: 28,
  strength: 1.0,
  color: '#FFFFFF',
} as const

// 把 Doc 的平面光照欄位正規化成數值物件，缺欄或空字串時回退預設值。
export function resolveLighting(content?: Content): LightingOptions {
  const num = (v: string | undefined, fallback: number) => {
    const n = Number(v)
    return v !== undefined && v !== '' && Number.isFinite(n) ? n : fallback
  }
  return {
    enabled: content?.lighting === 'yes',
    azimuth: num(content?.lightAzimuth, LIGHTING_DEFAULTS.azimuth),
    elevation: num(content?.lightElevation, LIGHTING_DEFAULTS.elevation),
    strength: num(content?.lightStrength, LIGHTING_DEFAULTS.strength),
    color: content?.lightColor?.trim() || LIGHTING_DEFAULTS.color,
  }
}

export function isMobile() {
  return typeof window !== 'undefined' &&
    window.matchMedia('(max-width: 768px)').matches
}

export function resolveCamera(card: Card): string {
  // cameraMobile 若在 Google Doc 內被斷成兩行，ArchieML 只會讀到同一行的前半段
  // （缺 z 座標與朝向、沒有 '|' 分隔）。這種殘缺值會讓 parseCamera 在拆 orientation
  // 時丟例外，導致手機版該轉場相機卡住、之後才突然跳到下一卡。這裡驗證 cameraMobile
  // 至少含 '|' 分隔，否則退回桌機 camera，讓畫面仍能正常運鏡（並提醒修正 Doc）。
  if (isMobile() && card.cameraMobile && card.cameraMobile.includes('|')) {
    return card.cameraMobile
  }
  return card.camera
}

type ParsedCamera = {
  position: { x: number; y: number; z: number }
  orientation: { heading: number; pitch: number; roll: number }
}

// 效能改良：快取 parseCamera 的解析結果。
// 捲動時每一幀都會對前後兩張卡片呼叫 parseCamera 做相機內插，
// 若每次都重新做字串解析並配置新物件，會增加不必要的 CPU 與 GC 負擔。
// 相機字串來自 Google Docs 設定檔、數量有限，用 Map 以原始字串為 key 快取即可。
// 注意：回傳的是共用物件，呼叫端只能讀取、不可修改。
const parsedCameraCache = new Map<string, ParsedCamera>()

export function parseCamera(camera: string): ParsedCamera {
  const cached = parsedCameraCache.get(camera)
  if (cached) return cached

  const [position, orientation] = camera.split('|')
  const positionValues = position
    .replace('(', '')
    .replace(')', '')
    .split(',')
    .map((v) => parseFloat(v.trim()))
  const orientationValues = orientation
    .split(';')
    .map((v) => parseFloat(v.trim()))
  const parsed: ParsedCamera = {
    position: {
      x: positionValues[0],
      y: positionValues[1],
      z: positionValues[2],
    },
    orientation: {
      heading: orientationValues[0],
      pitch: orientationValues[1],
      roll: orientationValues[2],
    },
  }
  parsedCameraCache.set(camera, parsed)
  return parsed
}
