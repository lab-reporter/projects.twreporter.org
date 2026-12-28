<script lang="ts">
  import LineChart from '@lab-reporter/ddd-shared/components/line-chart/LineChart.svelte'
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import { createQuery } from '@tanstack/svelte-query'
  import { firstBatch } from '../../batches/first.ts'
  import { historicalElectionTabs } from '../../election-historical-data.ts'
  import ElectionGraphic from '../../ElectionGraphic.svelte'
  import { resolvePartyColor } from '../../party-colors.ts'
  import { lineChartOptions } from './options.ts'

  const { config, ratio }: Pick<ComponentProps, 'config' | 'ratio'> = $props()
  const history = createQuery(
    () => historicalElectionTabs.councilHistoricalResults.options,
  )
  const rows = $derived(history.data ?? [])
  const data = $derived(
    rows.flatMap(({ 政黨, ...years }) =>
      Object.entries(years).map(([year, seats]) => ({
        series: 政黨,
        x: Number(year),
        value: seats,
      })),
    ),
  )
  const colors = $derived(
    Object.fromEntries(
      rows.map(({ 政黨 }) => [
        政黨,
        `var(${resolvePartyColor(政黨).colorVar})`,
      ]),
    ),
  )
</script>

<ElectionGraphic
  batch={firstBatch}
  {config}
  {ratio}
  graphicKey="5-council-historical-results"
  error={history.error?.message}
  loading={history.isPending}
  empty={!data.length}
>
  {#snippet children(entry)}
    <LineChart
      {...lineChartOptions(entry)}
      {data}
      {colors}
      showAllXTicks
      yLabel="席次"
    />
  {/snippet}
</ElectionGraphic>
