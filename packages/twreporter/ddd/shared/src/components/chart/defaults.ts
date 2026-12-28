export const chartDefaults = {
  title: '',
  footnotes: [],
  wide: false,
  backdrop: true,
  chartBackdrop: false,
  seriesColors: [],
  annotations: [],
  showLegend: true,
  showTooltip: true,
  showXAxis: true,
  hoverFocusXAxis: true,
  hoverFocusYAxis: true,
  valueColumn: 'value',
  useChineseNumber: 'never' as const,
  yLabelHorizontalTexts: [],
}

export const barChartDefaults = {
  ...chartDefaults,
  seriesColumn: 'series',
  orientation: 'vertical' as const,
  mode: 'grouped' as const,
  barGap: 4,
  groupGap: 10,
  showValues: true,
  showTotals: true,
}

export const axisDefaults = {
  ...chartDefaults,
  xColumn: 'x',
  showYAxis: true,
  showYGrid: true,
  yTickCount: 5,
}

export const lineChartDefaults = {
  ...axisDefaults,
  showXGrid: false,
  xTickCount: 6,
  showArea: false,
  showTooltipValue: true,
  showValue: false,
  gridHover: true,
  showAllXTicks: false,
  connectGaps: true,
  gapDasharray: '1 10',
  lineWidth: 4,
  linePointRadius: 4.5,
}

export const pointDefaults = {
  ...axisDefaults,
  showXGrid: true,
  pointRadius: 4,
  pointOpacity: 0.8,
}

export const scatterChartDefaults = {
  ...pointDefaults,
  yColumn: 'y',
  xTickCount: 5,
  showTrendLine: false,
  tooltipSwatch: true,
}

export const jitterChartDefaults = {
  ...pointDefaults,
  categoryColumn: 'category',
  stackVertically: false,
  valueScale: 'linear' as const,
  useChineseNumber: 'mobile' as const,
  seriesStyles: [],
}
