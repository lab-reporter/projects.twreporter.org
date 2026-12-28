import { z } from 'zod'
import { defineEditor } from '../../utils/graphic/config-schema.ts'
import { scatterChartDefaults as defaults } from '../chart/defaults.ts'
import {
  chartGroups,
  column,
  createChartConfigSchema,
  pointFields,
  pointStyleRow,
  tickCountRow,
  tooltipField,
  valueAxisRows,
  xTickCountSchema,
  xyAxisRows,
  xyFields,
} from '../chart/config.ts'

const config = createChartConfigSchema('散布圖設定', {
  yColumn: column.default(defaults.yColumn).meta({ title: 'Y 軸' }),
  ...xyFields,
  ...pointFields,
  xMin: z.number().optional().meta({ title: 'X 軸最小值' }),
  xMax: z.number().optional().meta({ title: 'X 軸最大值' }),
  xTickCount: xTickCountSchema.default(defaults.xTickCount),
  showTrendLine: z
    .boolean()
    .default(defaults.showTrendLine)
    .meta({ title: '顯示線性趨勢線' }),
  tooltipXLabel: z.string().optional().meta({ title: 'Tooltip 的 X 軸標籤' }),
  tooltipYLabel: z.string().optional().meta({ title: 'Tooltip 的 Y 軸標籤' }),
  tooltipSwatch: z
    .boolean()
    .default(defaults.tooltipSwatch)
    .meta({ title: '顯示 Tooltip 色塊' }),
})

export const scatterChartConfigSchema = defineEditor(config, {
  fields: {
    seriesColors: {
      csvHints: {
        series: { column: 'seriesColumn', fallbackHeader: 'yColumn' },
      },
    },
    tooltipTemplate: tooltipField,
    tooltipLeftText: tooltipField,
    tooltipRightText: tooltipField,
    tooltipXLabel: tooltipField,
    tooltipYLabel: tooltipField,
    tooltipSwatch: tooltipField,
  },
  groups: chartGroups({
    data: [
      ['xColumn', 'yColumn'],
      ['seriesColumn', 'labelColumn'],
    ],
    style: {
      title: '散布點與趨勢線',
      rows: [pointStyleRow, 'showTrendLine'],
    },
    axes: [...xyAxisRows, ['xMin', 'xMax'], tickCountRow, ...valueAxisRows],
    interaction: [
      ['showTooltip', 'tooltipSwatch'],
      ['tooltipXLabel', 'tooltipYLabel'],
    ],
  }),
})

export type ScatterChartConfigInput = z.input<typeof scatterChartConfigSchema>
export type ScatterChartConfig = z.infer<typeof scatterChartConfigSchema>
