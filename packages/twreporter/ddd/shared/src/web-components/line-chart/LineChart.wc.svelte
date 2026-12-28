<svelte:options customElement="twreporter-line-chart" />

<script lang="ts">
  import {
    requireCsvColumns,
    numericCell,
    requiredCell,
    rowTooltipContent,
    type CSVData,
  } from '../../utils/graphic/fetchers.ts'
  import ChartGraphic from '../../components/chart/ChartGraphic.svelte'
  import Layout from '../../components/layout/Layout.svelte'
  import LineChart from '../../components/line-chart/LineChart.svelte'
  import type { ComponentProps } from '../../components/types.ts'
  import {
    lineChartConfigSchema,
    type LineChartConfig,
    type LineChartConfigInput,
  } from '../../components/line-chart/types.ts'

  const { src, config, ratio }: ComponentProps<LineChartConfigInput> = $props()

  function parse(
    csv: CSVData,
    {
      seriesColumn,
      xColumn,
      valueColumn,
      tooltipTemplate,
      tooltipLeftText,
      tooltipRightText,
    }: LineChartConfig,
  ) {
    requireCsvColumns(csv, [seriesColumn ?? '', xColumn, valueColumn])
    return csv.rows.map((row, index) => ({
      series: seriesColumn
        ? requiredCell(row, seriesColumn, index)
        : valueColumn,
      x: numericCell(row, xColumn, index),
      ...rowTooltipContent(row, {
        tooltipTemplate,
        tooltipLeftText,
        tooltipRightText,
      }),
      value: row[valueColumn].trim()
        ? numericCell(row, valueColumn, index)
        : null,
    }))
  }
</script>

<Layout>
  <ChartGraphic
    name="twreporter-line-chart"
    schema={lineChartConfigSchema}
    {src}
    {config}
    {ratio}
    {parse}
  >
    {#snippet children(entry, data, colors)}
      <LineChart
        {...entry}
        label={entry.title || '折線圖'}
        {data}
        {colors}
        yDomain={[entry.yMin, entry.yMax]}
        formatX={(value) => `${value}${entry.xSuffix ?? ''}`}
      />
    {/snippet}
  </ChartGraphic>
</Layout>
