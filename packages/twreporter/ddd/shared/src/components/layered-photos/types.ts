import { z } from 'zod'
import { defineEditor } from '../../utils/graphic/config-schema.ts'
import {
  colorSchema,
  contentGroup,
  shellConfigSchema,
} from '../layout/config.ts'

const src = z.url().meta({ title: '圖片網址' })
const name = z.string().min(1).meta({ title: '名稱' })

const base = defineEditor(
  z.object({
    src,
    opacity: z.number().min(0).max(1).default(1).meta({ title: '不透明度' }),
  }),
  {},
)

const layer = defineEditor(
  z.object({
    name,
    src,
    onFocus: z.string().trim().optional().meta({ title: '選取時的圖片網址' }),
    color: colorSchema.optional().meta({ title: '圖例顏色' }),
    legend: z
      .string()
      .trim()
      .optional()
      .meta({ title: '圖例圖片網址（優先於顏色）' }),
  }),
  {},
)

const group = defineEditor(
  z.object({
    name: z.string().optional().meta({ title: '群組名稱' }),
    bases: z.array(base).default([]).meta({ title: '底圖' }),
    stacked: z.string().trim().optional().meta({ title: '合成圖網址' }),
    layers: z.array(layer).min(1).meta({ title: '圖層' }),
    legends: z
      .array(defineEditor(z.object({ name, src }), {}))
      .default([])
      .meta({ title: '浮動圖例' }),
  }),
  {
    fields: {
      bases: { titleKey: 'src' },
      layers: { titleKey: 'name' },
      legends: { titleKey: 'name' },
    },
  },
)

export const layeredPhotosConfig = {
  version: 1,
  configSchema: defineEditor(
    shellConfigSchema
      .extend({
        variant: z
          .enum(['outer', 'inner'])
          .default('outer')
          .meta({ title: '標題與註解位置' }),
        groups: z.array(group).min(1).meta({ title: '圖片群組' }),
        showAllLabel: z
          .string()
          .optional()
          .meta({ title: '完整顯示底圖的按鈕文字' }),
      })
      .meta({ title: '多圖層圖片' }),
    {
      groups: [
        contentGroup,
        { title: '圖片與圖層', rows: ['groups', 'showAllLabel'] },
        {
          title: '版面與配色',
          rows: ['variant', ['wide', 'ratio'], ['backdrop', 'border'], 'theme'],
        },
      ],
      fields: {
        groups: { titleKey: 'name' },
        variant: {
          widget: 'radio',
          enumNames: { outer: '圖外', inner: '圖內' },
        },
        showAllLabel: { placeholder: '留空時隱藏按鈕' },
      },
    },
  ),
}

export type LayeredPhotosConfig = z.input<
  typeof layeredPhotosConfig.configSchema
>
