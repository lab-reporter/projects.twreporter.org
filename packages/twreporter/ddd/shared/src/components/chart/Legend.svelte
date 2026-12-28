<script lang="ts">
  import type { Snippet } from 'svelte'
  import ChartSwatch from './ChartSwatch.svelte'
  import type { PointStyle } from './config.ts'

  type LegendItem = {
    label: string | null
    color: string
    symbol?: PointStyle
  }
  const {
    items,
    align,
    active,
    onhover,
    children,
  }: {
    items: readonly (LegendItem | null | undefined)[]
    align?: 'left' | 'center' | 'right'
    active?: string | readonly string[]
    onhover?: (label: string | undefined) => void
    children?: Snippet<[string]>
  } = $props()
  const visibleItems = $derived(
    items.filter(
      (item): item is LegendItem & { label: string } =>
        item != null && item.label != null && item.label.trim().length > 0,
    ),
  )
  let legendWidth = $state(0)
  let legendElement = $state<HTMLUListElement>()
  let touchedItem = $state<string>()
  function toggleItem(label: string) {
    touchedItem = touchedItem === label ? undefined : label
    onhover?.(touchedItem)
  }
  function clearTouch() {
    if (touchedItem === undefined) return
    touchedItem = undefined
    onhover?.(undefined)
  }
  const columnGap = 20
  let itemWidth = $state(0)
  const columns = $derived(
    Math.max(
      1,
      Math.min(
        visibleItems.length,
        Math.floor((legendWidth + columnGap) / (itemWidth + columnGap)),
      ),
    ),
  )
  const rowCount = $derived(Math.ceil(visibleItems.length / columns))
  const balancedColumns = $derived(
    Math.ceil(visibleItems.length / (rowCount || 1)),
  )
  const placements = $derived.by(() => {
    const result: { row: number; column: number }[] = []
    const base = Math.floor(visibleItems.length / (rowCount || 1))
    const extra = visibleItems.length % (rowCount || 1)
    for (let row = 0; row < rowCount; row++) {
      const count = base + (row >= rowCount - extra ? 1 : 0)
      for (let column = 0; column < count; column++) {
        result.push({
          row: row + 1,
          column: balancedColumns - count + 1 + column * 2,
        })
      }
    }
    return result
  })
  function measureItems(node: HTMLUListElement) {
    $effect(() => {
      visibleItems
      const frame = requestAnimationFrame(() => {
        itemWidth = Math.max(
          0,
          ...Array.from(
            node.children,
            (item) => item.getBoundingClientRect().width,
          ),
        )
      })
      return () => cancelAnimationFrame(frame)
    })
  }
</script>

<svelte:window
  onpointerdown={(event) => {
    if (legendElement && !event.composedPath().includes(legendElement))
      clearTouch()
  }}
/>

<ul
  class="legend"
  bind:this={legendElement}
  bind:clientWidth={legendWidth}
  use:measureItems
  style:--legend-columns={balancedColumns * 2}
  style:--legend-column-gap={`${columnGap}px`}
  aria-label="圖例"
  style:justify-content={align === undefined
    ? undefined
    : align === 'left'
      ? 'flex-start'
      : align === 'right'
        ? 'flex-end'
        : 'center'}
>
  {#each visibleItems as item, index (item.label)}
    <li
      role={onhover ? 'button' : undefined}
      tabindex={onhover ? 0 : undefined}
      aria-pressed={onhover ? touchedItem === item.label : undefined}
      onclick={() => {
        if (onhover) toggleItem(item.label)
      }}
      onkeydown={(event) => {
        if (!onhover) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          toggleItem(item.label)
        }
        if (event.key === 'Escape') clearTouch()
      }}
      style:--legend-row={placements[index]?.row}
      style:--legend-column={placements[index]?.column}
      style:opacity={active !== undefined &&
      (typeof active === 'string'
        ? active !== item.label
        : !active.includes(item.label))
        ? 0.25
        : 1}
      onpointerenter={(event) => {
        if (event.pointerType !== 'touch') onhover?.(item.label)
      }}
      onpointerleave={(event) => {
        if (event.pointerType !== 'touch') onhover?.(touchedItem)
      }}
      onpointercancel={clearTouch}
    >
      <ChartSwatch color={item.color} symbol={item.symbol} />
      {#if children}
        {@render children(item.label)}
      {:else}
        {item.label}
      {/if}
    </li>
  {/each}
</ul>

<style>
  .legend {
    display: flex;
    flex-wrap: balance;
    justify-content: var(--legend-align, center);
    gap: 6px var(--legend-column-gap);
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
    width: max-content;
    transition: opacity 150ms ease;
  }
  @supports not (flex-wrap: balance) {
    .legend {
      display: grid;
      grid-template-columns: repeat(var(--legend-columns), minmax(0, 1fr));
      column-gap: 5px;
    }
    li {
      grid-column: var(--legend-column) / span 2;
      grid-row: var(--legend-row);
      justify-self: center;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    li {
      transition: none;
    }
  }
</style>
