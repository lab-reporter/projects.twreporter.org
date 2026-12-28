<script lang="ts">
  import ChartSwatch from './ChartSwatch.svelte'
  import type { PointStyle, TooltipRow } from './config.ts'

  type DisplayRow = TooltipRow & { color?: string; symbol?: PointStyle }
  type Entry = {
    tooltip?: string
    tooltipRows?: readonly TooltipRow[]
    fallbackRows: readonly DisplayRow[]
    color?: string
  }

  const {
    rows = [],
    entries,
    removeLineBreaks = false,
  }: {
    rows?: readonly DisplayRow[]
    entries?: readonly Entry[]
    removeLineBreaks?: boolean
  } = $props()
  const displayRows = $derived.by(() => {
    const resolved: readonly DisplayRow[] = entries
      ? entries.flatMap((entry) =>
          entry.tooltip || entry.tooltipRows?.length
            ? [
                ...(entry.tooltip
                  ? [{ label: entry.tooltip, color: entry.color }]
                  : []),
                ...(entry.tooltipRows ?? []),
              ]
            : entry.fallbackRows,
        )
      : rows
    return removeLineBreaks
      ? resolved.map((row) => ({
          ...row,
          label: row.label.replace(/\r\n|\r|\n/g, ''),
          value: row.value?.replace(/\r\n|\r|\n/g, ''),
        }))
      : resolved
  })
  const hasValues = $derived(displayRows.some((row) => row.value !== undefined))
</script>

<div class="tooltip-rows" class:with-values={hasValues}>
  {#each displayRows as row}
    <div class="legend">
      {#if row.color}
        <ChartSwatch color={row.color} symbol={row.symbol} />
      {/if}
      <span class="label">{row.label}</span>
    </div>
    {#if row.value !== undefined}
      <span class="value">{row.value}</span>
    {:else if hasValues}
      <span aria-hidden="true"></span>
    {/if}
  {/each}
</div>

<style>
  .tooltip-rows {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: center;
    gap: 2px 4px;
  }
  .with-values {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .legend {
    display: flex;
    align-items: center;
    min-width: 0;
    gap: 4px;
  }
  .with-values .legend {
    padding-inline-end: 8px;
  }
  .label {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .value {
    margin-left: 4px;
    padding-left: 6px;
    border-left: 1px solid var(--neutral-gray-200, #ddd);
    text-align: right;
    font-variant-numeric: tabular-nums;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
