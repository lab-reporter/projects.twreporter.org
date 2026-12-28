import { z } from 'zod'
import { defineEditor, editorField } from '../../utils/graphic/config-schema.ts'
import { barChartDefaults as defaults } from '../chart/defaults.ts'
import {
  type AnnotationLineConfig,
  type TooltipRow,
  baseChartSchema,
  chartGroups,
  column,
  groupColumn,
  optionalColumn,
  valueColumn,
} from '../chart/config.ts'

export const barChartModeSchema = z.enum([
  'grouped',
  'stacked',
  'stacked-percent',
])
export type BarChartMode = z.infer<typeof barChartModeSchema>
export const barChartGroupGapSchema = z
  .number()
  .nonnegative()
  .meta({ title: '組間距（px）' })
export const barChartValuePositionSchema = editorField(
  z
    .enum(['auto', 'left', 'center', 'right', 'outside', 'stretch'])
    .default('auto')
    .meta({ title: '數值位置' }),
  {
    widget: 'radio',
    enumNames: {
      auto: '自動',
      left: '左／下',
      center: '置中',
      right: '右／上',
      outside: '外側',
      stretch: '兩端',
    },
    placeholder: '自動',
  },
)
export const barChartShowValuesSchema = z
  .boolean()
  .meta({ title: '顯示長條數值' })
export const barChartShowTotalsSchema = z
  .boolean()
  .meta({ title: '顯示堆疊總值' })
export const barChartAxisFontSizeSchema = z.number().min(8).max(48).optional()

export const barChartGapSchema = z
  .number()
  .nonnegative()
  .meta({ title: '長條間距（px）' })

export const barChartOrientationSchema = z.enum(['vertical', 'horizontal'])

export type BarChartOrientation = z.infer<typeof barChartOrientationSchema>

export type BarChartAnnotation = AnnotationLineConfig

export type BarChartBar = {
  axisValue?: number
  series: string
  tooltip?: string
  tooltipRows?: readonly TooltipRow[]
  totalLabel?: string
  value: number
  valueLabel?: string
  valuePosition?: 'left' | 'right' | 'center' | 'outside'
  outsideValueLabel?: string
  valueLabels?: readonly {
    text: string
    position: 'left' | 'right' | 'center' | 'outside'
  }[]
  label?: string
}

export type BarChartGroup = {
  label?: string
  emphasized?: boolean
  gapAfter?: number
  separatorAfter?: boolean
  bars: readonly BarChartBar[]
}

export type BarChartProps = {
  sortOrder?: 'original' | 'ascending' | 'descending'
  sortBy?: string
  hoverFocusXAxis?: boolean
  hoverFocusYAxis?: boolean
  showXGrid?: boolean
  showTooltip?: boolean
  xAxisPosition?: 'top' | 'bottom'
  valueTicks?: readonly { value: number; label: string }[]
  label: string
  groups: readonly BarChartGroup[]
  orientation?: BarChartOrientation
  mobileOrientation?: BarChartOrientation | 'default'
  mode?: BarChartMode
  chartBackdrop?: boolean
  barGap?: number
  groupGap?: number
  showXAxis?: boolean
  showValues?: boolean
  hiddenValueLabels?: BarChartConfig['hiddenValueLabels']
  valueSeries?: readonly string[]
  valueTopN?: number
  showTotals?: boolean
  valuePosition?: 'auto' | 'left' | 'right' | 'center' | 'outside' | 'stretch'
  xAxisFontSize?: number
  yAxisFontSize?: number
  mobileXTickCount?: number
  mobileYTickCount?: number
  showLegend?: boolean
  axisLabel?: string
  colors?: Readonly<Record<string, string>>
  annotations?: readonly BarChartAnnotation[]
  valueSuffix?: string
  useChineseNumber?: BarChartConfig['useChineseNumber']
  formatValue?: (value: number) => string
}

const valueLabelSchema = defineEditor(
  z.object({
    column: column.meta({ title: '資料欄位' }),
    position: z
      .enum(['left', 'center', 'right', 'outside'])
      .meta({ title: '位置' }),
  }),
  {
    fields: {
      position: {
        widget: 'radio',
        enumNames: {
          left: '左／下',
          center: '置中',
          right: '右／上',
          outside: '外側',
        },
      },
    },
  },
)

