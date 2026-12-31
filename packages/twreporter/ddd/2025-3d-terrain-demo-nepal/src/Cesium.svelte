<script lang="ts">
  import { ScrollerBase } from '@reuters-graphics/graphics-components'
  import DOMPurify from 'dompurify'
  import CardContent from './components/CardContent.svelte'
  import Loading from './components/Loading.svelte'
  import FloodOverlay from './components/FloodOverlay.svelte'
  import { CardState } from './lib/card.svelte'
  import { FloodFlow } from './lib/flood.svelte'
  import { useCesium } from './lib/runes/cesium.svelte'

  let { containerId, docId }: { containerId: string; docId?: string } = $props()

  let mapElement: HTMLDivElement | undefined = $state()

  const cesium = useCesium({
    getContainer: () => mapElement,
    docId,
  })
  let viewer = $derived(cesium.viewer)
  let contentQuery = $derived(cesium.query)

  let content = $derived(contentQuery?.data)

  // 全域影像來源標註（地圖左下角小字）：只保留連結與少數行內標籤，防止 XSS。
  let imageryCredit = $derived(content?.imageryCredit)
  let imageryCreditSize = $derived(content?.imageryCreditSize)
  function sanitizeCredit(html: string): string {
    return DOMPurify.sanitize(html, {
      ALLOWED_TAGS: ['a', 'strong', 'em', 'br', 'span'],
      ALLOWED_ATTR: ['href', 'target', 'rel'],
    })
  }

  const cardState = new CardState({
    getViewer: () => viewer,
    getContent: () => content,
    getVisible: () => cesium.visible,
  })

  // 洪流流動視覺化（floodFlow）：與 CardState 共用 viewer 與捲動狀態。
  const flood = new FloodFlow({
    getViewer: () => viewer,
    getContent: () => content,
    getActiveIndex: () => cardState.activeIndex,
    getScrollOffset: () => cardState.scrollOffset,
  })

  // Inspect content from ArchieML in development
  $inspect(content)

  // 開發模式除錯掛鉤（production build 會被 tree-shake 掉）
  if (import.meta.env.DEV) {
    ;(window as unknown as Record<string, unknown>).__cardState = cardState
  }
</script>

{#if cardState.hasCards}
  <ScrollerBase
    top={0}
    threshold={0.4}
    bottom={1}
    bind:index={cardState.activeIndex}
    bind:offset={cardState.scrollOffset}
    query="div.step"
  >
    {#snippet backgroundSnippet()}
      <div class="background">
        {#if contentQuery.isLoading}
          <div class="loading-screen"><Loading /></div>
        {/if}
        <div bind:this={mapElement} id={containerId} class="map"></div>
        <FloodOverlay {flood} {content} />
        {#if imageryCredit}
          <div
            class="imagery-credit"
            style:font-size={imageryCreditSize ?? undefined}
          >
            {@html sanitizeCredit(imageryCredit)}
          </div>
        {/if}
      </div>
    {/snippet}

    {#snippet foregroundSnippet()}
      {#each cardState.cards as card}
        <div class="step">
          <CardContent
            {card}
            cardStyle={content?.cardStyle}
            waterIndex={cardState.waterLevelIndex}
            onWaterChange={(i) => (cardState.waterLevelIndex = i)}
          />
        </div>
      {/each}
    {/snippet}
  </ScrollerBase>
{:else}
  <div class="background">
    {#if contentQuery.isLoading}
      <div class="loading-screen"><Loading /></div>
    {/if}
  </div>
{/if}

<style>
  :global(svelte-scroller-background-container) {
    pointer-events: auto !important;
    will-change: auto !important;
    /* 洪流浮層以絕對定位、依前緣像素座標擺放，靠近右緣時的圓點/時間標籤會超出
       視口寬度，導致整頁可左右拖動、版面跑動。於容器層級夾住水平溢出。 */
    overflow-x: hidden;
  }

  :global(svelte-scroller-foreground) {
    pointer-events: none;
  }

  .background {
    height: 100vh;
    width: 100%;
    position: relative;
    /* 夾住洪流浮層等絕對定位子元素的水平溢出，避免整頁被撐寬、可左右拖動 */
    overflow: hidden;
  }

  .step {
    pointer-events: auto;
  }

  .map {
    height: 100%;
  }

  .loading-screen {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.8);
    color: white;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.5rem;
    z-index: 10;
  }

  :global(.cesium-viewer) {
    height: 100%;
  }

  /* 全域影像來源標註：地圖左下角低調小字，半透明底方便在各種影像上都看得清。
     字級預設 0.7rem，可由 Doc 的 imageryCreditSize 以行內 style 覆蓋。 */
  .imagery-credit {
    position: absolute;
    right: 8px;
    bottom: 8px;
    z-index: 5;
    max-width: 72%;
    padding: 3px 8px;
    border-radius: 3px;
    background: rgba(0, 0, 0, 0.45);
    color: rgba(255, 255, 255, 0.85);
    font-size: 0.7rem;
    line-height: 1.4;
    text-align: right;
    /* 背景容器 pointer-events 為 auto，連結可點；此處明確保留 */
    pointer-events: auto;
  }

  .imagery-credit :global(a) {
    color: inherit;
    text-decoration: underline;
  }
</style>
