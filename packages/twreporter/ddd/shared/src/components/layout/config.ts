import { z } from 'zod'
import { theme } from '../../../config/theme.ts'
import { defineEditor, editorField } from '../../utils/graphic/config-schema.ts'

export const contentGroup = {
  title: '標題與註解',
  showInCmsStoryView: true,
  rows: ['title', 'subtitle', 'footnotes'],
} as const

export const colorSchema = editorField(
  z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .meta({ title: '顏色' }),
  { widget: 'color' },
)

export type Color = z.infer<typeof colorSchema>

function themeColor(title: string, value: string) {
  return colorSchema.optional().meta({ title, default: value })
}

export const themeConfigSchema = defineEditor(
  z
    .object({
      background: themeColor('背景色', theme.background),
      backgroundHover: themeColor('滑過時的底色', theme.backgroundHover),
      textPrimary: themeColor('主要文字', theme.textPrimary),
      textSecondary: themeColor('次要文字', theme.textSecondary),
      textMuted: themeColor('淡化文字', theme.textMuted),
      textSubtle: themeColor('微弱文字', theme.textSubtle),
      textError: themeColor('錯誤文字', theme.textError),
      footnoteColor: themeColor('註解與資料來源文字', theme.footnoteColor),
    })
    .meta({ title: '自訂配色' }),
  { layout: 'pair' },
)

export type ThemeConfig = z.infer<typeof themeConfigSchema>

export const shellConfigFields = {
  title: editorField(z.string().meta({ title: '標題' }), {
    widget: 'textarea',
  }),
  subtitle: editorField(z.string().optional().meta({ title: '副標題' }), {
    widget: 'textarea',
  }),
  footnotes: z
    .array(
      editorField(z.string().meta({ title: '註解' }), {
        widget: 'textarea',
        rows: 1,
      }),
    )
    .meta({ title: '註解與資料來源' }),
  wide: z.boolean().meta({ title: '寬版' }),
  backdrop: z.boolean().meta({ title: '版面底色' }),
  border: z.boolean().default(true).optional().meta({ title: '上下分隔線' }),
  ratio: editorField(
    z.number().positive().optional().meta({ title: '長寬比（寬 ÷ 高）' }),
    { placeholder: '自動' },
  ),
  theme: themeConfigSchema.optional(),
}

export const shellConfigSchema = z.object({
  ...shellConfigFields,
  title: shellConfigFields.title.default(''),
  footnotes: shellConfigFields.footnotes.default([]),
  wide: shellConfigFields.wide.default(false),
  backdrop: shellConfigFields.backdrop.default(true),
})

export function createShellConfigSchema(
  defaults: z.infer<typeof shellConfigSchema>,
) {
  return z.object({
    ...shellConfigFields,
    title: shellConfigFields.title.default(defaults.title),
    subtitle:
      defaults.subtitle === undefined
        ? shellConfigFields.subtitle
        : shellConfigFields.subtitle.default(defaults.subtitle).optional(),
    footnotes: shellConfigFields.footnotes.default(defaults.footnotes),
    wide: shellConfigFields.wide.default(defaults.wide),
    backdrop: shellConfigFields.backdrop.default(defaults.backdrop),
    border:
      defaults.border === undefined
        ? shellConfigFields.border
        : shellConfigFields.border.default(defaults.border).optional(),
    ratio:
      defaults.ratio === undefined
        ? shellConfigFields.ratio
        : shellConfigFields.ratio.default(defaults.ratio),
    theme:
      defaults.theme === undefined
        ? shellConfigFields.theme
        : shellConfigFields.theme.default(defaults.theme),
  })
}
