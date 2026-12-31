<script lang="ts">
  import { untrack } from 'svelte'
  import DOMPurify from 'dompurify'
  import {
    hasOverflowSim,
    type Card,
    type CardStyle,
    type WaterSectionData,
  } from '../lib/content'

  let {
    card,
    cardStyle,
    waterIndex = -1,
    onWaterChange,
  }: {
    card: Card
    cardStyle?: CardStyle
    waterIndex?: number
    onWaterChange?: (index: number) => void
  } = $props()

  // 水位卡片（滑桿／折線圖）：檔位清單與目前檔位（外部狀態，換卡時由 CardState 重置）
  const waterLevels = $derived(
    card.waterSlider === 'yes' || card.waterChart === 'yes'
      ? (card.waterLevels ?? [])
      : [],
  )
  const waterIdx = $derived(
    Math.max(0, Math.min(waterIndex, waterLevels.length - 1)),
  )
  // 「模擬溢流」哨兵值：waterIndex === levels.length（見 content.ts cardWaterTile）
  const isOverflowSel = $derived(
    hasOverflowSim(card) && waterIndex === waterLevels.length,
  )
  const chartMode = $derived(card.waterChart === 'yes' && waterLevels.length > 1)

  // 文件裡的水位可能含千分位逗號（如 1,066.40）
  const parseHeight = (s: string) => Number(String(s).replace(/,/g, ''))
  // 軸刻度數字加千分位（1050 → 1,050）
  const fmtNum = (n: number) => n.toLocaleString('en-US')

  // 日期 → 天數序值，供 X 軸按時間比例定位；任一筆解析失敗則全部改用等距
  function dayValue(date: string): number | null {
    const m = date.match(/(?:(\d{4})[-/])?(\d{1,2})[-/](\d{1,2})/)
    if (!m) return null
    return Date.UTC(Number(m[1] ?? 2000), Number(m[2]) - 1, Number(m[3])) / 86400000
  }

  // 圖表幾何（viewBox 固定 400×200 橫式，版式屬程式職責、不開放文件設定）
  const CW = 400
  const CH = 200
  const CL = 48
  const CR = 12
  const CT = 32
  const CB = 36
  const chart = $derived.by(() => {
    if (!chartMode) return null
    const hs = waterLevels.map((l) => parseHeight(l.height))
    if (hs.some((h) => !Number.isFinite(h))) return null
    const days = waterLevels.map((l) => dayValue(l.date))
    const useDays = days.every((d): d is number => d !== null)
    const xs = useDays ? (days as number[]) : waterLevels.map((_, i) => i)
    const x0 = Math.min(...xs)
    const x1 = Math.max(...xs)
    const overflowH = card.waterOverflowLevel
      ? parseHeight(card.waterOverflowLevel)
      : NaN
    const hiRaw = Math.max(...hs, Number.isFinite(overflowH) ? overflowH : -Infinity)
    const loRaw = Math.min(...hs)
    const pad = Math.max((hiRaw - loRaw) * 0.08, 1)
    const hi = hiRaw + pad
    const lo = loRaw - pad
    const X = (v: number) => CL + ((v - x0) / (x1 - x0 || 1)) * (CW - CL - CR)
    const Y = (h: number) => CT + ((hi - h) / (hi - lo || 1)) * (CH - CT - CB)
    const pts = waterLevels.map((l, i) => ({
      i,
      date: l.date,
      x: X(xs[i]),
      y: Y(hs[i]),
    }))
    // 橫式版面，4 條格線即可
    const grid = [0.25, 0.5, 0.75, 1].map((t) => {
      const h = Math.round(lo + (hi - lo) * t)
      return { h, y: Y(h) }
    })
    // 圖表註解:date/height 換算為圖上座標,\n 拆成多行。
    // X 軸按日期比例時直接用日期;等距模式則比對檔位的 date 字串。
    const notes = (card.waterNotes ?? []).flatMap((n) => {
      const h = parseHeight(n.height)
      if (!Number.isFinite(h)) return []
      const xVal = useDays
        ? dayValue(n.date)
        : (() => {
            const i = waterLevels.findIndex((l) => l.date === n.date)
            return i >= 0 ? i : null
          })()
      if (xVal === null) return []
      return [
        {
          x: X(xVal),
          y: Y(h),
          lines: n.text.split('\\n'),
          align: n.align === 'start' || n.align === 'end' ? n.align : 'middle',
          color: n.color,
        },
      ]
    })
    return {
      pts,
      grid,
      notes,
      xLabels: [pts[0], pts[Math.floor(pts.length / 2)], pts[pts.length - 1]],
      line: pts.map((p) => `${p.x},${p.y}`).join(' '),
      overflow: Number.isFinite(overflowH) ? { h: overflowH, y: Y(overflowH) } : null,
    }
  })

  const readoutDate = $derived(
    isOverflowSel
      ? (card.waterOverflowLabel ?? '模擬溢流')
      : (waterLevels[waterIdx]?.date ?? ''),
  )
  const readoutHeight = $derived(
    isOverflowSel
      ? (card.waterOverflowLevel ?? '')
      : (waterLevels[waterIdx]?.height ?? ''),
  )
  const gapText = $derived.by(() => {
    if (!chart?.overflow || isOverflowSel) return ''
    const h = parseHeight(waterLevels[waterIdx]?.height ?? '')
    if (!Number.isFinite(h)) return ''
    return (card.waterGapLabel ?? '距溢流口 {gap} 公尺').replace(
      '{gap}',
      (chart.overflow.h - h).toFixed(2),
    )
  })

  // 圖表互動：滑鼠 hover（免點擊）即選最近的資料點；
  // 觸控裝置的 pointermove 只在按住拖動時觸發，行為即為刮動。
  function pickFromEvent(e: PointerEvent) {
    if (!chart) return
    stopPlay()
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * CW
    let best = 0
    let bd = Infinity
    chart.pts.forEach((p) => {
      const d = Math.abs(p.x - x)
      if (d < bd) {
        bd = d
        best = p.i
      }
    })
    onWaterChange?.(best)
  }

  // 播放：每 tick 由「目前檔位 +1」推進，到尾端自動停
  // （換卡時 CardState 會把檔位重置到預設，下一個 tick 即自然停止）
  let playing = $state(false)
  let playTimer = 0
  function stopPlay() {
    playing = false
    if (playTimer) {
      clearInterval(playTimer)
      playTimer = 0
    }
  }
  function togglePlay() {
    if (playing) return stopPlay()
    if (!waterLevels.length) return
    playing = true
    onWaterChange?.(isOverflowSel || waterIdx >= waterLevels.length - 1 ? 0 : waterIdx + 1)
    const speed = Number(card.waterPlaySpeed) || 450
    playTimer = window.setInterval(() => {
      if (waterIdx >= waterLevels.length - 1) return stopPlay()
      onWaterChange?.(waterIdx + 1)
    }, speed)
  }
  $effect(() => () => stopPlay())

  // ---- 縱剖面圖（waterSection）----
  // 剖面資料快取（同一網址只抓一次；多卡片/重繪共用）
  const sectionCache = new Map<string, Promise<WaterSectionData>>()
  function fetchSection(url: string): Promise<WaterSectionData> {
    let p = sectionCache.get(url)
    if (!p) {
      p = fetch(url).then((r) => {
        if (!r.ok) throw new Error(`section ${r.status}`)
        return r.json()
      })
      sectionCache.set(url, p)
    }
    return p
  }
  let sectionData = $state<WaterSectionData | null>(null)
  $effect(() => {
    const url = card.waterSection
    if (!url) {
      sectionData = null
      return
    }
    let live = true
    fetchSection(url)
      .then((d) => {
        if (live) sectionData = d
      })
      .catch((e) => {
        sectionCache.delete(url)
        console.warn('[waterSection] 載入失敗', e)
      })
    return () => {
      live = false
    }
  })

  // 目前選取檔位的水位（公尺）；溢流哨兵值時用 waterOverflowLevel
  const sectionTarget = $derived.by(() => {
    if (!card.waterSection) return null
    const levels = card.waterLevels ?? []
    const h = isOverflowSel
      ? parseHeight(card.waterOverflowLevel ?? '')
      : parseHeight(levels[waterIdx]?.height ?? '')
    return Number.isFinite(h) ? h : null
  })

  // 剖面水面高度補間：800ms easeInOutCubic（與 3D 水面一致）。
  // sectionLevel 只當顯示值；補間起點用 untrack 讀，避免 effect 自迴圈。
  let sectionLevel = $state<number | null>(null)
  let sectionRaf = 0
  $effect(() => {
    const to = sectionTarget
    if (to == null) return
    const from = untrack(() => sectionLevel)
    if (from == null) {
      sectionLevel = to
      return
    }
    if (from === to) return
    cancelAnimationFrame(sectionRaf)
    const t0 = performance.now()
    const D = 800
    const ease = (u: number) =>
      u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / D)
      sectionLevel = from + (to - from) * ease(u)
      if (u < 1) sectionRaf = requestAnimationFrame(step)
    }
    sectionRaf = requestAnimationFrame(step)
  })
  $effect(() => () => cancelAnimationFrame(sectionRaf))

  // 剖面幾何：viewBox 寬固定 400，高依資料範圍×垂直放大倍率自適應
  const SL = 40
  const SR = 8
  const ST = 10
  const SB = 22
  const section = $derived.by(() => {
    const d = sectionData
    if (!d?.surface?.length) return null
    const exag = Math.max(Number(card.waterSectionExaggeration) || 3, 0.1)
    const xs = d.surface.map((p) => p[0])
    const zsAll = d.surface
      .map((p) => p[1])
      .concat((d.preBed ?? []).map((p) => p[1]))
    const overflowH = parseHeight(card.waterOverflowLevel ?? '')
    if (Number.isFinite(overflowH)) zsAll.push(overflowH + 3)
    const x0 = Math.min(...xs)
    const x1 = Math.max(...xs)
    // Y 軸範圍：文件可用 waterSectionRange（如「925-1100」）固定，
    // 便於與官方剖面圖同刻度對照；未填或格式不符時依資料自動決定
    const rangeMatch = (card.waterSectionRange ?? '').match(
      /^\s*(\d+(?:\.\d+)?)\s*[-–~,]\s*(\d+(?:\.\d+)?)\s*$/,
    )
    let z0 = Math.min(...zsAll) - 4
    let z1 = Math.max(...zsAll) + 4
    if (rangeMatch) {
      const lo = Number(rangeMatch[1])
      const hi = Number(rangeMatch[2])
      if (hi > lo) {
        z0 = lo
        z1 = hi
      }
    }
    const plotW = 400 - SL - SR
    const plotH = ((z1 - z0) * exag * plotW) / (x1 - x0 || 1)
    const H = ST + plotH + SB
    const X = (x: number) => SL + ((x - x0) / (x1 - x0 || 1)) * plotW
    const Y = (z: number) => ST + ((z1 - z) / (z1 - z0 || 1)) * plotH
    const surf = d.surface.map(([x, z]) => ({ x: X(x), y: Y(z) }))
    const surfLine = surf.map((p) => `${p.x},${p.y}`).join(' ')
    // 壩體：形成前河床（虛線）與地表線之間的填色
    let damPoly = ''
    let bedLine = ''
    if (d.preBed?.length) {
      const bed = d.preBed.map(([x, z]) => ({ x: X(x), y: Y(z) }))
      bedLine = bed.map((p) => `${p.x},${p.y}`).join(' ')
      const bx0 = d.preBed[0][0]
      const bx1 = d.preBed[d.preBed.length - 1][0]
      const top = d.surface.filter(([x]) => x >= bx0 && x <= bx1)
      damPoly = top
        .map(([x, z]) => `${X(x)},${Y(z)}`)
        .concat(bed.map((p) => `${p.x},${p.y}`).reverse())
        .join(' ')
    }
    // 高程刻度：間距自適應（最多 8 條），從不小於軸下緣的整數刻度起算
    // （如範圍 925-1100 → 25m 一格：925、950、975…1100，與官方剖面圖同刻度）
    const zSpan = z1 - z0
    const zStep = [10, 20, 25, 50, 100, 200, 500].find((s) => zSpan / s <= 8) ?? 500
    const ticks: { z: number; y: number }[] = []
    for (let z = Math.ceil(z0 / zStep) * zStep; z <= z1; z += zStep)
      ticks.push({ z, y: Y(z) })
    // 距離刻度：間距依窗格寬度自適應（≤1.2km 用 200m、≤3km 用 500m、更寬用 1km），
    // 另補「軸起點」刻度（如官方圖從 200 起算），與第一個整數刻度太近時省略避免重疊
    const span = x1 - x0
    const step = span <= 1200 ? 200 : span <= 3000 ? 500 : 1000
    const xticks: { x: number; px: number }[] = []
    const firstTick = Math.ceil(x0 / step) * step
    if (firstTick - x0 >= step * 0.4)
      xticks.push({ x: Math.round(x0), px: X(x0) })
    for (let x = firstTick; x <= x1; x += step) xticks.push({ x, px: X(x) })
    return {
      H,
      X,
      Y,
      surfLine,
      damPoly,
      bedLine,
      ticks,
      xticks,
      exag,
      overflow: Number.isFinite(overflowH)
        ? { h: overflowH, y: Y(overflowH) }
        : null,
      seep: (d.seep ?? []).map(([x, z, label]) => ({
        x: X(x),
        y: Y(z),
        label,
      })),
      // 水面多邊形：沿地表線找出「低於水位」的連續區段，
      // 兩端以線性內插求精確交點，隨補間水位平滑伸縮
      water: (() => {
        const lv = sectionLevel
        if (lv == null) return ''
        const pts = d.surface
        let i0 = -1
        for (let i = 0; i < pts.length; i++)
          if (pts[i][1] < lv) {
            i0 = i
            break
          }
        if (i0 < 0) return ''
        let i1 = i0
        while (i1 + 1 < pts.length && pts[i1 + 1][1] < lv) i1++
        const cross = (a: [number, number], b: [number, number]) =>
          a[0] + ((lv - a[1]) / (b[1] - a[1] || 1)) * (b[0] - a[0])
        const xw0 = i0 > 0 ? cross(pts[i0 - 1], pts[i0]) : pts[i0][0]
        const xw1 = i1 + 1 < pts.length ? cross(pts[i1 + 1], pts[i1]) : pts[i1][0]
        const body = pts
          .slice(i0, i1 + 1)
          .map(([x, z]) => `${X(x)},${Y(z)}`)
        return [`${X(xw0)},${Y(lv)}`, ...body, `${X(xw1)},${Y(lv)}`].join(' ')
      })(),
    }
  })

  // ---- 覆疊式影片控制（非自動播放時的預設介面）----
  // 播放/暫停必須在點擊事件中「同步」呼叫 play()/pause()：
  // 若透過狀態綁定非同步觸發，可能已脫離使用者手勢脈絡而被瀏覽器的
  // 自動播放政策拒絕，且 UI 不會察覺。videoPaused 只作顯示用，
  // 由 <video> 的 play/pause 事件回寫，保證與實際播放狀態一致。
  let videoEl = $state<HTMLVideoElement | null>(null)
  let videoPaused = $state(true)
  let videoMuted = $state(false)
  let videoTime = $state(0)
  let videoDuration = $state(0)
  const videoPct = $derived(
    videoDuration ? (videoTime / videoDuration) * 100 : 0,
  )

  // 影片離開視野自動暫停（Svelte action，三種影片模式共用）。
  // resume=true（自動播放模式）：離開時若在播放，回到視野自動續播，
  // 維持氛圍影片「像 GIF」的行為；讀者手動播放的影片則停住，
  // 暫停事件會讓置中播放鍵重新浮現，等讀者自己決定是否續播。
  function pauseOffscreen(node: HTMLVideoElement, opts?: { resume?: boolean }) {
    let wasPlaying = false
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        if (opts?.resume && wasPlaying) node.play().catch(() => {})
      } else {
        wasPlaying = !node.paused
        if (wasPlaying) node.pause()
      }
    })
    io.observe(node)
    return {
      destroy() {
        io.disconnect()
      },
    }
  }

  function toggleVideo() {
    if (!videoEl) return
    if (videoEl.paused) {
      // 播放失敗（如格式不支援）時 play/pause 事件不會發生，UI 維持暫停狀態
      videoEl.play().catch(() => {})
    } else {
      videoEl.pause()
    }
  }

  // 進度條拖曳／點選：以指標位置換算播放時間（與水位圖表同樣的刮動手感）
  function seekVideo(e: PointerEvent) {
    if (!videoDuration) return
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    // rect.width 為 0（元素尚未排版）時跳過，避免 0/0 產生 NaN
    if (!rect.width) return
    const t = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1)
    videoTime = t * videoDuration
  }

  // 鍵盤操作進度條（role=slider 的無障礙要求）：左右鍵各跳 5 秒
  function nudgeVideo(e: KeyboardEvent) {
    if (!videoDuration) return
    if (e.key === 'ArrowRight') videoTime = Math.min(videoTime + 5, videoDuration)
    else if (e.key === 'ArrowLeft') videoTime = Math.max(videoTime - 5, 0)
    else return
    e.preventDefault()
  }

  function sanitize(html: string): string {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS: ['a', 'strong', 'em', 'br', 'span', 'ul', 'ol', 'li'],
      ALLOWED_ATTR: ['href', 'target', 'rel'],
    })
  }

  const bg = $derived(card.bgColor ?? cardStyle?.bgColor)
  const textColor = $derived(card.textColor ?? cardStyle?.textColor)
  const cardWidth = $derived(card.cardWidth ?? cardStyle?.cardWidth)
  const fontSize = $derived(card.fontSize ?? cardStyle?.fontSize)
  const lineHeight = $derived(card.lineHeight ?? cardStyle?.lineHeight)
  const titleSize = $derived(card.titleSize ?? cardStyle?.titleSize)
  const hasMedia = $derived(
    !!(card.video || card.audio || card.embed || card.photo),
  )
  // 「空卡片」＝純相機路標卡（無任何可見內容），只用來移動鏡頭。
  // empty 樣式會把 pointer-events 關掉以免擋住地圖，
  // 所以有媒體（影片播放鍵）或水位元件（滑桿／圖表）的卡片不能視為空，
  // 否則沒有 title/contents 時讀者會點不到這些控制項。
  const isEmpty = $derived(
    !card.title &&
      !card.contents &&
      !hasMedia &&
      !waterLevels.length &&
      !card.waterSection,
  )
