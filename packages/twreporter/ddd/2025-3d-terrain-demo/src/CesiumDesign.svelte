<script lang="ts">
  import * as Cesium from 'cesium'
  import { untrack } from 'svelte'
  import { rectangles, useCesium, computeLightDirection } from './lib/runes/cesium.svelte'
  import { cardTiles, parseCamera, resolveLighting, type Marker, type VectorEntry } from './lib/content'
  import { createTileProvider } from './lib/tiles'
  import { DPR, buildMarkerCanvas } from './lib/markers'
  import { source } from './constants/imagery'
  import {
    serializeVector,
    serializeMarker,
    serializeLighting,
    wrapBlock,
    copyText,
  } from './lib/doc-serialize'

  let { containerId, docId }: { containerId: string; docId?: string } = $props()

  Cesium.Camera.DEFAULT_VIEW_RECTANGLE = rectangles.taiwan
  Cesium.Camera.DEFAULT_VIEW_FACTOR = 0

  let mapElement: HTMLDivElement | undefined = $state()

  // ---- 底圖選項 ----
  const BASEMAPS: {
    id: string
    label: string
    url: string | null
    maximumLevel?: number
  }[] = [
    { id: 'nlsc', label: 'NLSC 正射影像', url: source.nlsc, maximumLevel: 19 },
    { id: 'emap', label: 'NLSC 電子地圖', url: source.nlscEmap, maximumLevel: 20 },
    { id: 'photomix', label: 'NLSC 正射混合', url: source.nlscPhotoMix, maximumLevel: 20 },
    { id: 'luimap', label: 'NLSC 國土利用', url: source.nlscLuimap, maximumLevel: 18 },
    { id: 'sentinel2', label: 'Sentinel-2 衛星影像', url: source.sentinel2, maximumLevel: 16 },
    { id: 'arcgis', label: 'ArcGIS 衛星影像', url: source.arcGIS, maximumLevel: 19 },
    { id: 'none', label: '無底圖（純色）', url: null },
  ]

  // 從向量檔案網址取出檔名顯示（去除路徑與查詢字串，並解碼中文檔名）。
  function fileName(url: string): string {
    try {
      const clean = url.split('?')[0].split('#')[0]
      const last = clean.substring(clean.lastIndexOf('/') + 1)
      return decodeURIComponent(last) || url
    } catch {
      return url
    }
  }

  type VectorStyle = {
    stroke: string
    strokeWidth: number
    fill: string
    clampToGround: boolean
  }

  // ---- 面板狀態 ----
  let basemapId = $state('nlsc')
  let brightness = $state(1.0)
  let contrast = $state(1.2)
  let baseAlpha = $state(1) // 透明度 0–1
  let baseSaturation = $state(1) // 飽和度 1＝原樣、0＝灰階
  let baseGamma = $state(1) // gamma 1＝原樣
  let baseHueDeg = $state(0) // 色相平移（度）

  // 場景元素開關（設計頁自行控制，預設關閉多數效果）
  let sceneSkyBox = $state(false)
  let sceneSun = $state(false)
  let sceneMoon = $state(false)
  let sceneFog = $state(false)
  let sceneGroundAtmosphere = $state(false)
  let sceneSkyAtmosphere = $state(true)
  let sceneLighting = $state(false) // 地形光照總開關

  // 太陽光照方向（手動方位角／仰角，用 DirectionalLight）
  let lightAzimuth = $state(315) // 方位角（度，0=北、順時針）；315＝西北（地圖慣例左上光）
  let lightElevation = $state(28) // 仰角（度，0=地平線、90=頂上）；低角立體感較明顯
  // 光照強度（明暗對比）：Cesium globe 光照在非 HDR 下不吃 DirectionalLight.intensity，
  // 真正有效的是 globe.lambertDiffuseMultiplier，故此滑桿改接該參數。
  let lightStrength = $state(1.0)
  let lightColor = $state('#FFFFFF') // 光色

  // 逐項圖層／向量／標記控制（content 載入後初始化）
  let tileVisible = $state<boolean[]>([])
  let tileAlpha = $state<number[]>([])
  // 圖磚進階色彩調整（每張各自）
  let tileBrightness = $state<number[]>([])
  let tileContrast = $state<number[]>([])
  let tileSaturation = $state<number[]>([])
  let tileGamma = $state<number[]>([])
  let tileHueDeg = $state<number[]>([])
  let vecVisible = $state<boolean[]>([])
  let vecStyle = $state<VectorStyle[]>([])
  let markerVisible = $state<boolean[]>([])
  let inited = $state(false)

  // ---- recolor 圖磚即時調色(參數存於 tile 設定字串,此處拆出可調欄位)----
  type RecolorUI = {
    dir: string
    low: string
    high: string
    pivot: number
    span: number
    contours: boolean
    interval: number
    extra: string // rectangle/minimumLevel 等其餘參數原樣保留
  }
  let recolorUI = $state<Record<number, RecolorUI>>({})

  function parseRecolorTile(tile: string): RecolorUI {
    const [dir, ...rest] = tile.slice(8).split(';')
    const known = new Set(['low', 'high', 'pivot', 'span', 'contours', 'interval'])
    const p: Record<string, string> = {}
    const extras: string[] = []
    rest.forEach((seg) => {
      const [k, ...v] = seg.split('=')
      if (known.has(k.trim())) p[k.trim()] = v.join('=').trim()
      else if (seg.trim()) extras.push(seg.trim())
    })
    return {
      dir: dir.trim(),
      low: p.low ?? '#ffffff',
      high: p.high ?? '#e5ad7e',
      pivot: Number(p.pivot ?? 1700),
      span: Number(p.span ?? 330),
      contours: p.contours === '1' || p.contours === 'true',
      interval: Number(p.interval ?? 100),
      extra: extras.join(';'),
    }
  }

  function buildRecolorString(u: RecolorUI): string {
    let s = `recolor:${u.dir};low=${u.low};high=${u.high};pivot=${u.pivot};span=${u.span}`
    if (u.contours) s += `;contours=1;interval=${u.interval}`
    if (u.extra) s += `;${u.extra}`
    return s
  }

  // 調色參數變更時原地重建該圖層(保持圖層順序與其他滑桿設定)
  function applyRecolorLive(i: number) {
    const v = result.viewer
    const u = recolorUI[i]
    if (!v || !u) return
    const provider = createTileProvider(buildRecolorString(u))
    if (!provider) return
    const old = tileLayers[i]
    const idx = old ? v.imageryLayers.indexOf(old) : undefined
    if (old) v.imageryLayers.remove(old)
    tileLayers[i] = v.imageryLayers.addImageryProvider(provider, idx)
    tileLayers[i]!.alpha = tileAlpha[i] ?? 1
    requestRender()
  }

  // 設計頁目前調整值合併回向量設定(供序列化複製)
  function mergedVector(entry: VectorEntry, i: number): VectorEntry {
    const s = vecStyle[i]
    if (!s) return entry
    return {
      ...entry,
      stroke: s.stroke,
      strokeWidth: String(s.strokeWidth),
      fill: s.fill,
      clampToGround: s.clampToGround ? 'true' : 'false',
    }
  }

  // ---- 一鍵複製回 Google Doc(複製後按鈕短暫顯示「已複製」)----
  let copiedKey = $state('')
  async function copyToDoc(key: string, text: string) {
    if (await copyText(text)) {
      copiedKey = key
      setTimeout(() => {
        if (copiedKey === key) copiedKey = ''
      }, 1500)
    }
  }

  // 卡片選擇 + 卡片專屬圖層控制（-1 = 未選擇，只顯示全域）
  let selectedCardIndex = $state(-1)
  let cardMobileView = $state(false)
  // 卡片圖磚控制狀態（每張卡可多張圖磚，故為陣列，index 對應該卡圖磚順序）
  let cardTileVisible = $state<boolean[]>([])
  let cardTileAlpha = $state<number[]>([])
  let cardTileBrightness = $state<number[]>([])
  let cardTileContrast = $state<number[]>([])
  let cardTileSaturation = $state<number[]>([])
  let cardTileGamma = $state<number[]>([])
  let cardTileHueDeg = $state<number[]>([])
  let cardVecVisible = $state<boolean[]>([])
  let cardVecStyle = $state<VectorStyle[]>([])
  let cardMarkerVisible = $state<boolean[]>([])

  // ---- 鏡頭資訊 ----
  let position: string | undefined = $state()
  let perspective: string | undefined = $state()
  let cameraString = $derived(
    position && perspective ? `${position}|${perspective}` : '',
  )
  let pasteInput = $state('')
  let pasteError = $state('')

  // ---- 輸出設定 ----
  let exportWidth = $state(1080)
  let exportHeight = $state(1080)
  let exportFormat = $state<'png' | 'jpg'>('png')
  let exportDpi = $state(72)
  let showFrame = $state(true)
  let tilesReady = $state(true)
  let capturing = $state(false)

  // ---- 指北 ----
  let compassShow = $state(true)
  let compassCorner = $state<
    'top-right' | 'top-left' | 'bottom-right' | 'bottom-left'
  >('top-right')
  let compassScale = $state(0.09) // 佔構圖框短邊比例
  let compassColor = $state('#FFFFFF')
  let compassOutline = $state<'auto' | 'none' | 'custom'>('auto')
  let compassOutlineColor = $state('#000000')
  let compassPlate = $state(false)
  let headingRad = $state(0) // 相機 heading（隨相機更新，供指北旋轉）
  let overlayCanvas: HTMLCanvasElement | undefined = $state()

  // ---- 設計標記（設計頁自建、僅供出圖；點地圖放置、可拖曳）----
  type DesignMarker = Marker & { id: string; visible: boolean }
  let designMarkers = $state<DesignMarker[]>([])
  let placingMarker = $state(false) // 點地圖放置模式

  const result = useCesium({
    getContainer: () => mapElement,
    docId,
    options: {
      interaction: true,
      managedScene: true,
      manualContent: true,
      terrainVertexNormals: true,
    },
    viewerConfig: {
      navigationHelpButton: true,
      // 截圖必須：保留繪圖緩衝區，否則 canvas.toDataURL 會拿到空白畫面。
      contextOptions: {
        webgl: { preserveDrawingBuffer: true },
      },
    },
    onViewerMount: (viewer) => {
      // 由設計頁完全接管底圖圖層，移除 useCesium 建立的預設 NLSC 底圖。
      viewer.imageryLayers.removeAll()

      const handleCameraMove = () => {
        position = viewer.camera.position.toString()
        perspective = `${viewer.camera.heading};${viewer.camera.pitch};${viewer.camera.roll}`
        headingRad = viewer.camera.heading
      }
      // 讓相機小幅旋轉也能較即時更新指北
      viewer.camera.percentageChanged = 0.1
      viewer.camera.changed.addEventListener(handleCameraMove)
      handleCameraMove()

      // 圖磚載入進度：n 為剩餘待載圖磚數，0 代表全部載入完成、可安全截圖。
      viewer.scene.globe.tileLoadProgressEvent.addEventListener((n: number) => {
        tilesReady = n === 0
      })
    },
  })

  let viewer = $derived(result.viewer)
  let content = $derived(result.query.data)
  let selectedCard = $derived(
    selectedCardIndex >= 0 ? content?.cards?.[selectedCardIndex] : undefined,
  )

  function requestRender() {
    if (result.viewer && !result.viewer.isDestroyed()) {
      result.viewer.scene.requestRender()
    }
  }

  // content 載入後，初始化逐項控制狀態
  $effect(() => {
    const c = content
    if (!c || inited) return
    tileVisible = (c.tiles ?? []).map(() => true)
    tileAlpha = (c.tiles ?? []).map(() => 1)
    tileBrightness = (c.tiles ?? []).map(() => 1)
    tileContrast = (c.tiles ?? []).map(() => 1)
    tileSaturation = (c.tiles ?? []).map(() => 1)
    tileGamma = (c.tiles ?? []).map(() => 1)
    tileHueDeg = (c.tiles ?? []).map(() => 0)
    vecVisible = (c.vectors ?? []).map(() => true)
    vecStyle = (c.vectors ?? []).map((e) => ({
      stroke: e.stroke ?? '#FFFFFF',
      strokeWidth: Number(e.strokeWidth ?? 2),
      fill: e.fill ?? '#FFFFFF80',
      clampToGround: (e.clampToGround ?? 'true') !== 'false',
    }))
    markerVisible = (c.globalMarkers ?? []).map(() => true)
    const rc: Record<number, RecolorUI> = {}
    ;(c.tiles ?? []).forEach((t, i) => {
      if (t.startsWith('recolor:')) rc[i] = parseRecolorTile(t)
    })
    recolorUI = rc
    // 以 Doc 的光照設定初始化面板滑桿（缺欄時回退預設值），達成 Doc → 設計頁往返。
    const l = resolveLighting(c)
    sceneLighting = l.enabled
    lightAzimuth = l.azimuth
    lightElevation = l.elevation
    lightStrength = l.strength
    lightColor = l.color
    inited = true
  })

  // ---- 底圖 ----
  let baseLayer: Cesium.ImageryLayer | undefined

  function buildBasemap() {
    const v = result.viewer
    if (!v) return
    if (baseLayer) {
      v.imageryLayers.remove(baseLayer)
      baseLayer = undefined
    }
    const bm = BASEMAPS.find((b) => b.id === basemapId)
    if (!bm || !bm.url) {
      v.scene.globe.baseColor = Cesium.Color.fromCssColorString('#F1F1F1')
      requestRender()
      return
    }
    const layer = new Cesium.ImageryLayer(
      new Cesium.UrlTemplateImageryProvider({
        url: bm.url,
        maximumLevel: bm.maximumLevel,
      }),
      {
        brightness: untrack(() => brightness),
        contrast: untrack(() => contrast),
        alpha: untrack(() => baseAlpha),
        saturation: untrack(() => baseSaturation),
        gamma: untrack(() => baseGamma),
        hue: untrack(() => (baseHueDeg * Math.PI) / 180),
      },
    )
    v.imageryLayers.add(layer, 0)
    baseLayer = layer
    requestRender()
  }

  $effect(() => {
    basemapId
    if (!result.viewer) return
    buildBasemap()
  })

  $effect(() => {
    const b = brightness
    const c = contrast
    const a = baseAlpha
    const s = baseSaturation
    const g = baseGamma
    const hue = (baseHueDeg * Math.PI) / 180
    if (baseLayer) {
      baseLayer.brightness = b
      baseLayer.contrast = c
      baseLayer.alpha = a
      baseLayer.saturation = s
      baseLayer.gamma = g
      baseLayer.hue = hue
      requestRender()
    }
  })

  // ---- 場景元素 ----
  $effect(() => {
    const v = result.viewer
    if (!v) return
    const scene = v.scene
    if (scene.skyBox)
      (scene.skyBox as Cesium.SkyBox & { show: boolean }).show = sceneSkyBox
    if (scene.sun) scene.sun.show = sceneSun
    if (scene.moon) scene.moon.show = sceneMoon
    scene.fog.enabled = sceneFog
    scene.globe.showGroundAtmosphere = sceneGroundAtmosphere
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = sceneSkyAtmosphere
    scene.globe.enableLighting = sceneLighting
    requestRender()
  })

  // ---- 太陽光照方向／強度／顏色（平行光）----
  // computeLightDirection 已抽到 lib/runes/cesium.svelte（讀者頁與設計頁共用）。
  $effect(() => {
    const v = result.viewer
    if (!v) return
    v.scene.light = new Cesium.DirectionalLight({
      direction: computeLightDirection(lightAzimuth, lightElevation),
      intensity: 2.0, // globe 光照不吃此值，固定即可
      color: Cesium.Color.fromCssColorString(lightColor),
    })
    // 有效的明暗對比控制
    v.scene.globe.lambertDiffuseMultiplier = lightStrength
    requestRender()
  })

  // ---- 圖磚圖層 ----
  const tileLayers: (Cesium.ImageryLayer | undefined)[] = []

  $effect(() => {
    const v = result.viewer
    const tiles = content?.tiles
    if (!v || !tiles) return
    tiles.forEach((tile, i) => {
      const visible = tileVisible[i]
      const alpha = tileAlpha[i] ?? 1
      let layer = tileLayers[i]
      if (visible && !layer) {
        const provider = createTileProvider(tile)
        if (provider) {
          layer = v.imageryLayers.addImageryProvider(provider)
          tileLayers[i] = layer
        }
      } else if (!visible && layer) {
        v.imageryLayers.remove(layer)
        tileLayers[i] = undefined
        layer = undefined
      }
      if (layer) {
        layer.alpha = alpha
        layer.brightness = tileBrightness[i] ?? 1
        layer.contrast = tileContrast[i] ?? 1
        layer.saturation = tileSaturation[i] ?? 1
        layer.gamma = tileGamma[i] ?? 1
        layer.hue = ((tileHueDeg[i] ?? 0) * Math.PI) / 180
      }
    })
    requestRender()
  })

  // ---- 向量圖層 ----
  const vecDataSources: (Cesium.GeoJsonDataSource | undefined)[] = []
  const vecSigs: string[] = []
  const vecTokens: number[] = []

  // 多邊形的外框線寬（polygon.outlineWidth）在 WebGL 幾乎都被限制成 1px、無法變粗，
  // 所以「線寬」對面狀向量看起來永遠沒作用。改成沿邊界另外畫一條 polyline（支援任意
  // 線寬），線寬才會生效。線狀（polyline）向量本來就吃 width，不受影響。
  function drawPolygonOutlines(
    ds: Cesium.GeoJsonDataSource,
    style: VectorStyle,
  ) {
    const strokeColor = Cesium.Color.fromCssColorString(style.stroke)
    ds.entities.values.slice().forEach((entity) => {
      if (!entity.polygon) return
      // 關掉 WebGL 畫不粗的內建外框
      entity.polygon.outline = new Cesium.ConstantProperty(false)
      if (style.strokeWidth <= 0) return
      const hierarchy = entity.polygon.hierarchy?.getValue(
        Cesium.JulianDate.now(),
      )
      if (!hierarchy?.positions?.length) return
      ds.entities.add({
        polyline: {
          positions: new Cesium.ConstantProperty([
            ...hierarchy.positions,
            hierarchy.positions[0],
          ]),
          width: new Cesium.ConstantProperty(style.strokeWidth),
          material: new Cesium.ColorMaterialProperty(strokeColor),
          clampToGround: new Cesium.ConstantProperty(style.clampToGround),
        },
      })
    })
  }

  async function loadVector(
    url: string,
    style: VectorStyle,
    i: number,
    token: number,
  ) {
    if (!result.viewer) return
    try {
      const ds = await Cesium.GeoJsonDataSource.load(url.trim(), {
        stroke: Cesium.Color.fromCssColorString(style.stroke),
        strokeWidth: style.strokeWidth,
        fill: Cesium.Color.fromCssColorString(style.fill),
        clampToGround: style.clampToGround,
      })
      if (vecTokens[i] !== token || !result.viewer) return
      drawPolygonOutlines(ds, style)
      result.viewer.dataSources.add(ds)
      vecDataSources[i] = ds
      requestRender()
    } catch (e) {
      console.error(`Failed to load vector: ${url}`, e)
    }
  }

  $effect(() => {
    const v = result.viewer
    const vectors = content?.vectors
    if (!v || !vectors) return
    vectors.forEach((entry, i) => {
      const visible = vecVisible[i]
      const style = vecStyle[i]
      const sig = JSON.stringify({ url: entry.url, visible, style })
      if (vecSigs[i] === sig) return
      vecSigs[i] = sig
      const token = (vecTokens[i] ?? 0) + 1
      vecTokens[i] = token
      const old = vecDataSources[i]
      if (old) {
        v.dataSources.remove(old)
        vecDataSources[i] = undefined
      }
      if (!visible || !entry.url || !style) {
        requestRender()
        return
      }
      loadVector(entry.url, style, i, token)
    })
  })

  // ---- 全域標記 ----
  let bbCol: Cesium.BillboardCollection | undefined
  const markerBillboards: (Cesium.Billboard | undefined)[] = []
  const markerSigs: string[] = []

  $effect(() => {
    const v = result.viewer
    const markers = content?.globalMarkers
    if (!v || !markers) return
    if (!bbCol) {
      bbCol = v.scene.primitives.add(
        new Cesium.BillboardCollection({ scene: v.scene }),
      )
    }
    markers.forEach((m, i) => {
      const visible = markerVisible[i]
      const sig = JSON.stringify({ m, visible })
      if (markerSigs[i] === sig) return
      markerSigs[i] = sig
      const old = markerBillboards[i]
      if (old) {
        bbCol!.remove(old)
        markerBillboards[i] = undefined
      }
      if (!visible) return
      const lon = Number(m.x)
      const lat = Number(m.y)
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return
      const canvas = buildMarkerCanvas(m)
      markerBillboards[i] = bbCol!.add({
        position: Cesium.Cartesian3.fromDegrees(lon, lat),
        image: canvas as any,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        pixelOffset: new Cesium.Cartesian2(0, m.offsetY ? Number(m.offsetY) : 0),
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        scale: 1 / DPR,
      })
    })
    requestRender()
  })

  // ---- 卡片：切換時重設卡片圖層控制狀態（自動勾選該卡資源）----
  $effect(() => {
    const card = selectedCard
    const tiles = card ? cardTiles(card) : []
    cardTileVisible = tiles.map(() => true)
    cardTileAlpha = tiles.map(() => 1)
    cardTileBrightness = tiles.map(() => 1)
    cardTileContrast = tiles.map(() => 1)
    cardTileSaturation = tiles.map(() => 1)
    cardTileGamma = tiles.map(() => 1)
    cardTileHueDeg = tiles.map(() => 0)
    cardVecVisible = (card?.vectors ?? []).map(() => true)
    cardVecStyle = (card?.vectors ?? []).map((e) => ({
      stroke: e.stroke ?? '#FFFFFF',
      strokeWidth: Number(e.strokeWidth ?? 2),
      fill: e.fill ?? '#FFFFFF80',
      clampToGround: (e.clampToGround ?? 'true') !== 'false',
    }))
    cardMarkerVisible = (card?.markers ?? []).map(() => true)
  })

  // ---- 卡片鏡位：選定卡片或切換桌機／手機時自動飛到該鏡位 ----
  $effect(() => {
    const v = result.viewer
    const card = selectedCard
    const mobile = cardMobileView
    if (!v || !card) return
    const camStr = mobile && card.cameraMobile ? card.cameraMobile : card.camera
    if (!camStr) return
    try {
      const { position, orientation } = parseCamera(camStr)
      v.camera.setView({
        destination: Cesium.Cartesian3.fromArray([
          position.x,
          position.y,
          position.z,
        ]),
        orientation: {
          heading: orientation.heading,
          pitch: orientation.pitch,
          roll: orientation.roll,
        },
      })
      requestRender()
    } catch {
      /* 該卡片鏡位格式有誤時略過 */
    }
  })

  // ---- 卡片圖磚（可多張）----
  let cardTileLayers: (Cesium.ImageryLayer | undefined)[] = []
  let cardTileSig = ''
  $effect(() => {
    const v = result.viewer
    if (!v) return
    const tiles = selectedCard ? cardTiles(selectedCard) : []
    // 可見性納入 sig：切換勾選需重建圖層；透明度等樣式則於下方即時套用不重建
    const visible = tiles.map((_, i) => cardTileVisible[i] !== false)
    const sig = JSON.stringify({ idx: selectedCardIndex, tiles, visible })
    if (sig !== cardTileSig) {
      cardTileSig = sig
      cardTileLayers.forEach((layer) => {
        if (layer) v.imageryLayers.remove(layer)
      })
      cardTileLayers = tiles.map((tile, i) => {
        if (!visible[i] || !tile || tile === 'none') return undefined
        const provider = createTileProvider(tile)
        return provider ? v.imageryLayers.addImageryProvider(provider) : undefined
      })
    }
    cardTileLayers.forEach((layer, i) => {
      if (!layer) return
      layer.alpha = cardTileAlpha[i] ?? 1
      layer.brightness = cardTileBrightness[i] ?? 1
      layer.contrast = cardTileContrast[i] ?? 1
      layer.saturation = cardTileSaturation[i] ?? 1
      layer.gamma = cardTileGamma[i] ?? 1
      layer.hue = ((cardTileHueDeg[i] ?? 0) * Math.PI) / 180
    })
    requestRender()
  })

  // ---- 卡片向量 ----
  const cardVecDataSources: (Cesium.GeoJsonDataSource | undefined)[] = []
  const cardVecSigs: string[] = []
  const cardVecTokens: number[] = []

  async function loadCardVector(
    url: string,
    style: VectorStyle,
    i: number,
    token: number,
  ) {
    if (!result.viewer) return
    try {
      const ds = await Cesium.GeoJsonDataSource.load(url.trim(), {
        stroke: Cesium.Color.fromCssColorString(style.stroke),
        strokeWidth: style.strokeWidth,
        fill: Cesium.Color.fromCssColorString(style.fill),
        clampToGround: style.clampToGround,
      })
      if (cardVecTokens[i] !== token || !result.viewer) return
      drawPolygonOutlines(ds, style)
      result.viewer.dataSources.add(ds)
      cardVecDataSources[i] = ds
      requestRender()
    } catch (e) {
      console.error(`Failed to load card vector: ${url}`, e)
    }
  }

  $effect(() => {
    const v = result.viewer
    if (!v) return
    const idx = selectedCardIndex
    const vectors = selectedCard?.vectors ?? []
    vectors.forEach((entry, i) => {
      const visible = cardVecVisible[i]
      const style = cardVecStyle[i]
      const sig = JSON.stringify({ idx, url: entry.url, visible, style })
      if (cardVecSigs[i] === sig) return
      cardVecSigs[i] = sig
      const token = (cardVecTokens[i] ?? 0) + 1
      cardVecTokens[i] = token
      const old = cardVecDataSources[i]
      if (old) {
        v.dataSources.remove(old)
        cardVecDataSources[i] = undefined
      }
      if (!visible || !entry.url || !style) {
        requestRender()
        return
      }
      loadCardVector(entry.url, style, i, token)
    })
    // 移除超出目前卡片向量數量的殘留（切到向量較少的卡片）
    for (let i = vectors.length; i < cardVecDataSources.length; i++) {
      cardVecTokens[i] = (cardVecTokens[i] ?? 0) + 1
      if (cardVecDataSources[i]) {
        v.dataSources.remove(cardVecDataSources[i]!)
        cardVecDataSources[i] = undefined
      }
      cardVecSigs[i] = ''
    }
    requestRender()
  })

  // ---- 卡片標記（與全域標記共用 bbCol）----
  const cardMarkerBillboards: (Cesium.Billboard | undefined)[] = []
  const cardMarkerSigs: string[] = []

  $effect(() => {
    const v = result.viewer
    if (!v) return
    const idx = selectedCardIndex
    const markers = selectedCard?.markers ?? []
    if (markers.length && !bbCol) {
      bbCol = v.scene.primitives.add(
        new Cesium.BillboardCollection({ scene: v.scene }),
      )
    }
    markers.forEach((m, i) => {
      const visible = cardMarkerVisible[i]
      const sig = JSON.stringify({ idx, m, visible })
      if (cardMarkerSigs[i] === sig) return
      cardMarkerSigs[i] = sig
      const old = cardMarkerBillboards[i]
      if (old && bbCol) {
        bbCol.remove(old)
        cardMarkerBillboards[i] = undefined
      }
      if (!visible) return
      const lon = Number(m.x)
      const lat = Number(m.y)
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return
      const canvas = buildMarkerCanvas(m)
      cardMarkerBillboards[i] = bbCol!.add({
        position: Cesium.Cartesian3.fromDegrees(lon, lat),
        image: canvas as any,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        pixelOffset: new Cesium.Cartesian2(0, m.offsetY ? Number(m.offsetY) : 0),
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        scale: 1 / DPR,
      })
    })
    for (let i = markers.length; i < cardMarkerBillboards.length; i++) {
      if (cardMarkerBillboards[i] && bbCol) {
        bbCol.remove(cardMarkerBillboards[i]!)
        cardMarkerBillboards[i] = undefined
      }
      cardMarkerSigs[i] = ''
    }
    requestRender()
  })

  // ---- 設計標記：點地圖放置 / 拖曳 / 渲染 ----
  function screenToLonLat(
    v: Cesium.Viewer,
    windowPos: Cesium.Cartesian2,
  ): { lon: number; lat: number } | null {
    const ray = v.camera.getPickRay(windowPos)
    if (!ray) return null
    const cart = v.scene.globe.pick(ray, v.scene)
    if (!cart) return null
    const c = Cesium.Cartographic.fromCartesian(cart)
    return {
      lon: Cesium.Math.toDegrees(c.longitude),
      lat: Cesium.Math.toDegrees(c.latitude),
    }
  }

  function addDesignMarkerAt(lon: number, lat: number) {
    designMarkers = [
      ...designMarkers,
      {
        id: crypto.randomUUID(),
        x: lon.toFixed(6),
        y: lat.toFixed(6),
        visible: true,
        label: '標記',
        markerStyle: 'default',
        color: '#FFFFFF',
        bgColor: 'rgba(0, 0, 0, 0.65)',
        size: '16px',
        offsetY: '0',
      },
    ]
  }

  // 事件處理：放置與拖曳（只建立一次；handler 內以 closure 讀取當下狀態）
  let designDragId: string | null = null
  let designDragLL: { lon: number; lat: number } | null = null
  $effect(() => {
    const v = result.viewer
    if (!v) return
    const handler = new Cesium.ScreenSpaceEventHandler(v.scene.canvas)

    handler.setInputAction((e: any) => {
      if (!placingMarker) return
      const ll = screenToLonLat(v, e.position)
      if (ll) {
        addDesignMarkerAt(ll.lon, ll.lat)
        placingMarker = false
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK)

    handler.setInputAction((e: any) => {
      if (placingMarker) return
      const picked = v.scene.pick(e.position)
      const id = picked?.id?.designMarkerId
      if (id) {
        designDragId = id
        designDragLL = null
        v.scene.screenSpaceCameraController.enableInputs = false
      }
    }, Cesium.ScreenSpaceEventType.LEFT_DOWN)

    handler.setInputAction((e: any) => {
      if (!designDragId) return
      const ll = screenToLonLat(v, e.endPosition)
      if (!ll) return
      designDragLL = ll
      // 拖曳中直接移動 billboard（快），放開才寫回狀態
      const rec = designBillboards.get(designDragId)
      if (rec) {
        rec.bb.position = Cesium.Cartesian3.fromDegrees(ll.lon, ll.lat)
        requestRender()
      }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE)

    handler.setInputAction(() => {
      if (!designDragId) return
      const id = designDragId
      const ll = designDragLL
      designDragId = null
      designDragLL = null
      v.scene.screenSpaceCameraController.enableInputs = true
      if (ll) {
        designMarkers = designMarkers.map((m) =>
          m.id === id ? { ...m, x: ll.lon.toFixed(6), y: ll.lat.toFixed(6) } : m,
        )
      }
    }, Cesium.ScreenSpaceEventType.LEFT_UP)

    return () => handler.destroy()
  })

  // 渲染設計標記（依 id 差異化增刪；billboard.id 帶回 designMarkerId 供拖曳辨識）
  let designBbCol: Cesium.BillboardCollection | undefined
  const designBillboards = new Map<
    string,
    { sig: string; bb: Cesium.Billboard }
  >()
  $effect(() => {
    const v = result.viewer
    if (!v) return
    const markers = designMarkers
    if (!designBbCol) {
      designBbCol = v.scene.primitives.add(
        new Cesium.BillboardCollection({ scene: v.scene }),
      )
    }
    const seen = new Set<string>()
    markers.forEach((m) => {
      seen.add(m.id)
      const sig = JSON.stringify(m)
      const cur = designBillboards.get(m.id)
      if (cur && cur.sig === sig) return
      if (cur) {
        designBbCol!.remove(cur.bb)
        designBillboards.delete(m.id)
      }
      const lon = Number(m.x)
      const lat = Number(m.y)
      if (!m.visible || !Number.isFinite(lon) || !Number.isFinite(lat)) return
      const canvas = buildMarkerCanvas(m)
      const bb = designBbCol!.add({
        position: Cesium.Cartesian3.fromDegrees(lon, lat),
        image: canvas as any,
        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
        horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
        pixelOffset: new Cesium.Cartesian2(0, m.offsetY ? Number(m.offsetY) : 0),
        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
        scale: 1 / DPR,
        id: { designMarkerId: m.id },
      })
      designBillboards.set(m.id, { sig, bb })
    })
    for (const [id, rec] of designBillboards) {
      if (!seen.has(id)) {
        designBbCol!.remove(rec.bb)
        designBillboards.delete(id)
      }
    }
    requestRender()
  })

  function deleteDesignMarker(id: string) {
    designMarkers = designMarkers.filter((m) => m.id !== id)
  }

  // ---- 構圖框（依輸出比例，疊在地圖上）----
  let mapSize = $state({ w: 0, h: 0 })
  $effect(() => {
    const el = mapElement
    if (!el) return
    const ro = new ResizeObserver(() => {
      mapSize = { w: el.clientWidth, h: el.clientHeight }
    })
    ro.observe(el)
    mapSize = { w: el.clientWidth, h: el.clientHeight }
    return () => ro.disconnect()
  })

  let frameBox = $derived.by(() => {
    const r = exportWidth / exportHeight
    const maxW = mapSize.w * 0.92
    const maxH = mapSize.h * 0.92
    if (!Number.isFinite(r) || maxW <= 0 || maxH <= 0) return { w: 0, h: 0 }
    let w = maxW
    let h = w / r
    if (h > maxH) {
      h = maxH
      w = h * r
    }
    return { w, h }
  })

  // ---- 比例快速鍵 ----
  function applyRatio(rw: number, rh: number) {
    exportHeight = Math.round((exportWidth * rh) / rw)
  }

  // ---- 手機構圖框（輔助調整手機鏡位 cameraMobile）----
  // 與輸出構圖框分開：這個框模擬「讀者手機直式畫面」會看到的範圍，
  // 供調整 cameraMobile 用，不影響輸出尺寸。
  const PHONE_RATIOS = [
    { id: 'tall', label: '9:19.5（新款手機）', rw: 9, rh: 19.5 },
    { id: 'classic', label: '9:16（舊款手機）', rw: 9, rh: 16 },
  ]
  let phoneFrameShow = $state(false)
  let phoneRatioId = $state('tall')
  let phoneSimFov = $state(true) // 模擬手機視角（框內＝手機實際可見範圍）
  let phoneShowCardZone = $state(true) // 顯示卡片文字進場區

  let phoneRatio = $derived(
    PHONE_RATIOS.find((p) => p.id === phoneRatioId) ?? PHONE_RATIOS[0],
  )

  let phoneBox = $derived.by(() => {
    if (!phoneFrameShow) return { w: 0, h: 0 }
    const ratio = phoneRatio.rw / phoneRatio.rh
    const maxW = mapSize.w * 0.92
    const maxH = mapSize.h * 0.92
    if (maxW <= 0 || maxH <= 0) return { w: 0, h: 0 }
    let h = maxH
    let w = h * ratio
    if (w > maxW) {
      w = maxW
      h = w / ratio
    }
    return { w, h }
  })

  // 手機視角模擬：Cesium 預設 60° 視角綁在畫面「較長邊」——桌機（橫式）綁水平、
  // 手機（直式）綁垂直，因此同一組鏡頭參數在手機上看到的垂直範圍比桌機廣得多，
  // 只靠一個比例框無法反映。這裡反推桌機當下應設的 fov，讓構圖框框住的內容
  // 恰好等於手機實際畫面（關閉或離開時還原）。
  $effect(() => {
    const v = result.viewer
    const fh = phoneBox.h
    const vw = mapSize.w
    const vh = mapSize.h
    if (!v || !phoneFrameShow || !phoneSimFov || fh <= 0 || vh <= 0) return
    const frustum = v.camera.frustum as Cesium.PerspectiveFrustum
    if (typeof frustum.fov !== 'number') return
    const saved = frustum.fov
    const PHONE_VFOV = Math.PI / 3 // 手機直式的垂直視角（Cesium 預設 60°）
    const tanHalfV = Math.tan(PHONE_VFOV / 2) * (vh / fh)
    const aspect = vw / vh
    frustum.fov =
      aspect > 1 ? 2 * Math.atan(tanHalfV * aspect) : 2 * Math.atan(tanHalfV)
    requestRender()
    return () => {
      if (!v.isDestroyed()) {
        frustum.fov = saved
        requestRender()
      }
    }
  })

  // ---- 指北繪製（預覽疊層與輸出合成共用同一支）----
  let lumCanvas: HTMLCanvasElement | undefined
  function colorLuminance(css: string): number {
    try {
      if (!lumCanvas) lumCanvas = document.createElement('canvas')
      const c = lumCanvas.getContext('2d')!
      c.fillStyle = '#000000'
      c.fillStyle = css // css 無效時維持黑色
      c.fillRect(0, 0, 1, 1)
      const [r, g, b] = c.getImageData(0, 0, 1, 1).data
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    } catch {
      return 1
    }
  }

  function resolveOutline(): string | null {
    if (compassOutline === 'none') return null
    if (compassOutline === 'custom') return compassOutlineColor
    // 自動對比：主色偏亮配深描邊、偏暗配淺描邊
    return colorLuminance(compassColor) > 0.6
      ? 'rgba(0,0,0,0.65)'
      : 'rgba(255,255,255,0.9)'
  }

  function compassCenter(
    corner: string,
    fx: number,
    fy: number,
    fw: number,
    fh: number,
    margin: number,
  ) {
    const right = fx + fw - margin
    const left = fx + margin
    const top = fy + margin
    const bottom = fy + fh - margin
    switch (corner) {
      case 'top-left':
        return { cx: left, cy: top }
      case 'bottom-right':
        return { cx: right, cy: bottom }
      case 'bottom-left':
        return { cx: left, cy: bottom }
      default:
        return { cx: right, cy: top } // top-right
    }
  }

  function drawCompass(
    ctx: CanvasRenderingContext2D,
    o: {
      cx: number
      cy: number
      size: number
      heading: number
      mainColor: string
      outline: string | null
      plate: boolean
    },
  ) {
    const { cx, cy, size: s, heading, mainColor, outline, plate } = o
    ctx.save()
    if (plate) {
      ctx.beginPath()
      ctx.arc(cx, cy, s * 1.45, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(0,0,0,0.35)'
      ctx.fill()
    }

    // 字母 N 主導：小方位標繞著 N 旋轉、指向螢幕上的正北
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(-heading)
    const d = s * 0.66
    ctx.beginPath()
    ctx.moveTo(0, -d - s * 0.34)
    ctx.lineTo(s * 0.2, -d)
    ctx.lineTo(-s * 0.2, -d)
    ctx.closePath()
    if (outline) {
      ctx.lineJoin = 'round'
      ctx.lineWidth = Math.max(1, s * 0.06)
      ctx.strokeStyle = outline
      ctx.stroke()
    }
    ctx.fillStyle = mainColor
    ctx.fill()
    ctx.restore()

    // 「N」為主角，恆保持正立、置中
    ctx.font = `bold ${s * 1.05}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    if (outline) {
      ctx.lineJoin = 'round'
      ctx.lineWidth = Math.max(1, s * 0.14)
      ctx.strokeStyle = outline
      ctx.strokeText('N', cx, cy)
    }
    ctx.fillStyle = mainColor
    ctx.fillText('N', cx, cy)
    ctx.restore()
  }

  // 預覽疊層：把指北畫在覆蓋地圖的 2D canvas 上，位置相對「構圖框」。
  $effect(() => {
    const cv = overlayCanvas
    if (!cv) return
    // 追蹤這些反應式輸入 → 任何改變都重畫
    const show = compassShow
    const heading = headingRad
    const corner = compassCorner
    const scale = compassScale
    const main = compassColor
    const outlineMode = compassOutline
    const outlineCustom = compassOutlineColor
    const plate = compassPlate
    const fw = frameBox.w
    const fh = frameBox.h
    const vw = mapSize.w
    const vh = mapSize.h
    const isCapturing = capturing
    void outlineMode
    void outlineCustom

    const dpr = window.devicePixelRatio || 1
    cv.width = Math.max(1, Math.round(vw * dpr))
    cv.height = Math.max(1, Math.round(vh * dpr))
    cv.style.width = `${vw}px`
    cv.style.height = `${vh}px`
    const ctx = cv.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, vw, vh)

    if (!show || isCapturing || fw <= 0) return
    const s = scale * Math.min(fw, fh)
    const margin = s * 1.6
    const fx = (vw - fw) / 2
    const fy = (vh - fh) / 2
    const { cx, cy } = compassCenter(corner, fx, fy, fw, fh, margin)
    drawCompass(ctx, {
      cx,
      cy,
      size: s,
      heading,
      mainColor: main,
      outline: resolveOutline(),
      plate,
    })
  })

  // ---- 鏡頭工具 ----
  function turnNorth() {
    result.viewer?.camera.setView({ orientation: { heading: 0 } })
    requestRender()
  }
  function flyHome() {
    result.viewer?.camera.flyHome(0)
  }
  function copyCamera() {
    if (!result.viewer) return
    position = result.viewer.camera.position.toString()
    perspective = `${result.viewer.camera.heading};${result.viewer.camera.pitch};${result.viewer.camera.roll}`
    navigator.clipboard.writeText(cameraString)
  }
  function applyPastedCamera() {
    if (!result.viewer || !pasteInput.trim()) return
    try {
      const { position: pos, orientation } = parseCamera(pasteInput.trim())
      result.viewer.camera.setView({
        destination: Cesium.Cartesian3.fromArray([pos.x, pos.y, pos.z]),
        orientation: {
          heading: orientation.heading,
          pitch: orientation.pitch,
          roll: orientation.roll,
        },
      })
      pasteError = ''
      requestRender()
    } catch {
      pasteError = '參數格式錯誤，請確認格式為 (x, y, z)|heading;pitch;roll'
    }
  }

  // ---- 匯出圖片 ----
  // 把 toDataURL 的 base64 轉成位元組陣列。
  function dataUrlToBytes(dataUrl: string): Uint8Array {
    const bin = atob(dataUrl.split(',')[1])
    const bytes = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
    return bytes
  }

  const CRC_TABLE = (() => {
    const t = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      t[n] = c >>> 0
    }
    return t
  })()

  function crc32(bytes: Uint8Array, start: number, end: number): number {
    let c = 0xffffffff
    for (let i = start; i < end; i++)
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }

  // 在 PNG 檔案裡插入 pHYs 區塊，寫入 DPI（像素/公尺）。
  function pngWithDpi(bytes: Uint8Array, dpi: number): Uint8Array {
    const ppm = Math.round(dpi / 0.0254)
    const chunk = new Uint8Array(4 + 4 + 9 + 4)
    const dv = new DataView(chunk.buffer)
    dv.setUint32(0, 9)
    chunk.set([0x70, 0x48, 0x59, 0x73], 4) // 'pHYs'
    dv.setUint32(8, ppm) // X
    dv.setUint32(12, ppm) // Y
    chunk[16] = 1 // 單位＝公尺
    dv.setUint32(17, crc32(chunk, 4, 17))
    // 簽章(8) + IHDR chunk(len4+type4+data13+crc4=25) → 插在 offset 33
    const insertAt = 33
    const out = new Uint8Array(bytes.length + chunk.length)
    out.set(bytes.subarray(0, insertAt), 0)
    out.set(chunk, insertAt)
    out.set(bytes.subarray(insertAt), insertAt + chunk.length)
    return out
  }

  // 修改 JPEG 的 JFIF APP0 density 欄位，寫入 DPI。
  function jpegWithDpi(bytes: Uint8Array, dpi: number): Uint8Array {
    for (let i = 2; i < bytes.length - 1; i++) {
      if (bytes[i] === 0xff && bytes[i + 1] === 0xe0) {
        const id = i + 4 // "JFIF\0"
        if (
          bytes[id] === 0x4a &&
          bytes[id + 1] === 0x46 &&
          bytes[id + 2] === 0x49 &&
          bytes[id + 3] === 0x46
        ) {
          const u = id + 7 // 5(JFIF\0) + 2(version)
          bytes[u] = 1 // 單位＝每吋
          bytes[u + 1] = (dpi >> 8) & 0xff
          bytes[u + 2] = dpi & 0xff
          bytes[u + 3] = (dpi >> 8) & 0xff
          bytes[u + 4] = dpi & 0xff
        }
        break
      }
    }
    return bytes
  }

  function applyDpi(dataUrl: string, dpi: number, isJpg: boolean): Uint8Array {
    const bytes = dataUrlToBytes(dataUrl)
    if (!Number.isFinite(dpi) || dpi <= 0) return bytes
    return isJpg ? jpegWithDpi(bytes, dpi) : pngWithDpi(bytes, dpi)
  }

  function waitForTilesLoaded(v: Cesium.Viewer, timeout = 20000): Promise<void> {
    return new Promise((resolve) => {
      const scene = v.scene
      const start = performance.now()
      const check = () => {
        if (v.isDestroyed()) return resolve()
        scene.render()
        if (scene.globe.tilesLoaded || performance.now() - start > timeout) {
          resolve()
          return
        }
        requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    })
  }

  async function exportImage() {
    const v = result.viewer
    const el = mapElement
    if (!v || !el || capturing) return

    const w = Math.max(1, Math.round(exportWidth))
    const h = Math.max(1, Math.round(exportHeight))

    capturing = true

    // 備份目前設定
    const prevWidth = el.style.width
    const prevHeight = el.style.height
    const prevPosition = el.style.position
    const prevUseBrowserRes = v.useBrowserRecommendedResolution
    const prevResScale = v.resolutionScale

    // 計算輸出的視角（fov）：讓輸出畫面剛好等於「構圖框」框住的範圍。
    // Cesium 的 frustum.fov 是綁在畫面較長邊，改變長寬比會使同一角度在水平／垂直
    // 之間切換、導致輸出比構圖框看到的更廣。這裡依「構圖框佔畫面高度的比例」與
    // 螢幕當下的垂直視角，反推輸出長寬比下應設定的 fov，確保所見即所得。
    const frustum = v.camera.frustum as Cesium.PerspectiveFrustum
    const mapH = el.clientHeight
    const frameH = frameBox.h
    const canAdjustFov =
      typeof frustum.fov === 'number' &&
      typeof frustum.fovy === 'number' &&
      mapH > 0 &&
      frameH > 0
    const savedFov = canAdjustFov ? frustum.fov : 0
    let targetFov = 0
    if (canAdjustFov) {
      const tanHalfFrame = (frameH / mapH) * Math.tan(frustum.fovy / 2)
      const aspectE = w / h
      targetFov =
        aspectE <= 1
          ? 2 * Math.atan(tanHalfFrame)
          : 2 * Math.atan(tanHalfFrame * aspectE)
    }

    // 讓繪圖緩衝區精確等於目標像素：忽略 devicePixelRatio、resolutionScale = 1
    v.useBrowserRecommendedResolution = true
    v.resolutionScale = 1

    el.style.position = 'fixed'
    el.style.width = `${w}px`
    el.style.height = `${h}px`
    v.resize()
    if (canAdjustFov) frustum.fov = targetFov

    try {
      await waitForTilesLoaded(v)
      v.scene.render()
      const isJpg = exportFormat === 'jpg'
      const mime = isJpg ? 'image/jpeg' : 'image/png'

      // 把地圖畫面 + 指北合成到輸出點陣圖（指北才會進到下載的圖裡）
      const out = document.createElement('canvas')
      out.width = w
      out.height = h
      const octx = out.getContext('2d')!
      if (isJpg) {
        octx.fillStyle = '#000000'
        octx.fillRect(0, 0, w, h)
      }
      octx.drawImage(v.scene.canvas, 0, 0, w, h)
      if (compassShow) {
        const s = compassScale * Math.min(w, h)
        const margin = s * 1.6
        const { cx, cy } = compassCenter(compassCorner, 0, 0, w, h, margin)
        drawCompass(octx, {
          cx,
          cy,
          size: s,
          heading: v.camera.heading,
          mainColor: compassColor,
          outline: resolveOutline(),
          plate: compassPlate,
        })
      }
      const dataUrl = out.toDataURL(mime, 0.95)

      // 寫入使用者指定的 DPI（像素不變，只改列印用的中繼資料）
      const bytes = applyDpi(dataUrl, exportDpi, isJpg)
      const blob = new Blob([bytes as BlobPart], { type: mime })
      const objUrl = URL.createObjectURL(blob)

      const a = document.createElement('a')
      a.href = objUrl
      a.download = `terrain-${w}x${h}-${exportDpi}dpi.${exportFormat}`
      a.click()
      setTimeout(() => URL.revokeObjectURL(objUrl), 1000)
    } catch (e) {
      console.error('Export failed', e)
    } finally {
      // 還原
      if (canAdjustFov) frustum.fov = savedFov
      el.style.width = prevWidth
      el.style.height = prevHeight
      el.style.position = prevPosition
      v.useBrowserRecommendedResolution = prevUseBrowserRes
      v.resolutionScale = prevResScale
      v.resize()
      requestRender()
      capturing = false
    }
  }
</script>

<div
  bind:this={mapElement}
  id={containerId}
  class="map"
  class:placing={placingMarker}
></div>

<!-- 指北疊層（預覽用；輸出時由 exportImage 另行合成）-->
<canvas bind:this={overlayCanvas} class="compass-overlay"></canvas>

<!-- 構圖框：框內為最終輸出範圍，框外壓暗 -->
{#if !capturing && showFrame && frameBox.w > 0}
  <div class="frame-overlay">
    <div
      class="frame"
      style:width={`${frameBox.w}px`}
      style:height={`${frameBox.h}px`}
    >
      <span class="frame-label"
        >{exportWidth} × {exportHeight}（{(exportWidth / exportHeight).toFixed(
          2,
        )}）</span
      >
    </div>
  </div>
{/if}

<!-- 手機構圖框：框內≈讀者手機直式畫面可見範圍，輔助調整 cameraMobile -->
{#if !capturing && phoneFrameShow && phoneBox.w > 0}
  <div class="phone-frame-overlay">
    <div
      class="phone-frame"
      style:width={`${phoneBox.w}px`}
      style:height={`${phoneBox.h}px`}
    >
      <span class="phone-frame-label"
        >手機構圖框 {phoneRatio.label}{phoneSimFov ? '・已模擬手機視角' : ''}</span
      >
      {#if phoneShowCardZone}
        <!-- 讀者頁 ScrollerBase threshold=0.57：卡片文字自框高 57% 處進場、隨捲動上移 -->
        <div class="phone-card-zone">
          <span>卡片文字進場區（隨捲動上移）</span>
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if capturing}
  <div class="capture-mask">產生圖片中，請稍候…</div>
{/if}

<div class="info">
  <h1>設計出圖模式</h1>
  <p>按住 Control 可拖動視角</p>

  <!-- 1. 底圖 -->
  <section>
    <h2>底圖</h2>
    <select bind:value={basemapId}>
      {#each BASEMAPS as bm}
        <option value={bm.id}>{bm.label}</option>
      {/each}
    </select>
    <label class="row"
      >亮度 <input
        type="range"
        min="0"
        max="2"
        step="0.05"
        bind:value={brightness}
      /><span class="val">{brightness.toFixed(2)}</span></label
    >
    <label class="row"
      >對比 <input
        type="range"
        min="0"
        max="3"
        step="0.05"
        bind:value={contrast}
      /><span class="val">{contrast.toFixed(2)}</span></label
    >
    <label class="row"
      >透明度 <input
        type="range"
        min="0"
        max="1"
        step="0.05"
        bind:value={baseAlpha}
      /><span class="val">{baseAlpha.toFixed(2)}</span></label
    >
    <label class="row"
      >飽和度 <input
        type="range"
        min="0"
        max="3"
        step="0.05"
        bind:value={baseSaturation}
      /><span class="val">{baseSaturation.toFixed(2)}</span></label
    >
    <label class="row"
      >gamma <input
        type="range"
        min="0.1"
        max="3"
        step="0.05"
        bind:value={baseGamma}
      /><span class="val">{baseGamma.toFixed(2)}</span></label
    >
    <label class="row"
      >色相 <input
        type="range"
        min="-180"
        max="180"
        step="5"
        bind:value={baseHueDeg}
      /><span class="val">{baseHueDeg}°</span></label
    >
  </section>

  <!-- 光照 -->
  <section>
    <h2>光照</h2>
    <label class="chk"
      ><input type="checkbox" bind:checked={sceneLighting} />地形光照</label
    >
    <div class="light-body" class:disabled={!sceneLighting}>
      <label class="row"
        >方位角 <input
          type="range"
          min="0"
          max="360"
          step="5"
          bind:value={lightAzimuth}
        /><span class="val">{lightAzimuth}°</span></label
      >
      <label class="row"
        >仰角 <input
          type="range"
          min="0"
          max="90"
          step="1"
          bind:value={lightElevation}
        /><span class="val">{lightElevation}°</span></label
      >
      <label class="row"
        >強度 <input
          type="range"
          min="0.3"
          max="2.5"
          step="0.1"
          bind:value={lightStrength}
        /><span class="val">{lightStrength.toFixed(1)}</span></label
      >
      <label class="row">光色 <input type="text" bind:value={lightColor} /></label>
    </div>
    <div class="row">
      <button
        onclick={() =>
          copyToDoc(
            'lighting',
            serializeLighting({
              enabled: sceneLighting,
              azimuth: lightAzimuth,
              elevation: lightElevation,
              strength: lightStrength,
              color: lightColor,
            }),
          )}
        >{copiedKey === 'lighting' ? '已複製 ✓' : '複製光照設定回文件'}</button
      >
    </div>
    <details class="adv">
      <summary>場景元素</summary>
      <div class="adv-body">
        <label class="chk"><input type="checkbox" bind:checked={sceneSun} />太陽本體</label>
        <label class="chk"><input type="checkbox" bind:checked={sceneSkyAtmosphere} />天際大氣</label>
        <label class="chk"><input type="checkbox" bind:checked={sceneGroundAtmosphere} />地表大氣</label>
        <label class="chk"><input type="checkbox" bind:checked={sceneFog} />霧</label>
        <label class="chk"><input type="checkbox" bind:checked={sceneSkyBox} />星空</label>
        <label class="chk"><input type="checkbox" bind:checked={sceneMoon} />月亮</label>
      </div>
    </details>
  </section>

  <!-- 2. 鏡頭 -->
  <section>
    <h2>鏡頭</h2>
    <label class="row">
      卡片
      <select bind:value={selectedCardIndex}>
        <option value={-1}>（未選擇，僅全域）</option>
        {#each content?.cards ?? [] as card, i}
          <option value={i}>{card.title || card.name || `卡片 ${i + 1}`}</option>
        {/each}
      </select>
    </label>
    <label class="chk"
      ><input
        type="checkbox"
        bind:checked={cardMobileView}
      />使用手機鏡位（cameraMobile）</label
    >
    <label class="chk"
      ><input
        type="checkbox"
        bind:checked={phoneFrameShow}
      />手機構圖框（輔助調整手機鏡位）</label
    >
    {#if phoneFrameShow}
      <label class="row sub"
        >比例
        <select bind:value={phoneRatioId}>
          {#each PHONE_RATIOS as p}
            <option value={p.id}>{p.label}</option>
          {/each}
        </select></label
      >
      <label class="chk sub"
        ><input type="checkbox" bind:checked={phoneSimFov} />模擬手機視角（框內＝手機實際範圍）</label
      >
      <label class="chk sub"
        ><input type="checkbox" bind:checked={phoneShowCardZone} />顯示卡片文字進場區</label
      >
      <p class="muted">
        調好後按「複製鏡頭參數」，貼回文件卡片的 cameraMobile 欄位。
      </p>
    {/if}
    <div class="camera-control">
      <button onclick={turnNorth}>轉回正北</button>
      <button onclick={() => result.toStart?.()}>回敘事起點</button>
      <button onclick={flyHome}>回全景</button>
    </div>
    <textarea disabled>{cameraString}</textarea>
    <button onclick={copyCamera}>複製鏡頭參數</button>
    <textarea
      bind:value={pasteInput}
      placeholder="貼上鏡頭參數：(x, y, z)|heading;pitch;roll"
    ></textarea>
    <div class="row">
      <button onclick={applyPastedCamera}>套用</button>
      {#if pasteError}<span class="error">{pasteError}</span>{/if}
    </div>
  </section>

  <!-- 3. 全域圖磚（可收合） -->
  <details class="group" open>
    <summary>全域圖磚 ({content?.tiles?.length ?? 0})</summary>
    <div class="group-body">
      {#if content?.tiles?.length}
        {#each content.tiles as tile, i}
          <div class="item">
            <label class="chk">
              <input type="checkbox" bind:checked={tileVisible[i]} />
              <span class="ellipsis" title={tile}>{tile}</span>
            </label>
            <label class="row sub"
              >透明度 <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                bind:value={tileAlpha[i]}
                disabled={!tileVisible[i]}
              /></label
            >
            {#if recolorUI[i]}
              <!-- recolor 圖磚即時調色:改參數即重建圖層,定稿後複製字串回文件 -->
              <div class="style-grid" class:disabled={!tileVisible[i]}>
                <label>低處色<input type="color" bind:value={recolorUI[i].low} onchange={() => applyRecolorLive(i)} /></label>
                <label>高處色<input type="color" bind:value={recolorUI[i].high} onchange={() => applyRecolorLive(i)} /></label>
                <label>過渡海拔<input type="number" step="50" bind:value={recolorUI[i].pivot} onchange={() => applyRecolorLive(i)} /></label>
                <label>帶寬<input type="number" step="10" bind:value={recolorUI[i].span} onchange={() => applyRecolorLive(i)} /></label>
                <label class="chk sub"><input type="checkbox" bind:checked={recolorUI[i].contours} onchange={() => applyRecolorLive(i)} />等高線</label>
                <label>間距<input type="number" step="50" bind:value={recolorUI[i].interval} onchange={() => applyRecolorLive(i)} /></label>
              </div>
              <div class="row sub">
                <button onclick={() => copyToDoc(`tile-${i}`, buildRecolorString(recolorUI[i]))}
                  >{copiedKey === `tile-${i}` ? '已複製 ✓' : '複製設定回文件'}</button
                >
              </div>
            {/if}
            <details class="adv">
              <summary>進階</summary>
              <div class="adv-body" class:disabled={!tileVisible[i]}>
                <label class="row sub">亮度 <input type="range" min="0" max="2" step="0.05" bind:value={tileBrightness[i]} /><span class="val">{(tileBrightness[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">對比 <input type="range" min="0" max="3" step="0.05" bind:value={tileContrast[i]} /><span class="val">{(tileContrast[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">飽和度 <input type="range" min="0" max="3" step="0.05" bind:value={tileSaturation[i]} /><span class="val">{(tileSaturation[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">gamma <input type="range" min="0.1" max="3" step="0.05" bind:value={tileGamma[i]} /><span class="val">{(tileGamma[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">色相 <input type="range" min="-180" max="180" step="5" bind:value={tileHueDeg[i]} /><span class="val">{tileHueDeg[i] ?? 0}°</span></label>
              </div>
            </details>
          </div>
        {/each}
      {:else}
        <p class="muted">此文件沒有全域圖磚</p>
      {/if}
    </div>
  </details>

  <!-- 4. 全域向量（可收合） -->
  <details class="group" open>
    <summary>全域向量 ({content?.vectors?.length ?? 0})</summary>
    <div class="group-body">
      {#if content?.vectors?.length}
        {#each content.vectors as vec, i}
          <div class="item">
            <label class="chk">
              <input type="checkbox" bind:checked={vecVisible[i]} />
              <span class="ellipsis" title={vec.url}>{fileName(vec.url)}</span>
            </label>
            {#if vecStyle[i]}
              <div class="style-grid" class:disabled={!vecVisible[i]}>
                <label>線色<input type="text" bind:value={vecStyle[i].stroke} /></label>
                <label>線寬<input type="number" min="0" step="0.5" bind:value={vecStyle[i].strokeWidth} /></label>
                <label>填色<input type="text" bind:value={vecStyle[i].fill} /></label>
                <label class="chk sub"><input type="checkbox" bind:checked={vecStyle[i].clampToGround} />貼地</label>
              </div>
              <div class="row sub">
                <button onclick={() => copyToDoc(`vec-${i}`, serializeVector(mergedVector(vec, i)))}
                  >{copiedKey === `vec-${i}` ? '已複製 ✓' : '複製設定回文件'}</button
                >
              </div>
            {/if}
          </div>
        {/each}
        <div class="row">
          <button
            onclick={() =>
              copyToDoc(
                'vec-all',
                wrapBlock(
                  'vectors',
                  (content?.vectors ?? []).map((v2, j) => serializeVector(mergedVector(v2, j))),
                ),
              )}
            >{copiedKey === 'vec-all' ? '已複製 ✓' : '複製全部為 [vectors] 區塊'}</button
          >
        </div>
      {:else}
        <p class="muted">此文件沒有全域向量</p>
      {/if}
    </div>
  </details>

  <!-- 5. 全域標記（可收合） -->
  <details class="group" open>
    <summary>全域標記 ({content?.globalMarkers?.length ?? 0})</summary>
    <div class="group-body">
      {#if content?.globalMarkers?.length}
        {#each content.globalMarkers as m, i}
          <label class="chk">
            <input type="checkbox" bind:checked={markerVisible[i]} />
            <span class="ellipsis">{(m.label ?? '').replace(/\\n/g, ' ') || `標記 ${i + 1}`}</span>
            <button
              class="icon-btn"
              title="複製此標記設定(可作新標記範本)"
              onclick={() => copyToDoc(`gm-${i}`, serializeMarker(m))}
              >{copiedKey === `gm-${i}` ? '✓' : '⧉'}</button
            >
          </label>
        {/each}
      {:else}
        <p class="muted">此文件沒有全域標記</p>
      {/if}
    </div>
  </details>

  <!-- 6. 卡片圖層（僅顯示目前選定卡片的資源，可收合） -->
  <details class="group" open>
    <summary
      >卡片圖層{selectedCard
        ? `：${selectedCard.title || selectedCard.name}`
        : ''}</summary
    >
    <div class="group-body">
      {#if !selectedCard}
        <p class="muted">請先在「鏡頭」選擇卡片</p>
      {:else}
        {#each cardTiles(selectedCard) as tile, i}
          <div class="item">
            <label class="chk">
              <input type="checkbox" bind:checked={cardTileVisible[i]} />
              <span class="ellipsis" title={tile}>圖磚 {i + 1}：{tile}</span>
            </label>
            <label class="row sub"
              >透明度 <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                bind:value={cardTileAlpha[i]}
                disabled={!cardTileVisible[i]}
              /></label
            >
            <details class="adv">
              <summary>進階</summary>
              <div class="adv-body" class:disabled={!cardTileVisible[i]}>
                <label class="row sub">亮度 <input type="range" min="0" max="2" step="0.05" bind:value={cardTileBrightness[i]} /><span class="val">{(cardTileBrightness[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">對比 <input type="range" min="0" max="3" step="0.05" bind:value={cardTileContrast[i]} /><span class="val">{(cardTileContrast[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">飽和度 <input type="range" min="0" max="3" step="0.05" bind:value={cardTileSaturation[i]} /><span class="val">{(cardTileSaturation[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">gamma <input type="range" min="0.1" max="3" step="0.05" bind:value={cardTileGamma[i]} /><span class="val">{(cardTileGamma[i] ?? 1).toFixed(2)}</span></label>
                <label class="row sub">色相 <input type="range" min="-180" max="180" step="5" bind:value={cardTileHueDeg[i]} /><span class="val">{cardTileHueDeg[i] ?? 0}°</span></label>
              </div>
            </details>
          </div>
        {/each}

        {#each selectedCard.vectors ?? [] as vec, i}
          <div class="item">
            <label class="chk">
              <input type="checkbox" bind:checked={cardVecVisible[i]} />
              <span class="ellipsis" title={vec.url}>{fileName(vec.url)}</span>
            </label>
            {#if cardVecStyle[i]}
              <div class="style-grid" class:disabled={!cardVecVisible[i]}>
                <label>線色<input type="text" bind:value={cardVecStyle[i].stroke} /></label>
                <label>線寬<input type="number" min="0" step="0.5" bind:value={cardVecStyle[i].strokeWidth} /></label>
                <label>填色<input type="text" bind:value={cardVecStyle[i].fill} /></label>
                <label class="chk sub"><input type="checkbox" bind:checked={cardVecStyle[i].clampToGround} />貼地</label>
              </div>
            {/if}
          </div>
        {/each}

        {#each selectedCard.markers ?? [] as m, i}
          <label class="chk">
            <input type="checkbox" bind:checked={cardMarkerVisible[i]} />
            <span class="ellipsis"
              >{(m.label ?? '').replace(/\\n/g, ' ') || `標記 ${i + 1}`}</span
            >
          </label>
        {/each}

        {#if !cardTiles(selectedCard).length && !selectedCard.vectors?.length && !selectedCard.markers?.length}
          <p class="muted">此卡片沒有專屬圖層</p>
        {/if}
      {/if}
    </div>
  </details>

  <!-- 7. 設計標記（設計頁自建、僅供出圖）-->
  <details class="group" open>
    <summary>設計標記 ({designMarkers.length})</summary>
    <div class="group-body">
      <div class="row">
        <button
          class:active={placingMarker}
          onclick={() => (placingMarker = !placingMarker)}
          >{placingMarker ? '點地圖放置…（再按取消）' : '＋ 新增文字標記'}</button
        >
      </div>
      {#if placingMarker}
        <p class="muted">在地圖上點一下即可放置；標記可再拖曳移動。</p>
      {/if}
      {#each designMarkers as m (m.id)}
        <div class="item">
          <label class="chk">
            <input type="checkbox" bind:checked={m.visible} />
            <input
              type="text"
              bind:value={m.label}
              placeholder="標記文字"
              style="flex:1"
            />
            <button
              class="icon-btn"
              title="刪除"
              onclick={() => deleteDesignMarker(m.id)}>✕</button
            >
          </label>
          <div class="style-grid">
            <label
              >樣式<select bind:value={m.markerStyle}>
                <option value="default">方框</option>
                <option value="pin">大頭針</option>
              </select></label
            >
            <label>字級<input type="text" bind:value={m.size} /></label>
            <label>文字色<input type="text" bind:value={m.color} /></label>
            <label>底色<input type="text" bind:value={m.bgColor} /></label>
            <label>經度<input type="text" bind:value={m.x} /></label>
            <label>緯度<input type="text" bind:value={m.y} /></label>
          </div>
          <div class="row sub">
            <button onclick={() => copyToDoc(`dm-${m.id}`, serializeMarker(m))}
              >{copiedKey === `dm-${m.id}` ? '已複製 ✓' : '複製設定回文件'}</button
            >
          </div>
        </div>
      {/each}
      {#if designMarkers.length}
        <div class="row">
          <button
            onclick={() =>
              copyToDoc(
                'dm-all',
                wrapBlock('globalMarkers', designMarkers.map(serializeMarker)),
              )}
            >{copiedKey === 'dm-all' ? '已複製 ✓' : '複製全部為 [globalMarkers] 區塊'}</button
          >
        </div>
      {/if}
      {#if designMarkers.length === 0 && !placingMarker}
        <p class="muted">按「新增文字標記」後點地圖放置。</p>
      {/if}
    </div>
  </details>

  <!-- 8. 指北 -->
  <section>
    <h2>指北</h2>
    <label class="chk"
      ><input type="checkbox" bind:checked={compassShow} />顯示指北</label
    >
    <label class="row"
      >角落
      <select bind:value={compassCorner} disabled={!compassShow}>
        <option value="top-right">右上</option>
        <option value="top-left">左上</option>
        <option value="bottom-right">右下</option>
        <option value="bottom-left">左下</option>
      </select></label
    >
    <label class="row"
      >大小 <input
        type="range"
        min="0.04"
        max="0.16"
        step="0.005"
        bind:value={compassScale}
        disabled={!compassShow}
      /><span class="val">{Math.round(compassScale * 100)}%</span></label
    >
    <label class="row"
      >主色 <input
        type="text"
        bind:value={compassColor}
        disabled={!compassShow}
      /></label
    >
    <label class="row"
      >描邊
      <select bind:value={compassOutline} disabled={!compassShow}>
        <option value="auto">自動對比</option>
        <option value="none">無</option>
        <option value="custom">自訂</option>
      </select></label
    >
    {#if compassOutline === 'custom'}
      <label class="row"
        >描邊色 <input
          type="text"
          bind:value={compassOutlineColor}
          disabled={!compassShow}
        /></label
      >
    {/if}
    <label class="chk"
      ><input
        type="checkbox"
        bind:checked={compassPlate}
        disabled={!compassShow}
      />加半透明底盤</label
    >
  </section>

  <!-- 8. 輸出 -->
  <section>
    <h2>輸出圖片</h2>
    <div class="camera-control">
      <button onclick={() => applyRatio(1, 1)}>1:1</button>
      <button onclick={() => applyRatio(9, 16)}>9:16</button>
      <button onclick={() => applyRatio(16, 9)}>16:9</button>
    </div>
    <label class="chk"
      ><input type="checkbox" bind:checked={showFrame} />顯示構圖框</label
    >
    <div class="row">
      <label>寬<input type="number" min="1" bind:value={exportWidth} /></label>
      <label>高<input type="number" min="1" bind:value={exportHeight} /></label>
    </div>
    <div class="row">
      <label>DPI<input type="number" min="1" step="1" bind:value={exportDpi} /></label>
      <label class="chk"><input type="radio" value="png" bind:group={exportFormat} />PNG</label>
      <label class="chk"><input type="radio" value="jpg" bind:group={exportFormat} />JPG</label>
    </div>
    <div class="row">
      <span class="status" class:ready={tilesReady}
        >{tilesReady ? '圖磚已載入，可輸出' : '圖磚載入中…'}</span
      >
    </div>
    <button class="export-btn" onclick={exportImage} disabled={capturing}
      >{capturing ? '產生中…' : '下載圖片'}</button
    >
    <p class="muted">
      輸出僅含地圖畫面；標題／Logo／出處請於設計工具另行合成。DPI 只影響列印尺寸，清晰度請調整寬／高。
    </p>
  </section>
</div>

<style>
  .map {
    width: 100vw;
    height: 100vh;
  }

  .compass-overlay {
    position: fixed;
    inset: 0;
    pointer-events: none;
    z-index: 6;
  }

  .frame-overlay {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    z-index: 5;
  }

  .frame {
    position: relative;
    border: 1px solid rgba(255, 255, 255, 0.9);
    box-shadow: 0 0 0 100vmax rgba(0, 0, 0, 0.45);
    box-sizing: border-box;
  }

  .frame-label {
    position: absolute;
    top: 4px;
    left: 4px;
    background: rgba(0, 0, 0, 0.6);
    color: #fff !important;
    font-size: 0.6rem;
    padding: 2px 6px;
    border-radius: 2px;
  }

  .phone-frame-overlay {
    position: fixed;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    pointer-events: none;
    z-index: 5;
  }

  .phone-frame {
    position: relative;
    border: 2px dashed rgba(84, 215, 255, 0.95);
    border-radius: 14px;
    box-sizing: border-box;
    overflow: hidden;
  }

  .phone-frame-label {
    position: absolute;
    top: 4px;
    right: 4px;
    background: rgba(0, 90, 120, 0.75);
    color: #fff !important;
    font-size: 0.6rem;
    padding: 2px 6px;
    border-radius: 2px;
  }

  .phone-card-zone {
    position: absolute;
    left: 0;
    right: 0;
    top: 57%;
    bottom: 0;
    background: rgba(84, 215, 255, 0.12);
    border-top: 1px dashed rgba(84, 215, 255, 0.8);
    display: flex;
    align-items: flex-start;
    justify-content: center;
  }

  .phone-card-zone span {
    font-size: 0.6rem;
    color: rgba(255, 255, 255, 0.85) !important;
    background: rgba(0, 0, 0, 0.45);
    padding: 1px 6px;
    margin-top: 3px;
    border-radius: 2px;
  }

  .capture-mask {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background: rgba(0, 0, 0, 0.85);
    color: #fff !important;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.2rem;
  }

  .info {
    position: absolute;
    top: 10px;
    left: 10px;
    max-height: calc(100vh - 20px);
    overflow-y: auto;
    background: rgba(0, 0, 0, 0.65);
    padding: 12px 16px;
    font-size: 0.8rem;
    color: white;
    display: flex;
    flex-direction: column;
    gap: 12px;
    width: 280px;
    z-index: 10;
  }

  .info * {
    color: white;
  }

  .info h1 {
    font-weight: bold;
    font-size: 1.1rem;
  }

  .info h2 {
    font-weight: bold;
    font-size: 0.9rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.2);
    padding-bottom: 3px;
    margin-bottom: 6px;
  }

  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  /* 可收合的清單區塊（全域圖磚／向量／標記） */
  details.group > summary {
    cursor: pointer;
    font-weight: bold;
    font-size: 0.9rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.2);
    padding-bottom: 3px;
    margin-bottom: 6px;
    user-select: none;
    list-style-position: inside;
  }

  details.group > summary::marker {
    color: rgba(255, 255, 255, 0.7);
  }

  details.group > summary:hover {
    color: #fff;
  }

  .group-body {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  /* 圖磚的「進階」色彩調整（巢狀可收合） */
  details.adv {
    margin-left: 22px;
  }

  details.adv > summary {
    cursor: pointer;
    font-size: 0.7rem;
    opacity: 0.75;
    user-select: none;
    list-style-position: inside;
  }

  details.adv > summary:hover {
    opacity: 1;
  }

  .adv-body {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding-top: 3px;
  }

  .adv-body.disabled {
    opacity: 0.4;
    pointer-events: none;
  }

  .light-body {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .light-body.disabled {
    opacity: 0.4;
    pointer-events: none;
  }

  .row {
    display: flex;
    gap: 8px;
    align-items: center;
    flex-wrap: wrap;
  }

  .row.sub {
    padding-left: 22px;
    font-size: 0.7rem;
  }

  .chk {
    display: flex;
    gap: 6px;
    align-items: center;
    cursor: pointer;
  }

  .chk.sub {
    font-size: 0.7rem;
  }

  .item {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 4px 0;
    border-bottom: 1px dashed rgba(255, 255, 255, 0.12);
  }

  .ellipsis {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 210px;
    font-size: 0.7rem;
  }

  .style-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 4px 8px;
    padding-left: 22px;
    font-size: 0.7rem;
  }

  .style-grid.disabled {
    opacity: 0.4;
    pointer-events: none;
  }

  .style-grid label,
  .row label {
    display: flex;
    gap: 4px;
    align-items: center;
  }

  input[type='text'],
  input[type='number'] {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.25);
    border-radius: 2px;
    color: white;
    padding: 2px 4px;
    width: 100%;
    min-width: 0;
    font-size: 0.7rem;
  }

  input[type='number'] {
    width: 70px;
  }

  select {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.25);
    color: white;
    padding: 3px 4px;
    border-radius: 2px;
    font-size: 0.75rem;
  }

  select option {
    color: #000;
  }

  .val {
    font-size: 0.65rem;
    min-width: 32px;
  }

  textarea {
    resize: none;
    padding: 5px 8px;
    background: transparent;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: 2px;
    width: 100%;
    box-sizing: border-box;
    font-family: monospace;
    font-size: 0.5rem;
    height: 44px;
  }

  button {
    border: 1px solid rgba(255, 255, 255, 0.5);
    border-radius: 2px;
    padding: 4px 8px;
    background: transparent;
    cursor: pointer;
    font-size: 0.75rem;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  button.active {
    background: rgba(255, 255, 255, 0.25);
    border-color: rgba(255, 255, 255, 0.9);
  }

  .icon-btn {
    padding: 2px 6px;
    line-height: 1;
    border-color: rgba(255, 255, 255, 0.25);
  }

  .map.placing {
    cursor: crosshair;
  }

  .export-btn {
    background: rgba(255, 255, 255, 0.15);
    font-weight: bold;
    padding: 6px;
  }

  .camera-control {
    display: flex;
    flex-direction: row;
    gap: 8px;
    flex-wrap: wrap;
  }

  .muted {
    font-size: 0.65rem;
    opacity: 0.6;
  }

  .error {
    color: #ff6b6b !important;
    font-size: 0.6rem;
  }

  .status {
    font-size: 0.65rem;
    color: #ffcc66 !important;
  }

  .status.ready {
    color: #7CFC98 !important;
  }
</style>
