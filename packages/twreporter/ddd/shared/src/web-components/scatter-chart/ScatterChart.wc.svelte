<svelte:options customElement="twreporter-scatter-chart" />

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
  import ScatterChart from '../../components/scatter-chart/ScatterChart.svelte'
  import type { ComponentProps } from '../../components/types.ts'
  import {
    scatterChartConfigSchema,
    type ScatterChartConfig,
    type ScatterChartConfigInput,
  } from '../../components/scatter-chart/types.ts'

  const { src, config, ratio }: ComponentProps<ScatterChartConfigInput> =
    $props()

  function parse(
    csv: CSVData,
    {
      seriesColumn,
      labelColumn,
      xColumn,
      yColumn,
      tooltipTemplate,
      tooltipLeftText,
      tooltipRightText,
    }: ScatterChartConfig,
  ) {
    requireCsvColumns(csv, [
      seriesColumn ?? '',
      labelColumn ?? '',
      xColumn,
      yColumn,
    ])
    return csv.rows.map((row, index) => ({
      series: seriesColumn ? requiredCell(row, seriesColumn, index) : yColumn,
      label: labelColumn ? row[labelColumn].trim() || undefined : undefined,
      ...rowTooltipContent(row, {
        tooltipTemplate,
        tooltipLeftText,
        tooltipRightText,
      }),
      x: numericCell(row, xColumn, index),
      y: numericCell(row, yColumn, index),
    }))
  }
</script>

<Layout>
  <ChartGraphic
    name="twreporter-scatter-chart"
    schema={scatterChartConfigSchema}
    {src}
    {config}
    {ratio}
    {parse}
  >
    {#snippet children({ title, ...entry }, data, colors)}
      <ScatterChart
        {...entry}
        label={title || '散布圖'}
        {data}
        {colors}
        xDomain={[entry.xMin, entry.xMax]}
        yDomain={[entry.yMin, entry.yMax]}
      />
    {/snippet}
  </ChartGraphic>
</Layout>
