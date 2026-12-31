<script lang="ts">
  import type { Content } from '../lib/content'
  import type { FloodFlow } from '../lib/flood.svelte'

  let { flood, content }: { flood: FloodFlow; content: Content | undefined } =
    $props()

  const color = $derived(content?.floodColor ?? '#c40d23')
  const textColor = $derived(content?.floodTextColor ?? '#ffffff')
  const textSize = $derived.by(() => {
    const s = content?.floodTextSize
    if (!s) return '1.35rem'
    return /^[\d.]+$/.test(s.trim()) ? `${s.trim()}px` : s
  })
  const textBg = $derived(content?.floodTextBg)
  const timeStyle = $derived(
    `color:${textColor};font-size:${textSize};` +
      (textBg
        ? `background:${textBg};padding:2px 8px;border-radius:5px;`
        : ''),
  )
  // 顯示條件：有 floodFlow 資料、readout 未關、已捲到開始顯示的卡片、且前緣有螢幕座標
  const show = $derived(
    !!content?.floodFlow &&
      !!flood.data &&
      content?.floodReadout !== 'no' &&
      flood.visible,
  )
  const info = $derived(flood.frontInfo())
  const tip = $derived(flood.tip)
</script>

{#if show && tip && info}
  <div class="front" style="left:{tip.x}px; top:{tip.y}px">
    <span class="dot" style="background:{color}"></span>
    <span class="time" style={timeStyle}>約{info.time}</span>
  </div>
{/if}

<style>
  .front {
    position: absolute;
    /* 圓點對齊前緣像素座標 */
    transform: translate(-50%, -50%);
    pointer-events: none;
    z-index: 6;
    will-change: left, top;
  }
  .dot {
    display: block;
    width: 13px;
    height: 13px;
    border-radius: 50%;
    border: 2px solid #fff;
    box-shadow: 0 0 6px rgba(0, 0, 0, 0.55);
  }
  .time {
    position: absolute;
    left: 24px;
    top: 50%;
    transform: translateY(-50%);
    white-space: nowrap;
    font-family:
      system-ui,
      -apple-system,
      sans-serif;
    font-weight: 700;
    font-size: 1.35rem;
    letter-spacing: 0.02em;
    font-variant-numeric: tabular-nums;
    text-shadow:
      0 1px 4px rgba(0, 0, 0, 0.6),
      0 0 2px rgba(0, 0, 0, 0.75);
  }
</style>
