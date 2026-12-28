import { z } from 'zod'
import { defineEditor, editorField } from '../../utils/graphic/config-schema.ts'
import { jitterChartDefaults as defaults } from '../chart/defaults.ts'
import {
  annotationLineSchema,
  axisRows,
  chartGroups,
  column,
  createChartConfigSchema,
  groupColumn,
  legendRows,
  optionalColumn,
  pointFields,
  pointStyleRow,
  seriesStyleSchema,
  tooltipField,
  useChineseNumberSchema,
  valueAxisRows,
  valueColumn,
} from '../chart/config.ts'

export const jitterAnnotationSchema = z.discriminatedUnion('type', [
  defineEditor(
    annotationLineSchema
      .extend({
        type: editorField(z.literal('line').optional(), { widget: 'hidden' }),
      })
      .meta({ title: '固定數值' }),
    { order: ['type', 'value', 'label'] },
  ),
  z
    .object({
      type: editorField(z.literal('median'), { widget: 'hidden' }),
      label: z.string().optional().meta({
        title: '中位數標籤',
        description:
          '用 {{value}} 帶入各類別的中位數，{{value::,.1f}} 顯示到小數 1 位。',
      }),
    })
    .meta({ title: '各類別中位數' }),
])
export type JitterAnnotation = z.infer<typeof jitterAnnotationSchema>
const valueScale = z.enum(['linear', 'log'])

const config = createChartConfigSchema(
  '抖動散布圖設定',
  {
    categoryColumn: column
      .default(defaults.categoryColumn)
      .meta({ title: '類別' }),
    groupColumn,
    valueColumn,
    seriesColumn: optionalColumn.meta({
      title: '配色',
    }),
    legendStyleColumn: optionalColumn.meta({
      title: '圓點樣式',
    }),
    seriesStyles: z
      .array(seriesStyleSchema)
      .default(defaults.seriesStyles)
      .meta({
        title: '系列樣式',
      }),
    valueScale: valueScale.default(defaults.valueScale).meta({
      title: '數值軸刻度',
      description: '對數刻度的數值、軸範圍與參考線皆須大於 0',
    }),
    stackVertically: z
      .boolean()
      .default(defaults.stackVertically)
      .meta({ title: '垂直排列類別與分組' }),
    ...pointFields,
    useChineseNumber: useChineseNumberSchema.default(defaults.useChineseNumber),
    annotations: z
      .array(jitterAnnotationSchema)
      .default(defaults.annotations)
      .meta({
        title: '參考線',
      }),
  },
  '數值軸',
)

export const jitterChartConfigSchema = defineEditor(config, {
  fields: {
    tooltipTemplate: tooltipField,
    tooltipLeftText: tooltipField,
    tooltipRightText: tooltipField,
    seriesColumn: { placeholder: '依類別' },
    legendStyleColumn: { placeholder: '全用實心圓' },
    seriesColors: {
      csvHints: {
        series: { column: 'seriesColumn', fallbackColumn: 'categoryColumn' },
      },
    },
    seriesStyles: {
      showWhen: 'legendStyleColumn',
      titleKey: 'series',
      csvHints: { series: { column: 'legendStyleColumn' } },
    },
    valueScale: { widget: 'radio', enumNames: { linear: '線性', log: '對數' } },
    annotations: { titleKey: 'label' },
  },
  groups: chartGroups({
    data: [
      ['categoryColumn', 'valueColumn'],
      ['groupColumn', 'labelColumn'],
      ['seriesColumn', 'legendStyleColumn'],
    ],
    style: {
      title: '圓點與排列',
      rows: [pointStyleRow, 'stackVertically', 'valueScale'],
    },
    legend: { title: '圖例與系列樣式', rows: [...legendRows, 'seriesStyles'] },
    axes: [...axisRows, 'yTickCount', ...valueAxisRows],
    interaction: ['showTooltip'],
  }),
})

export type JitterChartConfigInput = z.input<typeof jitterChartConfigSchema>
export type JitterChartConfig = z.infer<typeof jitterChartConfigSchema>

export type JitterPoint = {
  category: string
  group?: string
  series?: string
  styleSeries?: string
  value: number
  label?: string
  tooltip?: string
  tooltipRows?: readonly import('../chart/config.ts').TooltipRow[]
}

export type JitterLayoutOptions = {
  data: readonly JitterPoint[]
  annotations?: readonly JitterAnnotation[]
} & Partial<
  Pick<
    JitterChartConfig,
    | 'stackVertically'
    | 'pointRadius'
    | 'showXAxis'
    | 'valueScale'
    | 'useChineseNumber'
    | 'xAxisFontSize'
    | 'yAxisFontSize'
    | 'yLabel'
    | 'yMin'
    | 'yMax'
    | 'yTickCount'
  >
>

export type JitterChartProps = JitterLayoutOptions & {
  label: string
  colors?: Readonly<Record<string, string>>
} & Partial<
    Pick<
      JitterChartConfig,
      | 'seriesStyles'
      | 'showYAxis'
      | 'showYGrid'
      | 'showXGrid'
      | 'hoverFocusXAxis'
      | 'hoverFocusYAxis'
      | 'showLegend'
      | 'showTooltip'
      | 'chartBackdrop'
      | 'pointOpacity'
      | 'yLabelHorizontalTexts'
      | 'valueSuffix'
    >
  >
