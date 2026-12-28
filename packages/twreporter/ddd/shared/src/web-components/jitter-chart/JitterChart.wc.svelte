<svelte:options customElement="twreporter-jitter-chart" />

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
  import JitterChart from '../../components/jitter-chart/JitterChart.svelte'
  import type { ComponentProps } from '../../components/types.ts'
  import {
    jitterChartConfigSchema,
    type JitterChartConfig,
    type JitterChartConfigInput,
  } from '../../components/jitter-chart/types.ts'

  const { src, config, ratio }: ComponentProps<JitterChartConfigInput> =
    $props()

  function parse(
    csv: CSVData,
    {
      categoryColumn,
      groupColumn,
      seriesColumn,
      legendStyleColumn,
      labelColumn,
      tooltipTemplate,
      tooltipLeftText,
      tooltipRightText,
      valueColumn,
      valueScale,
      yMin,
      yMax,
      annotations,
    }: JitterChartConfig,
  ) {
    requireCsvColumns(csv, [
      categoryColumn,
      groupColumn ?? '',
      seriesColumn ?? '',
      legendStyleColumn ?? '',
      labelColumn ?? '',
      valueColumn,
    ])
    if (yMin !== undefined && yMax !== undefined && yMin >= yMax)
      throw new Error('數值軸最大值須大於最小值。')
    if (
      valueScale === 'log' &&
      ((yMin !== undefined && yMin <= 0) ||
        (yMax !== undefined && yMax <= 0) ||
        annotations.some((line) => line.type !== 'median' && line.value <= 0))
    )
      throw new Error('使用對數刻度時，軸範圍和參考線的數值須大於 0。')
    return csv.rows.map((row, index) => {
      const value = numericCell(row, valueColumn, index)
      if (valueScale === 'log' && value <= 0)
        throw new Error(
          `使用對數刻度時，第 ${index + 1} 筆資料的「${valueColumn}」須大於 0。`,
        )
      return {
        category: requiredCell(row, categoryColumn, index),
        group: groupColumn ? row[groupColumn].trim() : undefined,
        series: seriesColumn
          ? requiredCell(row, seriesColumn, index)
          : undefined,
        styleSeries: legendStyleColumn
          ? requiredCell(row, legendStyleColumn, index)
          : undefined,
        label: labelColumn ? row[labelColumn].trim() || undefined : undefined,
        ...rowTooltipContent(row, {
          tooltipTemplate,
          tooltipLeftText,
          tooltipRightText,
        }),
        value,
      }
    })
  }
</script>

<Layout>
  <ChartGraphic
    name="twreporter-jitter-chart"
    schema={jitterChartConfigSchema}
    {src}
    {config}
    {ratio}
    {parse}
  >
    {#snippet children(entry, data, colors)}
      <JitterChart
        {...entry}
        label={entry.title || '抖動散布圖'}
        {data}
        {colors}
      />
    {/snippet}
  </ChartGraphic>
</Layout>
