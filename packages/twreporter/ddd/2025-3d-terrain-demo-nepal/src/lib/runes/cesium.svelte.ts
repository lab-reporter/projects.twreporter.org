import * as Cesium from 'cesium'
import { isMobile, parseCamera, vectorEntryToOptions, queryContent, resolveLighting, type Content } from '../content'
import { onMount } from 'svelte'
import { terrainServer } from '../../constants/terrain'
import { source } from '../../constants/imagery'
import type { CreateQueryResult } from '@tanstack/svelte-query'
import { createTileProvider } from '../tiles'

/**
 * Nepal / Himalaya bounding box（本專案報導範圍，約含尼泊爾全境＋西藏南緣、印度北方邦一角）
 * 西 82.51°E / 南 25.45°N / 東 88.52°E / 北 29.74°N
 * （台灣原範圍保留於下方 taiwan，供對照）
 */
export const rectangles = {
  nepal: Cesium.Rectangle.fromDegrees(
    82.51290353143597,
    25.447349715813683,
    88.52372688645792,
    29.741226570267855
  ),
  taiwan: Cesium.Rectangle.fromDegrees(
    120.14837985134528,
    21.897146905114784,
    121.79268072509971,
    25.45679248899884
  ),
}

export const cesiumContainerId = 'cesium-container'

// 由方位角／仰角換算太陽方向（以台灣中心的 ENU 座標為基準），做成平行光。
// direction 為「光行進方向」＝從太陽射向地面，故取太陽方向的反向。
// 讀者頁（cesium.svelte.ts 的光照 effect）與設計頁（CesiumDesign.svelte）共用。
const lightRefPoint = Cesium.Cartesian3.fromDegrees(85.5, 27.6, 0)
const enuToFixed = Cesium.Transforms.eastNorthUpToFixedFrame(lightRefPoint)
export function computeLightDirection(
  azDeg: number,
  elDeg: number,
): Cesium.Cartesian3 {
  const az = Cesium.Math.toRadians(azDeg)
  const el = Cesium.Math.toRadians(elDeg)
  // 指向太陽的 ENU 向量（east=sin(az)、north=cos(az)、up=sin(el)）
  const towardSun = new Cesium.Cartesian3(
    Math.sin(az) * Math.cos(el),
    Math.cos(az) * Math.cos(el),
    Math.sin(el),
  )
  const travel = Cesium.Cartesian3.negate(towardSun, new Cesium.Cartesian3())
  const ecef = Cesium.Matrix4.multiplyByPointAsVector(
    enuToFixed,
    travel,
    new Cesium.Cartesian3(),
  )
  return Cesium.Cartesian3.normalize(ecef, ecef)
}

// 向量樣式後處理：套用虛線材質（實線 vs 虛線，用於區分 de facto 國界與爭議／主張線），
// 並把面狀向量的邊界改畫成可調寬、可虛線的 polyline。
// （面的內建外框 polygon.outlineWidth 在 WebGL 幾乎都被鎖成 1px，故沿邊界另畫線。
//  搭配透明 fill，即成「爭議區只出現外框線」。）
// 讀者頁與設計頁共用同一套視覺規則。
export function applyVectorStyle(
  ds: Cesium.GeoJsonDataSource,
  opts: {
    stroke: string
    strokeWidth: number
    clampToGround: boolean
    dash: number
    dashPattern: number
  },
) {
  const color = Cesium.Color.fromCssColorString(opts.stroke)
  const makeMaterial = () =>
    opts.dash > 0
      ? new Cesium.PolylineDashMaterialProperty({
          color,
          dashLength: opts.dash,
          dashPattern: opts.dashPattern,
        })
      : new Cesium.ColorMaterialProperty(color)

  ds.entities.values.slice().forEach((entity) => {
    if (entity.polyline) {
      entity.polyline.material = makeMaterial()
      entity.polyline.width = new Cesium.ConstantProperty(opts.strokeWidth)
    }
    if (entity.polygon) {
      entity.polygon.outline = new Cesium.ConstantProperty(false)
      if (opts.strokeWidth <= 0) return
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
          width: new Cesium.ConstantProperty(opts.strokeWidth),
          material: makeMaterial(),
          clampToGround: new Cesium.ConstantProperty(opts.clampToGround),
        },
      })
    }
  })
}

// 效能改良：三個 Web Component 實例共用同一個 terrainProvider。
// 同一篇文章嵌入多個 <twreporter-3d-terrain> 時，它們來自同一支 JS module，
// 若各自呼叫 CesiumTerrainProvider.fromUrl()，會重複下載 layer.json、
// 並各自維護一份地形圖磚快取。改用 module 層級的單例 promise 後，
// layer.json 只抓一次，多個 viewer 之間的地形圖磚請求也能共用、去重。
let sharedTerrainProviderPromise:
  | Promise<Cesium.CesiumTerrainProvider>
  | undefined
