import {
  defineEditor,
  imageUrlSchema,
} from '@lab-reporter/ddd-shared/utils/graphic/config-schema.ts'
import { z } from 'zod'

export const DEFAULT_HIGHLIGHT_HEIGHT = 14.25

const translationSchema = defineEditor(
  z.object({
    y: z.number().min(0).max(100).meta({ title: '起點（%）' }),
    height: z
      .number()
      .positive()
      .max(100)
      .optional()
      .meta({ title: '高度（%）' }),
    content: z.string().meta({ title: '譯文' }),
  }),
  {
    fields: {
      y: { layout: 'two-column' },
      height: {
        layout: 'two-column',
        placeholder: String(DEFAULT_HIGHLIGHT_HEIGHT),
      },
      content: { widget: 'textarea', rows: 3 },
    },
  },
)

const pageSchema = defineEditor(
  z.object({
    src: imageUrlSchema.meta({ title: '頁面圖片 URL' }),
    translations: z.array(translationSchema).meta({
      title: '翻譯',
      description: '每段譯文對應一次捲動，標記位置從頁首算起',
    }),
  }),
  { fields: { translations: { titleKey: 'content' } } },
)

const letterSchema = defineEditor(
  z.object({
    title: z.string().meta({ title: '標題' }),
    description: z.string().meta({ title: '說明' }),
    pages: z.array(pageSchema).min(1).meta({ title: '頁面' }),
  }),
  {
    fields: {
      description: { widget: 'textarea', rows: 1 },
      pages: { titleKey: 'src' },
    },
  },
)

export const scrollFullLetterConfigSchema = defineEditor(
  z
    .object({
      background: imageUrlSchema.meta({ title: '桌機背景紋理 URL' }),
      letters: z.array(letterSchema).min(1).meta({ title: '信件' }),
    })
    .meta({ title: '全版信件' }),
  {
    groups: [
      { title: '信件與翻譯', rows: ['letters'] },
      { title: '版面', rows: ['background'] },
    ],
    fields: { letters: { titleTemplate: '{{title}} • {{description}}' } },
  },
)

export type ScrollFullLetterConfig = z.infer<
  typeof scrollFullLetterConfigSchema
>

export function getLetterStack(config: ScrollFullLetterConfig) {
  const pages = config.letters.flatMap((letter) =>
    letter.pages.map((page) => ({ ...page, letter })),
  )
  const steps = pages.flatMap(({ translations, letter }, pageIndex) => {
    // A page without translations still gets one turn in the stack.
    const entries = translations.length ? translations : [undefined]
    return entries.map((translation) => ({ pageIndex, letter, translation }))
  })
  return { pages, steps }
}
