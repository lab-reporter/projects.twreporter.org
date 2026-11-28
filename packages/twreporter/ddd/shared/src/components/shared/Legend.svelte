<script lang="ts">
  import type { Snippet } from 'svelte'
  const {
    items,
    align,
    active,
    onhover,
    children,
  }: {
    items: readonly (
      | { label: string | null; color: string }
      | null
      | undefined
    )[]
    align?: 'left' | 'center' | 'right'
    active?: string | readonly string[]
    onhover?: (label: string | undefined) => void
    children?: Snippet<[string]>
  } = $props()
  const visibleItems = $derived(
    items.filter(
      (item): item is { label: string; color: string } =>
        item != null && item.label != null && item.label.trim().length > 0,
    ),
  )
  let legendWidth = $state(0)
  let itemWidth = $state(0)
  const columns = $derived(
    Math.max(
      1,
      Math.min(
        visibleItems.length,
        Math.floor((legendWidth + 20) / (itemWidth + 20)),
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

<ul
  class="legend"
  bind:clientWidth={legendWidth}
  use:measureItems
  style:--legend-columns={balancedColumns * 2}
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
      onpointerleave={() => onhover?.(undefined)}
      onpointercancel={() => onhover?.(undefined)}
    >
      <span style:background-color={item.color}></span>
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
    gap: 6px 20px;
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
  span {
    width: 1em;
    height: 1em;
    border-radius: 2px;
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