const config = baseChartSchema
  .extend({
    seriesColumn: column.default(defaults.seriesColumn).meta({ title: '系列' }),
    valueColumn,
    groupColumn,
    labelColumn: optionalColumn.meta({ title: '長條標籤' }),
    mode: barChartModeSchema.default(defaults.mode).meta({ title: '呈現方式' }),
    orientation: barChartOrientationSchema
      .default(defaults.orientation)
      .meta({ title: '方向' }),
    mobileOrientation: z
      .enum(['default', 'vertical', 'horizontal'])
      .default('default')
      .meta({ title: '手機版方向' }),
    barGap: barChartGapSchema.default(defaults.barGap),
    groupGap: barChartGroupGapSchema.default(defaults.groupGap),
    showValues: barChartShowValuesSchema.default(defaults.showValues),
    hiddenValueLabels: z
      .array(
        defineEditor(
          z.object({
            series: z.string().trim().min(1).meta({ title: '系列' }),
            group: z.string().trim().optional().meta({ title: '群組（選填）' }),
            label: z
              .string()
              .trim()
              .optional()
              .meta({ title: '長條標籤（選填）' }),
          }),
          {},
        ),
      )
      .optional()
      .meta({
        title: '隱藏數值的系列',
        description:
          '只填系列會隱藏該系列的所有數值標籤。可加填群組或長條標籤來限定範圍。',
      }),
    showTotals: barChartShowTotalsSchema.default(defaults.showTotals),
    totalLabelColumn: optionalColumn.meta({
      title: '堆疊總值資料欄位',
      description: '選填；同一長條的資料列請填入相同總值，留空則加總原始數值。',
    }),
    valuePosition: barChartValuePositionSchema,
    valueLabels: z.array(valueLabelSchema).max(2).optional().meta({
      title: '自訂數值標籤',
      description: '最多兩個，位置請錯開',
    }),
    xAxisFontSize: barChartAxisFontSizeSchema.meta({ title: 'X 軸字級（px）' }),
    yAxisFontSize: barChartAxisFontSizeSchema.meta({ title: 'Y 軸字級（px）' }),
    axisLabel: z.string().optional().meta({ title: '數值軸標籤' }),
  })
  .meta({ title: '長條圖設定' })

export const barChartConfigSchema = defineEditor(config, {
  fields: {
    seriesColors: { csvHints: { series: { column: 'seriesColumn' } } },
    orientation: {
      widget: 'radio',
      enumNames: { vertical: '直向', horizontal: '橫向' },
    },
    mobileOrientation: {
      widget: 'radio',
      enumNames: { default: '跟隨預設', vertical: '直向', horizontal: '橫向' },
    },
    mode: {
      widget: 'radio',
      enumNames: {
        grouped: '一般／分組',
        stacked: '堆疊',
        'stacked-percent': '百分比堆疊',
      },
    },
    showTotals: { showWhen: { mode: ['stacked', 'stacked-percent'] } },
    totalLabelColumn: { showWhen: { mode: ['stacked', 'stacked-percent'] } },
    valuePosition: { showWhen: { showValues: true } },
    hiddenValueLabels: {
      showWhen: { showValues: true },
      csvHints: {
        series: { column: 'seriesColumn' },
        group: { column: 'groupColumn' },
        label: { column: 'labelColumn' },
      },
    },
    valueLabels: { showWhen: { showValues: true }, titleKey: 'column' },
    xAxisFontSize: { placeholder: '自動' },
    yAxisFontSize: { placeholder: '自動' },
  },
  groups: chartGroups({
    data: [
      ['seriesColumn', 'valueColumn'],
      ['groupColumn', 'labelColumn'],
    ],
    style: {
      title: '長條樣式',
      rows: [
        'orientation',
        'mobileOrientation',
        'mode',
        ['barGap', 'groupGap'],
      ],
    },
    labels: [
      ['showValues', 'showTotals'],
      'totalLabelColumn',
      'valuePosition',
      'valueLabels',
      'hiddenValueLabels',
    ],
    axes: [
      'showXAxis',
      ['axisLabel', 'valueSuffix'],
      'useChineseNumber',
      ['xAxisFontSize', 'yAxisFontSize'],
      'annotations',
    ],
  }),
})

export type BarChartConfigInput = z.input<typeof barChartConfigSchema>
export type BarChartConfig = z.infer<typeof barChartConfigSchema>
