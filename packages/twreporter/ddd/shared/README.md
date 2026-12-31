# shared

Shared components and layouts for graphics.

## Configure the CMS sidebar

Define the data with Zod. Add labels and short descriptions with `.meta()`. Use `defineEditor` to arrange the controls. It returns the same Zod type and adds the CMS metadata when the component sends or builds its JSON Schema.

```ts
import { z } from 'zod'
import {
  defineEditor,
  editorField,
} from '@lab-reporter/ddd-shared/utils/graphic/config-schema.ts'

const caption = defineEditor(
  z.object({
    title: z.string().meta({ title: '標題' }),
    description: z.string().meta({ title: '說明' }),
  }),
  { fields: { description: { widget: 'textarea', rows: 3 } } },
)

const config = z.object({
  series: editorField(z.string().meta({ title: '系列' }), { column: true }),
  showLabels: z.boolean().meta({ title: '顯示標籤' }),
  size: z.number().positive().meta({ title: '字級' }),
  captions: z.array(caption).meta({ title: '圖說' }),
})

export const configSchema = defineEditor(config, {
  groups: [
    { title: '資料與標籤', rows: ['series', ['showLabels', 'size']] },
    { title: '文字', showInCmsStoryView: true, rows: ['captions'] },
  ],
  fields: {
    size: { showWhen: { showLabels: true } },
    captions: { titleTemplate: '{{title}} • {{description}}' },
  },
})
```

The first group opens by default. Each row takes one full-width field or two side-by-side fields. Ungrouped fields appear at the end. Use `editorField` for options that travel with a reusable field, such as CSV column suggestions.

Set `showInCmsStoryView: true` on a top-level group to show its fields in the Story sidebar. The shared `contentGroup` already includes this option. The Story and Graph previews support the same inline edits.

| Option                                                        | Effect                                                                 |
| ------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `showWhen: { mode: 'grouped' }`                               | Show when the sibling field equals this value                          |
| `showWhen: { mode: ['stacked', 'stacked-percent'] }`          | Show for either value                                                  |
| `showWhen: 'styleColumn'`                                     | Show when the sibling has a truthy value                               |
| `widget: 'radio', enumNames: { left: '靠左', right: '靠右' }` | Show a segmented control with labels keyed by saved value              |
| `optionsFrom: { field: 'letters', valueKey: 'id' }`           | Pick a string from the current items in a root list                    |
| `widget: 'color'`                                             | Edit a six-digit hex value with the layout palette or color picker     |
| `titleKey: 'name'`                                            | Collapse list items under one field's value                            |
| `titleTemplate: '{{name}} • {{role}}'`                        | Combine text, numbers or booleans from the same item in its heading    |
| `layout: 'pair'`                                              | Lay out a nested object's fields in two columns                        |
| `layout: 'two-column'`                                        | Place two consecutive short fields side by side in an ungrouped object |

Conditions use the sibling's default when its value is missing. Hiding a field keeps its saved value. Configure each nested object with its own `defineEditor` call to preserve declaration order after a database round trip.

### Upload media or paste a URL

Use `imageUrlSchema` for image URLs. For an existing string field, set `asset` to `'image'`, `'video'` or `'audio'`. For a list, set it on the item schema.

```ts
import { imageUrlSchema } from '@lab-reporter/ddd-shared/utils/graphic/config-schema.ts'

const clip = defineEditor(
  z.object({
    src: z.url().meta({ title: '影片 URL' }),
    poster: imageUrlSchema.optional().meta({ title: '封面 URL' }),
  }),
  { fields: { src: { asset: 'video' } } },
)
```

The CMS previews the media and saves its URL as a string. Publishing copies referenced uploads to the graph’s assets directory and replaces their draft URLs in the published config. External URLs stay unchanged.

### Suggest CSV values in list items

`column: true` suggests CSV headers. Use `csvHints` on a list to suggest values from the selected column. For example, the jitter chart uses separate columns for colors and point styles.

```ts
defineEditor(jitterConfig, {
  fields: {
    seriesColors: {
      csvHints: {
        series: { column: 'seriesColumn', fallbackColumn: 'categoryColumn' },
      },
    },
    seriesStyles: { csvHints: { series: { column: 'legendStyleColumn' } } },
  },
})
```