// 設計出圖頁要做地形光照（hillshade），需要地形頂點法向量。此地形圖磚含
// octvertexnormals，但預設不會請求；帶法向量的版本另存一個 singleton，
// 避免不需光照的閱讀頁多下載法向量資料。
let sharedTerrainProviderNormalsPromise:
  | Promise<Cesium.CesiumTerrainProvider>
  | undefined

function getSharedTerrainProvider(vertexNormals = false) {
  if (vertexNormals) {
    sharedTerrainProviderNormalsPromise ??=
      Cesium.CesiumTerrainProvider.fromUrl(terrainServer, {
        requestVertexNormals: true,
      })
    return sharedTerrainProviderNormalsPromise
  }
  sharedTerrainProviderPromise ??=
    Cesium.CesiumTerrainProvider.fromUrl(terrainServer)
  return sharedTerrainProviderPromise
}

export function useCesium({
  getContainer,
  docId,
  viewerConfig,
  options,
  onViewerMount,
}: {
  getContainer: () => HTMLElement | undefined
  docId?: string
  viewerConfig?: Cesium.Viewer.ConstructorOptions
  options?: {
    interaction: boolean
    // 設計出圖頁：由頁面自行控制場景元素（星空／太陽／霧／大氣…）與
    // 手機圖磚精度，因此跳過此處預設的效能關閉設定。
    managedScene?: boolean
    // 設計出圖頁：由頁面自行以勾選方式管理圖層／向量／標記，
    // 因此跳過下方依 content 自動增刪圖層與亮度對比的 $effect。
    manualContent?: boolean
    // 設計出圖頁：請求地形頂點法向量，讓地形光照（hillshade）能依坡面明暗變化。
    terrainVertexNormals?: boolean
  }
  onViewerMount?: (viewer: Cesium.Viewer) => void
}) {
  let result: {
    viewer?: Cesium.Viewer
    query: CreateQueryResult<Content, Error>
    toStart?: () => void
    visible: boolean
  } = $state({
    query: queryContent(docId),
    visible: false,
    toStart: () => {
      if (!result.viewer || !start) return

      const startCamera = (isMobile() && startMobile) ? startMobile : start
      const { position, orientation } = parseCamera(startCamera)
      result.viewer.camera.setView({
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
    },
  })

  let content = $derived(result.query.data)
  let tiles = $derived(content?.tiles)
  let start = $derived(content?.start)
  let startMobile = $derived(content?.startMobile)
  let vectors = $derived(content?.vectors)
  let images = $derived(content?.images)
  let basemap = $derived(content?.basemap)
  let brightness = $derived(content?.brightness ? Number(content.brightness) : 0.5)
  let contrast = $derived(content?.contrast ? Number(content.contrast) : 1.2)
  // 影像調整（作用於底圖）：預設 1＝原樣，未設定的文章不受影響。
  let saturation = $derived(content?.saturation ? Number(content.saturation) : 1)
  let gamma = $derived(content?.gamma ? Number(content.gamma) : 1)
  let lighting = $derived(resolveLighting(content))
  let mounted = $state(false)

  // 地形光照（hillshade）需要地形頂點法向量。設計頁固定請求（terrainVertexNormals），
  // 讀者頁為省流量預設不請求；只有 Doc 開啟 lighting 的文章才升級成帶法向量的地形。
  // 此旗標避免重複請求／重複換地形（初始化時已請求，或稍後已換過）。
  let normalsRequested = options?.terrainVertexNormals ?? false

  onMount(() => {
    mounted = true

    return () => {
      result.viewer?.destroy()
    }
  })

  $effect(() => {
    if (!mounted) return

    const container = getContainer()

    if (!container) {
      return
    }

    const viewerContainer = container
    let cancelled = false

    async function initViewer() {
      // 若此時 Doc 已載入且開啟光照，直接請求帶法向量的地形，避免稍後再換一次地形。
      if (!normalsRequested && resolveLighting(content).enabled) {
        normalsRequested = true
      }
      // 效能改良：改用共用的 terrainProvider（詳見上方 getSharedTerrainProvider 說明）
      const terrainProvider = await getSharedTerrainProvider(normalsRequested)

      if (cancelled || result.viewer) return

      result.viewer = new Cesium.Viewer(viewerContainer, {
        terrainProvider,
        // 尼泊爾專案：底圖改用全球 Sentinel-2 cloudless（EOX，免 API key、無雲合成）。
        // 原 source.nlsc 為國土測繪中心正射影像，僅涵蓋台灣，此區會全白。
        // s2cloudless 最高約到 zoom 15；再放大會停在該層級的圖磚。
        baseLayer: new Cesium.ImageryLayer(
          new Cesium.UrlTemplateImageryProvider({
            url: source.sentinel2,
            maximumLevel: 15,
          }),
          {
            brightness: 1,
            contrast: 1,
          }
        ),
        timeline: false,
        animation: false,
        fullscreenButton: false,
        vrButton: false,
        sceneModePicker: false,
        navigationHelpButton: false,
        homeButton: false,
        geocoder: false,
        infoBox: false,
        creditContainer: document.createElement('div'),
        baseLayerPicker: false,
        // 效能改良：requestRenderMode 讓 Cesium 只在「場景有變化」時才重繪，
        // 而不是每一幀都渲染。搭配 maximumRenderTimeChange: Infinity 關閉
        // 「因模擬時間改變而自動重繪」的機制，靜止畫面時 GPU 幾乎零負擔。
        // 代價是程式中任何會改變畫面的操作（相機移動、圖層增減、動畫）
        // 都必須主動呼叫 scene.requestRender() 觸發重繪。
        requestRenderMode: true,
        maximumRenderTimeChange: Infinity,
        ...viewerConfig,
      })

      // 效能改良：關閉此專案用不到的場景元素（星空、太陽、月亮、霧、地表大氣），
      // 減少每一幀的 draw call 與 shader 運算。同一頁面同時有三個 viewer 時效果更明顯。
      // skyAtmosphere（天際線大氣層）刻意保留，避免看得到地平線的視角失去藍色大氣效果。
      const scene = result.viewer.scene
      // 設計出圖頁（managedScene）跳過以下預設關閉，改由頁面上的開關控制。
      if (!options?.managedScene) {
        // SkyBox 執行期有 show 屬性，但 Cesium 的型別定義漏列，需自行補上型別
        if (scene.skyBox) (scene.skyBox as Cesium.SkyBox & { show: boolean }).show = false
        if (scene.sun) scene.sun.show = false
        if (scene.moon) scene.moon.show = false
        scene.fog.enabled = false
        scene.globe.showGroundAtmosphere = false

        // 畫質改良：Cesium 預設以 CSS 像素解析度渲染（useBrowserRecommendedResolution
        // 為 true 時忽略 devicePixelRatio）。在 retina／高 DPR 螢幕上，整個場景（含
        // marker 文字，其 billboard 貼圖本身已是 DPR 解析度）等於被放大顯示而模糊。
        // 將 resolutionScale 提高到 DPR 可讓 DPR 級的 marker 貼圖真正銳利呈現。
        // **桌機與手機都套用**（原本只有手機）：桌機 retina 也會模糊。
        // 上限 2：涵蓋多數 retina 桌機與手機，又避免 DPR=3 的機種渲染像素暴增 9 倍
        //（記憶體／效能，iOS 尤甚）；搭配 requestRenderMode，僅在畫面變化時才付出成本。
        result.viewer.resolutionScale = Math.min(
          window.devicePixelRatio || 1,
          2,
        )

        // 效能改良：行動裝置放寬圖磚的螢幕空間誤差容忍值（預設 2 → 3）。
        // 數值越大，載入的地形／影像圖磚精度越低、數量越少，
        // 在手機小螢幕上肉眼幾乎看不出差異，但可大幅減少圖磚下載量與記憶體用量。
        if (isMobile()) {
          scene.globe.maximumScreenSpaceError = 3
        }
      }

      if (!options?.interaction) {
        result.viewer.scene.screenSpaceCameraController.enableRotate = false
        result.viewer.scene.screenSpaceCameraController.enableTranslate = false
        result.viewer.scene.screenSpaceCameraController.enableZoom = false
        result.viewer.scene.screenSpaceCameraController.enableTilt = false
        result.viewer.scene.screenSpaceCameraController.enableLook = false
      }

      if (onViewerMount) {
        onViewerMount(result.viewer)
      }
    }

    // 效能改良：延遲初始化（lazy init）。
    // 不在頁面載入時就建立三個 Cesium Viewer，而是用 IntersectionObserver
    // 等元件捲動到「距離視口 300px 內」才初始化，
    // 避免文章一打開就同時建立多個 WebGL context、下載大量地形與影像圖磚。
    const observer = new IntersectionObserver(
      ([entry]) => {
        result.visible = entry.isIntersecting
        if (entry.isIntersecting && !result.viewer && !cancelled) {
          initViewer()
        }
      },
      { rootMargin: '300px' },
    )
    observer.observe(container)

    return () => {
      cancelled = true
      observer.disconnect()
    }
  })

  // 效能改良：視口外暫停渲染。
  // 依 IntersectionObserver 回報的可見狀態開關 render loop——
  // 讀者捲到文章其他段落時，看不見的地圖完全停止渲染、不占 GPU；
  // 捲回來時再恢復 render loop 並主動 requestRender() 重繪一次。
  $effect(() => {
    if (!result.viewer || result.viewer.isDestroyed()) return
    result.viewer.useDefaultRenderLoop = result.visible
    if (result.visible) {
      result.viewer.scene.requestRender()
    }
  })

  $effect(() => {
    if (options?.manualContent) return
    if (!result.viewer) return

    const baseLayer = result.viewer.imageryLayers.get(0)
    if (baseLayer) {
      baseLayer.brightness = brightness
      baseLayer.contrast = contrast
      baseLayer.saturation = saturation
      baseLayer.gamma = gamma
    }
    result.viewer.scene.requestRender()
  })

  // 地形光照（hillshade）：依 Doc 的 lighting/lightAzimuth/... 套用平行光。
  // 設計頁（manualContent）自行以面板控制，跳過此處。
  $effect(() => {
    if (options?.manualContent) return
    const v = result.viewer
    if (!v || v.isDestroyed()) return
    const l = lighting

    // 第一次遇到開啟光照、且尚未帶法向量時，升級成帶法向量的地形。
    // 法向量版本為 module 層級 singleton，多個嵌入實例可共用。
    if (l.enabled && !normalsRequested) {
      normalsRequested = true
      getSharedTerrainProvider(true).then((tp) => {
        if (result.viewer && !result.viewer.isDestroyed()) {
          result.viewer.terrainProvider = tp
          result.viewer.scene.requestRender()
        }
      })
    }

    const scene = v.scene
    scene.globe.enableLighting = l.enabled
    if (l.enabled) {
      scene.light = new Cesium.DirectionalLight({
        direction: computeLightDirection(l.azimuth, l.elevation),
        intensity: 2.0, // globe 光照不吃此值，固定即可
        color: Cesium.Color.fromCssColorString(l.color),
      })
      // 有效的明暗對比控制（globe 光照在非 HDR 下不吃 DirectionalLight.intensity）
      scene.globe.lambertDiffuseMultiplier = l.strength
    }
    scene.requestRender()
  })

  let addedTileLayers: Cesium.ImageryLayer[] = []
  let addedDataSources: Cesium.DataSource[] = []
  let addedImageLayers: Cesium.ImageryLayer[] = []

  $effect(() => {
    if (options?.manualContent) return
    if (!result.viewer) return

    // Clean up previously added layers
    addedTileLayers.forEach((layer) => {
      result.viewer?.imageryLayers.remove(layer, false)
    })
    addedTileLayers = []
    addedImageLayers.forEach((layer) => {
      result.viewer?.imageryLayers.remove(layer, false)
    })
    addedImageLayers = []
    addedDataSources.forEach((ds) => {
      result.viewer?.dataSources.remove(ds, false)
    })
    addedDataSources = []

    if (basemap === 'no') {
      result.viewer.scene.imageryLayers.removeAll()

      result.viewer.scene.imageryLayers.add(
        new Cesium.ImageryLayer(
          new Cesium.SingleTileImageryProvider({
            url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
            tileHeight: 1,
            tileWidth: 1,
          })
        )
      )

      result.viewer.scene.globe.baseColor =
        Cesium.Color.fromCssColorString('#F1F1F1')

      if (!options?.interaction) {
        result.viewer.scene.morphTo2D(0)
      }
    }

    if (tiles) {
      tiles.forEach((tile) => {
        const provider = createTileProvider(tile)
        if (!provider) return
        const layer = result.viewer?.imageryLayers.addImageryProvider(provider)
        if (layer) addedTileLayers.push(layer)
      })
    }

    if (start) {
      if (!result.toStart) return

      result.toStart()
    }

    if (vectors) {
      vectors.forEach((entry) => {
        if (!entry.url) return
        const opts = vectorEntryToOptions(entry)
        const dsPromise = Cesium.GeoJsonDataSource.load(opts.url, {
          stroke: Cesium.Color.fromCssColorString(opts.stroke),
          strokeWidth: opts.strokeWidth,
          fill: Cesium.Color.fromCssColorString(opts.fill),
          clampToGround: opts.clampToGround,
        })
        dsPromise.then((ds) => {
          applyVectorStyle(ds, opts)
          result.viewer?.dataSources.add(ds)
          addedDataSources.push(ds)
          result.viewer?.scene.requestRender()
        })
      })
    }

    if (images) {
      images.forEach(async (image) => {
        const provider = await Cesium.SingleTileImageryProvider.fromUrl(image, {
          /** TODO: change to dynamic size and location */
          rectangle: Cesium.Rectangle.fromDegrees(
            121.5353550179566,
            25.01039707562923,
            121.53852914474925,
            25.012477589373418
          ),
        })
        const layer = result.viewer?.imageryLayers.addImageryProvider(provider)
        if (layer) addedImageLayers.push(layer)
        result.viewer?.scene.requestRender()
      })
    }

    result.viewer.scene.requestRender()
  })

  return result
}
