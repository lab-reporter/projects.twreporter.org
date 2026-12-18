import { z } from 'zod'
import { defineEditor, editorField } from '../../utils/graphic/config-schema.ts'
import { fontUrl, type FontKey } from '../../utils/text/fonts.ts'
import { shellConfigFields } from '../layout/config.ts'

const captionsSchema = editorField(
  z.array(
    defineEditor(
      z.object({
        text: z.string(),
        start: z.number(),
        end: z.number(),
      }),
      {
        fields: {
          text: { widget: 'textarea' },
          start: { layout: 'two-column' },
          end: { layout: 'two-column' },
        },
      },
    ),
  ),
  { titleKey: 'text' },
)

// SAFETY: fontUrl is a const object literal, so its keys are exactly FontKey.
const fontSchema = z.enum(Object.keys(fontUrl) as [FontKey, ...FontKey[]])

const alignmentSchema = (title: string) =>
  editorField(z.enum(['left', 'center', 'right']).optional().meta({ title }), {
    widget: 'radio',
    enumNames: { left: '靠左', center: '置中', right: '靠右' },
    placeholder: '靠左',
  })

export const karaokeConfig = {
  version: 1,
  configSchema: z.object({
    audioUrl: editorField(z.string().min(1).meta({ title: '音訊 URL' }), {
      asset: 'audio',
    }),
    volume: editorField(
      z
        .number()
        .int()
        .min(0)
        .max(200)
        .optional()
        .meta({ title: '音量（%）', default: 100 }),
      { widget: 'range' },
    ),
    autoplay: z.boolean().optional().meta({ title: '進入畫面時自動播放' }),
    intro: z.string().optional(),
    captions: captionsSchema,
    textAlign: alignmentSchema('主字幕對齊'),
    font: fontSchema.optional(),
    /** SVG path `d` strings, one per line in reading order. Each spans the full width, and the captions wrap from one to the next. */
    textPaths: z.array(z.string().min(1)).optional(),
    backgroundImageUrl: editorField(
      z.string().min(1).optional().meta({ title: '背景圖片 URL' }),
      { asset: 'image' },
    ),
    alternativeCaptions: z
      .array(z.object({ captions: captionsSchema }))
      .optional(),
    alternativeFont: fontSchema.optional(),
    alternativeTextAlign: alignmentSchema('外語字幕對齊'),
    // Keep previously saved configs readable without showing a second control.
    centerAlternativeCaptions: editorField(z.boolean().optional(), {
      widget: 'hidden',
    }),
    wide: z.boolean().optional(),
    theme: shellConfigFields.theme,
  }),
}

export type Captions = z.infer<typeof captionsSchema>
export type KaraokeConfig = z.infer<typeof karaokeConfig.configSchema>
