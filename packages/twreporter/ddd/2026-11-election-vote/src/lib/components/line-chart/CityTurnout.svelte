<script lang="ts">
  import { lineChartOptions } from './options.ts'
  import LineChart from '@lab-reporter/ddd-shared/components/line-chart/LineChart.svelte'
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import { createQuery } from '@tanstack/svelte-query'
  import { secondBatch } from '../../batches/second.ts'
  import { historicalElectionTabs } from '../../election-historical-data.ts'
  import ElectionGraphic from '../../ElectionGraphic.svelte'

  const {
    config,
    ratio,
    taipei = false,
  }: Pick<ComponentProps, 'config' | 'ratio'> & { taipei?: boolean } = $props()
  const cityHistory = createQuery(() => ({
    ...historicalElectionTabs.mayorTurnoutHistory.options,
    enabled: !taipei,
  }))
  const taipeiHistory = createQuery(() => ({
    ...historicalElectionTabs.taipeiMayorTurnoutHistory.options,
    enabled: taipei,
  }))
  const history = $derived(taipei ? taipeiHistory : cityHistory)
  const series = $derived(taipei ? '台北市長投票率' : '縣市長投票率')
  const rows = $derived(
    taipei
      ? (taipeiHistory.data ?? []).map((row) => ({
          label: row.屆次,
          rate: row['台北市長投票率（%）'],
        }))
      : (cityHistory.data ?? []).map((row) => ({
          label: row.屆次,
          rate: row['縣市長投票率（%）'],
        })),
  )
  const data = $derived(
    rows.map(({ rate }, index) => ({
      series,
      x: index,
      value: rate.value,
      valueLabel: `${rate.text}%`,
    })),
  )
  let chartWidth = $state(0)
  const mobileValuePoints = $derived.by(() => {
    const valid = data.filter(
      (point) => point.value !== null && Number.isFinite(point.value),
    )
    const ranked = [...valid].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
    return new Set([ranked[0]?.x, ranked.at(-1)?.x, valid.at(-1)?.x])
  })
</script>

<ElectionGraphic
  batch={secondBatch}
  {config}
  {ratio}
  graphicKey={taipei ? '2-taipei-turnout' : '1-city-turnout'}
  error={history.error?.message}
  loading={history.isPending}
  empty={!data.length}
>
  {#snippet children(entry)}
    <div class="chart-container" bind:clientWidth={chartWidth}>
      <LineChart
        {...lineChartOptions(entry)}
        showValue={taipei && chartWidth > 0 && chartWidth <= 580
          ? (_series, x) => entry.showValue === true && mobileValuePoints.has(x)
          : entry.showValue}
        yLabel="投票率（%）"
        {data}
        colors={{ [series]: 'var(--elec-red)' }}
        showAllXTicks
        formatX={(value) => rows[value]?.label ?? ''}
        formatValue={(value) => `${value}%`}
        tooltipLabel={taipei
          ? (_series, x) =>
              taipeiHistory.data?.[x]?.該屆當選人.trim() || undefined
          : undefined}
      />
    </div>
  {/snippet}
</ElectionGraphic>

<style>
  .chart-container {
    height: var(--city-turnout-height, auto);
    --line-chart-aspect-ratio: var(--city-turnout-aspect-ratio, 4 / 3);
  }
</style>
