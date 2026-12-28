<svelte:options customElement="twreporter-bar-chart" />

<script lang="ts">
  import Layout from '../../components/layout/Layout.svelte'
  import type { ComponentProps } from '../../components/types.ts'
  import BarChart from '../../components/bar-chart/BarChart.svelte'
  import ChartGraphic from '../../components/chart/ChartGraphic.svelte'
  import { parseBarChartCsv } from './data.ts'
  import {
    barChartConfigSchema,
    type BarChartConfigInput,
  } from '../../components/bar-chart/types.ts'

  const { src, config, ratio }: ComponentProps<BarChartConfigInput> = $props()
</script>

<Layout>
  <ChartGraphic
    name="twreporter-bar-chart"
    schema={barChartConfigSchema}
    {src}
    {config}
    {ratio}
    parse={parseBarChartCsv}
  >
    {#snippet children(entry, groups, colors)}
      <BarChart {...entry} label={entry.title || '長條圖'} {groups} {colors} />
    {/snippet}
  </ChartGraphic>
</Layout>
