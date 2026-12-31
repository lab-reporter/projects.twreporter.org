import {
  defineEditor,
  imageUrlSchema,
  type OptionsFrom,
} from '@lab-reporter/ddd-shared/utils/graphic/config-schema.ts'
import { z } from 'zod'

export const ARTBOARD = { width: 960, height: 1080 }

const letterSchema = defineEditor(
  z.object({
    id: z.string().min(1).meta({ title: '信件 ID' }),
    src: z
      .url()
      .or(z.string().regex(/^\.\/assets\/[\w-]+\.(png|webp)$/))
      .meta({ title: '圖片 URL' }),
    translation: imageUrlSchema.optional().meta({
      title: '放大鏡翻譯圖片 URL',
      description: '尺寸須與原圖相同',
    }),
  }),
  {
    fields: {
      src: { asset: 'image' },
      translation: { placeholder: '沿用原圖' },
    },
  },
)

const assets = z.object({
  background: imageUrlSchema.meta({ title: '桌機背景紋理 URL' }),
  letters: z.array(letterSchema).meta({ title: '信件' }),
})

const letterOptions = {
  field: 'letters',
  valueKey: 'id',
} satisfies OptionsFrom<typeof assets>

const placementSchema = defineEditor(
  z.object({
    letter: z.string().meta({ title: '信件 ID' }),
    x: z.number().meta({ title: '中心 X' }),
    y: z.number().meta({ title: '中心 Y' }),
    width: z.number().positive().meta({ title: '寬度' }),
    rotate: z.number().meta({ title: '旋轉（°）' }),
  }),
  {
    root: assets,
    fields: {
      letter: { optionsFrom: letterOptions, placeholder: '選擇信件' },
      x: { layout: 'two-column' },
      y: { layout: 'two-column' },
      width: { layout: 'two-column' },
      rotate: { layout: 'two-column' },
    },
  },
)

const stepSchema = defineEditor(
  z.object({
    id: z.string().min(1).meta({
      title: '步驟 ID',
      description: '對應文章錨點的 data-step，第一個錨點前使用第一步',
    }),
    hint: z.string().optional().meta({ title: '提示文字' }),
    wave: z.boolean().optional().meta({ title: '信件波浪動畫' }),
    expand: z.string().optional().meta({ title: '放大的信件 ID' }),
    mobile: z.enum(['inline', 'dock']).meta({ title: '手機版型' }),
    letters: z.array(placementSchema).meta({
      title: '信件位置',
      description: `${ARTBOARD.width} × ${ARTBOARD.height} 畫布，後面的信件疊在上層`,
    }),
  }),
  {
    root: assets,
    fields: {
      hint: { widget: 'textarea', rows: 1 },
      expand: { optionsFrom: letterOptions, placeholder: '不放大' },
      mobile: {
        widget: 'radio',
        enumNames: { inline: '段落間', dock: '畫面底部' },
      },
      letters: { titleKey: 'letter' },
    },
  },
)

export const scrollLettersConfigSchema = defineEditor(
  assets
    .extend({
      steps: z.array(stepSchema).min(1).meta({ title: '步驟' }),
    })
    .meta({ title: '捲動信件' }),
  {
    groups: [
      { title: '捲動編排', rows: ['steps'] },
      { title: '圖片素材', rows: ['background', 'letters'] },
    ],
    fields: {
      letters: { titleKey: 'id' },
      steps: { titleTemplate: '{{id}} • {{hint}}' },
    },
  },
)

export type Letter = z.infer<typeof letterSchema>
export type Placement = z.infer<typeof placementSchema>
export type Step = z.infer<typeof stepSchema>
export type ScrollLettersConfig = z.infer<typeof scrollLettersConfigSchema>
