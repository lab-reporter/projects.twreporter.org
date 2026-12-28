import { z } from 'zod'
import {
  defineEditor,
  editorField,
  type EditorGroup,
  type EditorRows,
} from '../../utils/graphic/config-schema.ts'
import { axisDefaults, chartDefaults, pointDefaults } from './defaults.ts'
import {
  colorSchema,
  contentGroup,
  createShellConfigSchema,
  type shellConfigSchema,
} from '../layout/config.ts'

export const tooltipTemplateSchema = editorField(
  z.string().trim().optional().meta({
    title: 'Tooltip 內容',
    description:
      '用 {{欄位名稱}} 帶入同一列的資料。數字可加格式：{{欄位名稱::,}} 千分位、{{欄位名稱::,.1f}} 小數 1 位、{{欄位名稱::.1%}} 把 0.123 顯示為 12.3%。',
  }),
  { widget: 'textarea' },
)

export const showXAxisSchema = z.boolean().meta({ title: '顯示 X 軸' })

export const chartBackdropSchema = z
  .boolean()
  .meta({ title: '繪圖區底色與內距' })

const seriesName = z.string().trim().min(1).meta({ title: '系列名稱' })
export const seriesColorSchema = defineEditor(
  z.object({
    series: seriesName,
    color: colorSchema,
  }),
  { layout: 'pair' },
)

export const seriesStyleSchema = defineEditor(
  z.object({
    series: seriesName,
    type: z.enum(['solid-circle', 'hollow-circle']).meta({ title: '樣式' }),
  }),
  {
    fields: {
      type: {
        widget: 'radio',
        enumNames: { 'solid-circle': '實心圓', 'hollow-circle': '空心圓' },
      },
    },
  },
)
export type PointStyle = z.infer<typeof seriesStyleSchema>['type']

export const annotationLineSchema = defineEditor(
  z.object({
    value: z.number().meta({ title: '數值' }),
    label: z.string().trim().min(1).meta({ title: '標籤' }),
  }),
  { layout: 'pair' },
)

export type AnnotationLineConfig = z.infer<typeof annotationLineSchema>

export type ChartConfig = z.infer<typeof shellConfigSchema> & {
  seriesColors: z.infer<typeof seriesColorSchema>[]
}

export const column = editorField(z.string().trim().min(1), { column: true })
export const optionalColumn = editorField(z.string().trim().optional(), {
  column: true,
})
export const groupColumn = optionalColumn.meta({ title: '分組' })
export type TooltipRow = { label: string; value?: string }
const tooltipSideText = z.string().optional().meta({
  description: '可用 {{欄位名稱}} 帶入資料，數字格式同 Tooltip 內容。',
})
export const valueColumn = column
  .default(chartDefaults.valueColumn)
  .meta({ title: '數值' })
export const valueSuffix = z.string().optional().meta({ title: '數值後綴' })
export const useChineseNumberSchema = editorField(
  z.enum(['never', 'mobile', 'always']).meta({
    title: '數值軸使用中文單位',
    description: '1 千以上的刻度改用千、萬、億，例如 5千、10萬、1億。',
  }),
  {
    widget: 'radio',
    enumNames: { never: '不使用', mobile: '僅手機版', always: '一律使用' },
  },
)
export type ChineseNumberMode = z.infer<typeof useChineseNumberSchema>
export const axisFontSizeSchema = z.number().min(8).max(48).optional()
export const tickCount = z.number().int().min(1).max(20)
export const xTickCountSchema = tickCount.meta({ title: 'X 軸刻度數量' })
export const showXGridSchema = z.boolean().meta({ title: '顯示垂直網格線' })

export const annotations = editorField(
  z
    .array(annotationLineSchema)
    .default(chartDefaults.annotations)
    .meta({ title: '參考線' }),
  { titleKey: 'label' },
)

export const baseChartSchema = createShellConfigSchema(chartDefaults).extend({
  showXAxis: showXAxisSchema.default(chartDefaults.showXAxis),
  showLegend: z
    .boolean()
    .default(chartDefaults.showLegend)
    .meta({ title: '顯示圖例' }),
  seriesColors: z
    .array(seriesColorSchema)
    .default(chartDefaults.seriesColors)
    .meta({ title: '系列配色' }),
  chartBackdrop: chartBackdropSchema.default(chartDefaults.chartBackdrop),
  tooltipTemplate: tooltipTemplateSchema,
  tooltipLeftText: tooltipSideText.meta({ title: '左側自訂文字' }),
  tooltipRightText: tooltipSideText.meta({ title: '右側自訂文字' }),
  hoverFocusXAxis: z
    .boolean()
    .default(chartDefaults.hoverFocusXAxis)
    .meta({ title: '滑過時標示 X 軸' }),
  hoverFocusYAxis: z
    .boolean()
    .default(chartDefaults.hoverFocusYAxis)
    .meta({ title: '滑過時標示 Y 軸' }),
  valueSuffix,
  useChineseNumber: useChineseNumberSchema.default(
    chartDefaults.useChineseNumber,
  ),
  xAxisFontSize: editorField(
    axisFontSizeSchema.meta({ title: 'X 軸字級（px）' }),
    { placeholder: '自動' },
  ),
  yAxisFontSize: editorField(
    axisFontSizeSchema.meta({ title: 'Y 軸字級（px）' }),
    { placeholder: '自動' },
  ),
  yLabelHorizontalTexts: z
    .array(z.string().trim().min(1))
    .default(chartDefaults.yLabelHorizontalTexts)
    .meta({
      title: 'Y 軸標題橫排文字',
      description: '輸入標題中要保持橫排的字詞',
    }),
  annotations,
})

