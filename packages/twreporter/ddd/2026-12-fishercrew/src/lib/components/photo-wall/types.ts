import {
  defineEditor,
  imageUrlSchema,
} from '@lab-reporter/ddd-shared/utils/graphic/config-schema.ts'
import { z } from 'zod'

const coordinates = {
  x: z.number().meta({ title: '左緣（%）' }),
  y: z.number().int().nonnegative().meta({ title: '上緣（px）' }),
}

const coordinateFields = {
  x: { layout: 'two-column' },
  y: { layout: 'two-column' },
} as const

const photoPosition = defineEditor(
  z.object({
    ...coordinates,
    height: z.number().int().positive().meta({ title: '高度（px）' }),
    amplitude: z
      .number()
      .nonnegative()
      .optional()
      .meta({ title: '浮動幅度（px）' }),
  }),
  { fields: coordinateFields },
)

const textPosition = defineEditor(
  z.object({
    ...coordinates,
    width: z.number().positive().meta({ title: '寬度（%）' }),
  }),
  { fields: coordinateFields },
)

function placements<T extends z.ZodObject>(position: T) {
  return {
    desktop: position.meta({ title: '桌機位置' }),
    mobile: position.optional().meta({
      title: '手機位置',
      description: '未設定時沿用桌機位置',
    }),
  }
}

const image = defineEditor(
  z.object({
    src: imageUrlSchema.meta({ title: '圖片 URL' }),
    alt: z.string().optional().meta({ title: '替代文字' }),
    ...placements(photoPosition),
  }),
  { fields: { alt: { widget: 'textarea', rows: 1 } } },
)

const alignment = z.enum(['left', 'center', 'right']).optional()
const alignControl = {
  widget: 'radio',
  enumNames: { left: '靠左', center: '置中', right: '靠右' },
} as const

const text = defineEditor(
  z.object({
    content: z.string().meta({ title: '文字' }),
    desktopFontSize: z.number().positive().meta({ title: '桌機字級（px）' }),
    mobileFontSize: z
      .number()
      .positive()
      .optional()
      .meta({ title: '手機字級（px）' }),
    lineHeight: z
      .number()
      .positive()
      .optional()
      .meta({ title: '桌機行高（倍）' }),
    mobileLineHeight: z
      .number()
      .positive()
      .optional()
      .meta({ title: '手機行高（倍）' }),
    align: alignment.meta({ title: '桌機對齊方式' }),
    mobileAlign: alignment.meta({ title: '手機對齊方式' }),
    tablet: textPosition
      .optional()
      .meta({ title: '平板位置（768 至 1023px）' }),
    ...placements(textPosition),
  }),
  {
    fields: {
      content: { widget: 'textarea', rows: 3 },
      desktopFontSize: { layout: 'two-column' },
      mobileFontSize: { layout: 'two-column', placeholder: '同桌機' },
      lineHeight: { layout: 'two-column', placeholder: '2.1' },
      mobileLineHeight: { layout: 'two-column', placeholder: '1.8' },
      align: alignControl,
      mobileAlign: alignControl,
    },
  },
)

export const photoWallConfigSchema = defineEditor(
  z
    .object({
      desktopWidth: z
        .number()
        .positive()
        .optional()
        .meta({ title: '桌機設計寬度（px）' }),
      mobileWidth: z
        .number()
        .positive()
        .optional()
        .meta({ title: '手機設計寬度（px）' }),
      topFade: z.url().optional().meta({ title: '上方漸層 URL' }),
      bottomFade: z.url().optional().meta({ title: '下方漸層 URL' }),
      desktopHeight: z.number().positive().meta({ title: '桌機高度（px）' }),
      mobileHeight: z
        .number()
        .positive()
        .optional()
        .meta({ title: '手機高度（px）' }),
      background: imageUrlSchema.optional().meta({ title: '背景紋理 URL' }),
      images: z.array(image).meta({ title: '圖片' }),
      texts: z.array(text).meta({ title: '文字' }),
    })
    .meta({ title: '圖文編排' }),
  {
    groups: [
      {
        title: '畫布',
        rows: [
          ['desktopWidth', 'mobileWidth'],
          ['desktopHeight', 'mobileHeight'],
        ],
      },
      { title: '背景', rows: ['background', 'topFade', 'bottomFade'] },
      { title: '圖層', rows: ['images', 'texts'] },
    ],
    fields: {
      mobileHeight: { placeholder: '同桌機' },
      images: { titleKey: 'src' },
      texts: { titleKey: 'content' },
    },
  },
)

export type PhotoWallConfig = z.infer<typeof photoWallConfigSchema>
export type Position = PhotoWallConfig['images' | 'texts'][number]['desktop']
export type Box = z.infer<typeof textPosition>
export type TextBlock = z.infer<typeof text>
export type Layer = PhotoWallConfig['images' | 'texts'][number]