Here, `series` is a string field on each list item. `column` names a string field on the root config that holds the selected CSV header. TypeScript checks both keys.

If the mapping is blank, `fallbackColumn` suggests values from another column. Use `fallbackHeader: 'valueColumn'` to suggest the header itself, as in a single-series line chart. The CMS skips blanks and duplicates, keeps the first occurrence of each value, and accepts manual entries.

### Reorder chart controls

To move a group across all four charts, reorder the array returned by [`chartGroups`](src/components/chart/config.ts). The CMS opens the first group.

To change one chart, edit its `groups: chartGroups({ ... })` in `types.ts`. Add fields shared by all charts to `baseChartSchema` and chart-specific fields to the chart's Zod schema.

To put a custom group before or after the shared groups, put `chartGroups(...)` directly in the array. Omit the spread (`...`) so TypeScript can suggest field names from the schema. This example moves the [bar chart](src/components/bar-chart/types.ts) spacing controls into their own group at the end.

```ts
import { barChartConfigSchema } from '@lab-reporter/ddd-shared/components/bar-chart/types.ts'
import { chartGroups } from '@lab-reporter/ddd-shared/components/chart/config.ts'

const bars = defineEditor(barChartConfigSchema, {
  groups: [
    chartGroups({
      data: [
        ['seriesColumn', 'valueColumn'],
        ['groupColumn', 'labelColumn'],
      ],
      style: { title: '長條樣式', rows: ['orientation', 'mode'] },
      labels: [['showValues', 'showTotals'], 'valuePosition', 'valueLabels'],
      axes: [
        'showXAxis',
        ['axisLabel', 'valueSuffix'],
        ['xAxisFontSize', 'yAxisFontSize'],
        'annotations',
      ],
    }),
    { title: '間距', rows: [['barGap', 'groupGap']] },
  ],
})
```

### Choose a custom group order

Use the individual helpers when a chart needs its own order. Here the data group opens first and the spacing controls follow the style group.

```ts
import {
  axes,
  content,
  data,
  interaction,
  labels,
  layout,
  legend,
  style,
} from '@lab-reporter/ddd-shared/components/chart/config.ts'

const customBars = defineEditor(barChartConfigSchema, {
  groups: [
    data([
      ['seriesColumn', 'valueColumn'],
      ['groupColumn', 'labelColumn'],
    ]),
    content(),
    style('長條樣式', ['orientation', 'mode']),
    { title: '間距', rows: [['barGap', 'groupGap']] },
    labels([['showValues', 'showTotals'], 'valuePosition', 'valueLabels']),
    legend(),
    axes([
      'showXAxis',
      ['axisLabel', 'valueSuffix'],
      ['xAxisFontSize', 'yAxisFontSize'],
      'annotations',
    ]),
    interaction(),
    layout(),
  ],
})
```

`interaction(rows)` inserts extra rows between the hover controls and the Tooltip template. To extend the default legend, use `{ title: '圖例與系列樣式', rows: [...legendRows, 'seriesStyles'] }` as in the [jitter chart](src/components/jitter-chart/types.ts).

### Use a list as a dropdown

Set `optionsFrom` in `defineEditor`. It infers `field` from the schema's lists and `valueKey` from the selected list's string properties. A standalone `editorField` has no source schema.

For a nested editor, pass the source schema as `root` and extend it to build the final config. Use `satisfies OptionsFrom` when several dropdowns share a source.

```ts
import type { OptionsFrom } from '@lab-reporter/ddd-shared/utils/graphic/config-schema.ts'

const assets = z.object({
  letters: z.array(z.object({ id: z.string(), pageCount: z.number() })),
})
const letterOptions = {
  field: 'letters',
  valueKey: 'id',
} satisfies OptionsFrom<typeof assets>

const step = defineEditor(z.object({ letter: z.string() }), {
  root: assets,
  fields: { letter: { optionsFrom: letterOptions } },
})
const story = assets.extend({ steps: z.array(step) })
```