</script>

<div
  class="card"
  id={card.name}
  class:fullscreen={card.style === 'fullscreen'}
  class:right={card.style === 'right'}
>
  <div
    class="content"
    class:fullscreen={card.style === 'fullscreen'}
    class:empty={isEmpty}
    style:background={bg ?? undefined}
    style:color={textColor ?? undefined}
    style:max-width={cardWidth ?? undefined}
    style:font-size={fontSize ?? undefined}
    style:line-height={lineHeight ?? undefined}
  >
    <h2 style:font-size={titleSize ?? undefined}>{card.title}</h2>
    {#if card.video}
      <!-- videoAutoplay=yes：自動播放（靜音循環）；預設由讀者決定是否播放。
           playsinline 讓 iOS 在頁面內播放，不強制進全螢幕 -->
      {#if card.videoAutoplay === 'yes'}
        <video src={card.video} autoplay muted loop playsinline style="width:100%;height:auto"
          use:pauseOffscreen={{ resume: true }}
        ></video>
      {:else if card.videoControlStyle === 'native'}
        <video src={card.video} controls playsinline preload="metadata" style="width:100%;height:auto"
          use:pauseOffscreen
        ></video>
      {:else}
        <!-- 覆疊式控制（預設）：點影片任意處播放/暫停；置中播放鍵播放時淡出；
             底部細進度條可點選/拖曳跳轉，右側為靜音鈕 -->
        <div class="video-box">
          <video
            src={card.video}
            playsinline
            preload="metadata"
            use:pauseOffscreen
            bind:this={videoEl}
            bind:muted={videoMuted}
            bind:currentTime={videoTime}
            bind:duration={videoDuration}
            onplay={() => (videoPaused = false)}
            onpause={() => (videoPaused = true)}
          ></video>
          <button
            class="video-hit"
            class:playing={!videoPaused}
            aria-label={videoPaused ? '播放影片' : '暫停影片'}
            onclick={toggleVideo}
          >
            <span class="video-play-icon">
              <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                <path d="M8 5v14l11-7z" fill="#fff" />
              </svg>
            </span>
          </button>
          <div class="video-bar">
            <div
              class="video-progress"
              role="slider"
              tabindex="0"
              aria-label="影片進度"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={Math.round(videoPct)}
              onkeydown={nudgeVideo}
              onpointerdown={(e) => {
                // capture 失敗（如合成事件的 pointerId 未註冊）不應中斷跳轉
                try {
                  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
                } catch {
                  /* noop */
                }
                seekVideo(e)
              }}
              onpointermove={(e) => e.buttons & 1 && seekVideo(e)}
            >
              <div class="video-progress-track">
                <div class="video-progress-fill" style:width="{videoPct}%"></div>
              </div>
            </div>
            <button
              class="video-mute"
              aria-label={videoMuted ? '取消靜音' : '靜音'}
              onclick={() => (videoMuted = !videoMuted)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                {#if videoMuted}
                  <path
                    d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"
                    fill="#fff"
                  />
                {:else}
                  <path
                    d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"
                    fill="#fff"
                  />
                {/if}
              </svg>
            </button>
          </div>
        </div>
      {/if}
    {:else if card.audio}
      <audio src={card.audio} controls style="width:300px"></audio>
    {:else if card.embed}
      {@html card.embed}
    {:else if card.photo}
      <img src={card.photo} style="width:100%;height:auto" alt={card.caption ?? '圖說'} />
    {/if}
    <!-- 圖說（caption）與影像來源（credit）：僅在卡片有媒體時顯示 -->
    {#if hasMedia && (card.caption || card.credit)}
      <div class="media-meta">
        {#if card.caption}<span class="media-caption">{card.caption}</span>{/if}
        {#if card.credit}<span class="media-credit">{card.credit}</span>{/if}
      </div>
    {/if}
    {#if card.contents}
      <div class="text-content">{@html sanitize(card.contents)}</div>
    {/if}
    {#if chartMode && chart}
      <div class="water-widget">
        {#if card.waterChartSubtitle}
          <div class="water-subtitle">{card.waterChartSubtitle}</div>
        {/if}
        <!-- 讀數置於圖表上方(圖表模式不顯示 waterSliderHint) -->
        <div class="water-readout">
          <span><b>{readoutDate}</b>　{readoutHeight} m</span>
          {#if gapText}<span class="water-gap">{gapText}</span>{/if}
        </div>
        <!-- 圖表即控制器:hover/刮動切換水位;版式固定,內容全由文件驅動 -->
        <svg
          class="water-chart"
          viewBox="0 0 {CW} {CH}"
          role="img"
          aria-label="水位變化圖,點選可切換地圖上的模擬水位"
          onpointerdown={(e) => {
            // capture 失敗（如合成事件的 pointerId 未註冊）不應中斷選點
            try {
              ;(e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId)
            } catch {
              /* noop */
            }
            pickFromEvent(e)
          }}
          onpointermove={(e) => pickFromEvent(e)}
        >
          {#each chart.grid as g}
            <line x1={CL} y1={g.y} x2={CW - CR} y2={g.y} class="wc-grid" />
            <text x={CL - 6} y={g.y + 4.5} class="wc-axis" text-anchor="end">{fmtNum(g.h)}</text>
          {/each}
          {#if chart.overflow}
            <line
              x1={CL}
              y1={chart.overflow.y}
              x2={CW - CR}
              y2={chart.overflow.y}
              class="wc-overflow"
            />
            <text x={CW - CR} y={chart.overflow.y - 5} class="wc-overflow-label" text-anchor="end"
              >{card.waterOverflowLabel ?? `溢流口 ${fmtNum(chart.overflow.h)}m`}</text
            >
          {/if}
          <polyline points={chart.line} class="wc-series" />
          {#if !isOverflowSel && chart.pts[waterIdx]}
            <line
              x1={chart.pts[waterIdx].x}
              y1={CT}
              x2={chart.pts[waterIdx].x}
              y2={CH - CB}
              class="wc-cursor"
            />
          {/if}
          {#each chart.pts as p}
            <circle
              cx={p.x}
              cy={p.y}
              r={!isOverflowSel && p.i === waterIdx ? 6 : 3.5}
              class="wc-dot"
              class:active={!isOverflowSel && p.i === waterIdx}
            />
          {/each}
          <!-- 首尾日期分別靠左/靠右對齊，避免超出 viewBox 被裁切 -->
          {#each chart.xLabels as p, i}
            <text
              x={p.x}
              y={CH - 12}
              class="wc-axis"
              text-anchor={i === 0 ? 'start' : i === chart.xLabels.length - 1 ? 'end' : 'middle'}
            >{p.date}</text>
          {/each}
          {#each chart.notes as n}
            <text
              x={n.x}
              y={n.y}
              class="wc-note"
              text-anchor={n.align}
              style:fill={n.color ?? undefined}
            >
              {#each n.lines as line, li}
                <tspan x={n.x} dy={li === 0 ? 0 : '1.25em'}>{line}</tspan>
              {/each}
            </text>
          {/each}
        </svg>
        <div class="water-controls">
          {#if card.waterPlayLabel}
            <button onclick={togglePlay}>{playing ? '⏸ 暫停' : card.waterPlayLabel}</button>
          {/if}
          {#if hasOverflowSim(card)}
            <button
              class:active={isOverflowSel}
              onclick={() => {
                stopPlay()
                onWaterChange?.(waterLevels.length)
              }}>{card.waterOverflowButtonLabel ?? `模擬溢流${chart.overflow ? ` ${fmtNum(chart.overflow.h)}m` : ''}`}</button
            >
          {/if}
        </div>
      </div>
    {:else if waterLevels.length}
      <div class="water-slider">
        {#if card.waterSliderHint}
          <p class="water-hint">{card.waterSliderHint}</p>
        {/if}
        <div class="water-readout">
          <span>{waterLevels[waterIdx]?.date}</span>
          <b>{waterLevels[waterIdx]?.height} m</b>
        </div>
        <input
          type="range"
          min="0"
          max={waterLevels.length - 1}
          step="1"
          value={waterIdx}
          aria-label="模擬水位"
          oninput={(e) => onWaterChange?.(Number(e.currentTarget.value))}
        />
      </div>
    {/if}
    {#if section}
      {#if card.waterSectionSubtitle}
        <div class="water-subtitle">{card.waterSectionSubtitle}</div>
      {/if}
      <!-- 縱剖面圖：水面隨目前水位檔位補間升降（幾何來自 waterSection JSON） -->
      <svg
        class="water-section"
        viewBox="0 0 400 {section.H}"
        role="img"
        aria-label="堰塞湖與壩體縱剖面圖,水面隨模擬水位升降"
      >
        {#each section.ticks as t}
          <line x1={SL} y1={t.y} x2={400 - SR} y2={t.y} class="ws-grid" />
          <text x={SL - 5} y={t.y + 3.5} class="ws-axis" text-anchor="end">{fmtNum(t.z)}</text>
        {/each}
        {#if section.water}
          <polygon points={section.water} class="ws-water" />
        {/if}
        {#if section.damPoly}
          <polygon points={section.damPoly} class="ws-dam" />
        {/if}
        {#if section.bedLine}
          <polyline points={section.bedLine} class="ws-bed" />
        {/if}
        <polyline points={section.surfLine} class="ws-surface" />
        {#if section.overflow}
          <line
            x1={SL}
            y1={section.overflow.y}
            x2={400 - SR}
            y2={section.overflow.y}
            class="wc-overflow"
          />
          <!-- 標籤置於湖面上方偏左（避開上游山體與右側壩頂） -->
          <text
            x={SL + (400 - SL - SR) * 0.3}
            y={section.overflow.y - 4}
            class="wc-overflow-label"
            text-anchor="middle"
          >{card.waterOverflowLabel ?? `溢流口 ${section.overflow.h}m`}</text>
        {/if}
        {#each section.seep as s}
          <path
            d="M0,-5 L1.4,-1.6 L5,-1.6 L2.2,0.6 L3.2,4 L0,2 L-3.2,4 L-2.2,0.6 L-5,-1.6 L-1.4,-1.6 Z"
            transform="translate({s.x},{s.y})"
            class="ws-seep"
          />
          {#if s.label}
            <text x={s.x + 7} y={s.y - 4} class="ws-seep-label">{s.label}</text>
          {/if}
        {/each}
        {#each section.xticks as t}
          <text x={t.px} y={section.H - 8} class="ws-axis" text-anchor="middle">{fmtNum(t.x)}m</text>
        {/each}
        {#if section.exag !== 1}
          <!-- 比例註記放圖內左下（湖床線下方的留白），避開距離刻度 -->
          <text x={SL + 6} y={section.H - SB - 6} class="ws-scale"
            >垂直放大 {section.exag} 倍</text>
        {/if}
      </svg>
    {/if}
  </div>
</div>

<style>
  .card {
    width: 100vw;
    min-height: 50vh;
    display: flex;
    align-items: start;
    justify-content: start;
    padding-bottom: 50vh;
  }

  .card.fullscreen {
    align-items: center;
    justify-content: center;
  }

  .card .content {
    max-width: 400px;
    background: rgba(0, 0, 0, 0.6);
    padding: 20px 30px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin: 0 20px;
  }

  .card .content.fullscreen {
    max-width: 100%;
    min-height: 150vh;
    background: var(--tr-background);
    margin: 0;
    align-items: center;
    justify-content: center;
  }

  .card .content.empty {
    background: transparent !important;
    padding: 0;
    pointer-events: none;
  }

  .card.right {
    justify-content: end;
  }

  .card .content {
    color: white;
  }

  .card .content * {
    color: inherit;
  }

  .card .content.fullscreen * {
    color: var(--tr-text);
    font-size: 1.125rem;
  }

  .card .content h2 {
    font-size: 1.5rem;
    font-weight: bold;
  }

  .card .content .text-content {
    white-space: pre-line;
  }

  .card .content :global(a) {
    color: #6ec6ff;
    text-decoration: underline;
  }

  .card .content.fullscreen :global(a) {
    color: var(--tr-link, #1a73e8);
  }

  .card .content :global(ul) {
    white-space: normal;
    padding-left: 1.5em;
    margin: 0.5em 0;
    list-style-type: disc;
    color: inherit;
  }

  .card .content :global(ol) {
    white-space: normal;
    padding-left: 1.5em;
    margin: 0.5em 0;
    list-style-type: decimal;
    color: inherit;
  }

  .card .content :global(li) {
    margin-bottom: 0.3em;
    color: inherit;
  }

  /* 媒體圖說與來源註記：縮小字級、降低明度並加左框線，與 contents 內文區隔。
     選擇器寫足 .card .content 層級，讓字級設定能蓋過 fullscreen 模式的 * 規則 */
  .card .content .media-meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-top: -4px;
    padding-left: 10px;
    border-left: 3px solid color-mix(in srgb, currentColor 40%, transparent);
  }

  .card .content .media-caption {
    font-size: 0.85em;
    line-height: 1.5;
    opacity: 0.92;
  }

  .card .content .media-credit {
    font-size: 0.75em;
    opacity: 0.65;
    /* flex item 寬度收縮至內容，需 align-self 才能靠右；text-align 供多行時用 */
    align-self: flex-end;
    text-align: right;
  }

  /* 覆疊式影片控制 */
  .video-box {
    position: relative;
    width: 100%;
    /* 消除 video 元素下方的 inline 空隙 */
    line-height: 0;
  }

  .video-box video {
    width: 100%;
    height: auto;
    display: block;
  }

  /* 透明點擊層蓋滿影片：點任意處播放/暫停，中央放播放鍵圖示 */
  .video-hit {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    border: 0;
    padding: 0;
    cursor: pointer;
  }

  .video-play-icon {
    width: 56px;
    height: 56px;
    border-radius: 50%;
    background: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    /* 播放鍵三角形視覺置中需稍微右移 */
    padding-left: 4px;
    box-sizing: border-box;
    transition:
      opacity 0.25s,
      transform 0.25s;
  }

  .video-hit:hover .video-play-icon {
    transform: scale(1.08);
  }

  /* 播放中：置中播放鍵淡出，不擋畫面 */
  .video-hit.playing .video-play-icon {
    opacity: 0;
  }

  /* 底部控制列：漸層底避免細進度條在亮色畫面上看不見 */
  .video-bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 10px 6px;
    background: linear-gradient(transparent, rgba(0, 0, 0, 0.5));
  }

  /* 進度條：外層放大點擊/拖曳熱區，內層才是 3px 細軌道 */
  .video-progress {
    flex: 1;
    padding: 6px 0;
    cursor: pointer;
    /* 拖曳進度時不要觸發頁面捲動（行動裝置） */
    touch-action: none;
  }

  .video-progress-track {
    height: 3px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.35);
    overflow: hidden;
  }

  .video-progress-fill {
    height: 100%;
    background: #6ec6ff;
  }

  .video-mute {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    padding: 0;
    cursor: pointer;
    opacity: 0.9;
  }

  .video-mute:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.15);
  }

  /* 水位滑桿 */
  .water-slider {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 4px;
  }

  .water-hint {
    font-size: 0.85em;
    opacity: 0.85;
  }

  .water-readout {
    display: flex;
    justify-content: space-between;
    font-variant-numeric: tabular-nums;
  }

  .water-slider input[type='range'] {
    width: 100%;
    /* 拖動滑桿時不要觸發頁面捲動（行動裝置） */
    touch-action: none;
    accent-color: #6ec6ff;
    cursor: pointer;
  }

  /* 水位折線圖 */
  .water-widget {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 4px;
  }

  .water-chart {
    width: 100%;
    display: block;
    /* 刮動圖表時不要觸發頁面捲動（行動裝置） */
    touch-action: none;
    cursor: crosshair;
  }

  .water-chart .wc-grid {
    stroke: currentColor;
    opacity: 0.18;
  }

  .water-chart .wc-axis {
    fill: currentColor;
    opacity: 0.6;
    font-size: 13px;
  }

  .water-chart .wc-overflow,
  .water-section .wc-overflow {
    stroke: #ff6b70;
    stroke-width: 1.6;
    stroke-dasharray: 6 4;
  }

  .water-chart .wc-overflow-label,
  .water-section .wc-overflow-label {
    fill: #ff6b70;
    font-size: 13px;
    font-weight: 700;
  }

  .water-chart .wc-note {
    fill: currentColor;
    opacity: 0.9;
    font-size: 13px;
    pointer-events: none;
  }

  .water-chart .wc-series {
    fill: none;
    stroke: #6ec6ff;
    stroke-width: 2;
  }

  .water-chart .wc-cursor {
    stroke: currentColor;
    opacity: 0.5;
    stroke-dasharray: 3 3;
  }

  .water-chart .wc-dot {
    fill: #6ec6ff;
  }

  .water-chart .wc-dot.active {
    fill: #ffffff;
    stroke: #6ec6ff;
    stroke-width: 2;
  }

  .water-gap {
    color: #ff6b70;
    font-size: 0.85em;
  }

  /* 圖表副標題（折線圖與剖面圖共用，由文件控制） */
  .water-subtitle {
    font-size: 0.95em;
    font-weight: 700;
    opacity: 0.92;
    margin-top: 4px;
  }

  /* 縱剖面圖 */
  .water-section {
    width: 100%;
    display: block;
    margin-top: 4px;
  }

  .water-section .ws-grid {
    stroke: currentColor;
    opacity: 0.14;
  }

  .water-section .ws-axis {
    fill: currentColor;
    opacity: 0.6;
    font-size: 11px;
  }

  .water-section .ws-water {
    fill: #6ec6ff;
    opacity: 0.55;
  }

  .water-section .ws-dam {
    fill: #d2b48c;
    opacity: 0.85;
  }

  .water-section .ws-bed {
    fill: none;
    stroke: currentColor;
    opacity: 0.65;
    stroke-width: 1.2;
    stroke-dasharray: 5 3;
  }

  .water-section .ws-surface {
    fill: none;
    stroke: #e0b97d;
    stroke-width: 1.8;
  }

  .water-section .ws-seep {
    fill: #2a6fba;
    stroke: #ffffff;
    stroke-width: 0.8;
  }

  .water-section .ws-seep-label {
    fill: currentColor;
    opacity: 0.85;
    font-size: 10px;
  }

  .water-section .ws-scale {
    fill: currentColor;
    opacity: 0.5;
    font-size: 10px;
  }

  .water-controls {
    display: flex;
    gap: 8px;
  }

  .water-controls button {
    padding: 4px 12px;
    border-radius: 6px;
    border: 1px solid currentColor;
    background: transparent;
    color: inherit;
    cursor: pointer;
    font-size: 0.85em;
  }

  .water-controls button.active {
    background: #6ec6ff33;
  }
</style>
