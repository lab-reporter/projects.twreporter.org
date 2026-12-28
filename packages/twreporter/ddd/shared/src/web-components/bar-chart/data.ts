import {
  numericCell,
  requiredCell,
  requireCsvColumns,
  rowTooltipContent,
  type CSVData,
} from '../../utils/graphic/fetchers.ts'
import type {
  BarChartBar,
  BarChartGroup,
  BarChartConfig,
} from '../../components/bar-chart/types.ts'

export function parseBarChartCsv(
  csv: CSVData,
  {
    seriesColumn,
    valueColumn,
    groupColumn,
    labelColumn,
    tooltipTemplate,
    tooltipLeftText,
    tooltipRightText,
    valueLabels,
    totalLabelColumn,
    mode,
  }: Pick<
    BarChartConfig,
    | 'seriesColumn'
    | 'valueColumn'
    | 'groupColumn'
    | 'labelColumn'
    | 'tooltipTemplate'
    | 'tooltipLeftText'
    | 'tooltipRightText'
    | 'valueLabels'
    | 'totalLabelColumn'
    | 'mode'
  >,
): BarChartGroup[] {
  requireCsvColumns(csv, [
    seriesColumn,
    valueColumn,
    groupColumn ?? '',
    labelColumn ?? '',
    totalLabelColumn ?? '',
    ...(valueLabels ?? []).map((label) => label.column),
  ])

  const groups = new Map<string, BarChartBar[]>()
  const totalLabels = new Map<string, Map<string, string>>()
  for (const [index, row] of csv.rows.entries()) {
    const series = requiredCell(row, seriesColumn, index)
    const value = numericCell(row, valueColumn, index)
    const group = groupColumn ? row[groupColumn].trim() : ''
    const label = labelColumn ? row[labelColumn].trim() : ''
    const totalLabel = totalLabelColumn ? row[totalLabelColumn].trim() : ''
    if (totalLabel && mode !== 'grouped') {
      let groupTotals = totalLabels.get(group)
      if (!groupTotals) totalLabels.set(group, (groupTotals = new Map()))
      const previous = groupTotals.get(label)
      if (previous !== undefined && previous !== totalLabel)
        throw new Error(
          `第 ${index + 2} 列的堆疊總值與同一長條的其他資料列不一致`,
        )
      groupTotals.set(label, totalLabel)
    }
    const bar: BarChartBar = {
      series,
      value,
      label: label || undefined,
      totalLabel: totalLabel || undefined,
      ...rowTooltipContent(row, {
        tooltipTemplate,
        tooltipLeftText,
        tooltipRightText,
      }),
      ...(valueLabels?.length
        ? {
            valueLabels: valueLabels.map(({ column, position }) => ({
              text: row[column].trim(),
              position,
            })),
          }
        : {}),
    }
    const bars = groups.get(group)
    if (bars) bars.push(bar)
    else groups.set(group, [bar])
  }
  return Array.from(groups, ([label, bars]) => ({
    label: label || undefined,
    bars,
  }))
}