export const xyFields = {
  seriesColumn: optionalColumn.meta({ title: '系列' }),
  xColumn: column.default(axisDefaults.xColumn).meta({ title: 'X 軸' }),
  xLabel: z.string().optional().meta({ title: 'X 軸標題' }),
  xSuffix: z.string().optional().meta({ title: 'X 軸數值後綴' }),
}

export const pointFields = {
  labelColumn: optionalColumn.meta({ title: '資料點標籤' }),
  showXGrid: showXGridSchema.default(pointDefaults.showXGrid),
  pointRadius: z
    .number()
    .positive()
    .max(20)
    .default(pointDefaults.pointRadius)
    .meta({ title: '圓點半徑（px）' }),
  pointOpacity: z
    .number()
    .min(0)
    .max(1)
    .default(pointDefaults.pointOpacity)
    .meta({ title: '不透明度（0–1）' }),
}

const axisFields = (valueAxis: string) => ({
  yLabel: z
    .string()
    .optional()
    .meta({ title: `${valueAxis}標題` }),
  valueSuffix:
    valueAxis === 'Y 軸'
      ? valueSuffix.meta({ title: 'Y 軸數值後綴' })
      : valueSuffix,
  yMin: z
    .number()
    .optional()
    .meta({ title: `${valueAxis}最小值` }),
  yMax: z
    .number()
    .optional()
    .meta({ title: `${valueAxis}最大值` }),
  yTickCount: tickCount
    .default(axisDefaults.yTickCount)
    .meta({ title: `${valueAxis}刻度數量` }),
  showYAxis: z
    .boolean()
    .default(axisDefaults.showYAxis)
    .meta({ title: '顯示 Y 軸' }),
  showYGrid: z
    .boolean()
    .default(axisDefaults.showYGrid)
    .meta({ title: '顯示水平網格線' }),
  showTooltip: z
    .boolean()
    .default(chartDefaults.showTooltip)
    .meta({ title: '顯示 Tooltip' }),
})

export function createChartConfigSchema<
  Fields extends Record<string, z.ZodType>,
>(title: string, fields: Fields, valueAxis = 'Y 軸') {
  return baseChartSchema
    .extend(axisFields(valueAxis))
    .extend(fields)
    .meta({ title })
}

export const legendRows = ['showLegend', 'seriesColors'] as const
export const pointStyleRow = ['pointRadius', 'pointOpacity'] as const

export const axisRows = [
  ['showXAxis', 'showYAxis'],
  ['showXGrid', 'showYGrid'],
] as const

export const xyAxisRows = [...axisRows, ['xLabel', 'xSuffix']] as const
export const tickCountRow = ['xTickCount', 'yTickCount'] as const

export const valueAxisRows = [
  ['yLabel', 'valueSuffix'],
  'useChineseNumber',
  ['yMin', 'yMax'],
  ['xAxisFontSize', 'yAxisFontSize'],
  'yLabelHorizontalTexts',
  'annotations',
] as const

export const tooltipField = { showWhen: { showTooltip: true } } as const

/** NoInfer keeps field suggestions tied to the schema passed to defineEditor. */
type RowGroup = <Key extends string>(
  rows: NoInfer<EditorRows<Key>>,
) => EditorGroup<Key>

export const content = () => contentGroup
export const data: RowGroup = (rows) => ({ title: '資料欄位', rows })
export const labels: RowGroup = (rows) => ({ title: '數值標籤', rows })
export const legend = () => ({ title: '圖例與系列配色', rows: legendRows })
export const axes: RowGroup = (rows) => ({ title: '座標軸與參考線', rows })

export function style<Key extends string>(
  title: string,
  rows: NoInfer<EditorRows<Key>>,
): EditorGroup<Key> {
  return { title, rows }
}

export function interaction<Key extends string>(
  rows: NoInfer<EditorRows<Key>> = [],
) {
  return {
    title: '互動與 Tooltip',
    rows: [
      ['hoverFocusXAxis', 'hoverFocusYAxis'],
      ...rows,
      'tooltipTemplate',
      ['tooltipLeftText', 'tooltipRightText'],
    ],
  } as const
}

export function layout() {
  return {
    title: '版面與配色',
    rows: [['wide', 'ratio'], ['backdrop', 'chartBackdrop'], 'border', 'theme'],
  } as const
}

export function chartGroups<Key extends string>(
  options: NoInfer<{
    data: EditorRows<Key>
    style: EditorGroup<Key>
    labels?: EditorRows<Key>
    /** Replaces the default legend. Spread legendRows to keep the shared controls. */
    legend?: EditorGroup<Key>
    axes: EditorRows<Key>
    /** Extra rows between the hover controls and the tooltip template. */
    interaction?: EditorRows<Key>
  }>,
) {
  return [
    content(),
    data<Key>(options.data),
    style<Key>(options.style.title, options.style.rows),
    ...(options.labels ? [labels<Key>(options.labels)] : []),
    options.legend ?? legend(),
    axes<Key>(options.axes),
    interaction<Key>(options.interaction),
    layout(),
  ] as const
}
