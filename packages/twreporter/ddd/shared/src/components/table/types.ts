import { z } from 'zod'
import { defineEditor } from '../../utils/graphic/config-schema.ts'
import { contentGroup, shellConfigFields } from '../layout/config.ts'

export const columnAlignmentSchema = z.enum(['left', 'right', 'center'])

export const tableColumnSchema = defineEditor(
  z
    .object({
      key: z.string().meta({ title: '資料欄位' }),
      label: z.string().meta({ title: '欄名' }),
      width: z.number().positive().max(1).optional().meta({
        title: '欄寬比例',
        description: '0.25 代表 25%',
      }),
      align: columnAlignmentSchema.optional().meta({
        title: '對齊',
        default: 'left',
      }),
    })
    .meta({ title: '欄位' }),
  {
    layout: 'pair',
    fields: {
      key: { column: true },
      width: { placeholder: '自動' },
      align: {
        widget: 'radio',
        enumNames: { left: '靠左', center: '置中', right: '靠右' },
        enumOrder: ['left', 'center', 'right'],
      },
    },
  },
)

const config = z.object({
  title: shellConfigFields.title,
  footnotes: shellConfigFields.footnotes,
  columns: z.array(tableColumnSchema).min(1).meta({
    title: '顯示欄位',
  }),
  wide: shellConfigFields.wide.optional().meta({ default: false }),
  backdrop: shellConfigFields.backdrop.optional().meta({ default: true }),
  border: shellConfigFields.border,
  ratio: shellConfigFields.ratio,
  theme: shellConfigFields.theme,
  label: z.string().optional().meta({ title: '表格上方標籤' }),
  mobileWidth: z.number().positive().optional().meta({
    title: '手機表格寬度（%）',
    description: '超過 100% 可左右捲動',
    default: 100,
  }),
})

export const tableConfigSchema = defineEditor(config, {
  fields: { columns: { titleKey: 'label' } },
  groups: [
    { ...contentGroup, rows: ['title', 'label', 'footnotes'] },
    { title: '表格欄位', rows: ['columns'] },
    {
      title: '版面與配色',
      rows: [['wide', 'ratio'], ['backdrop', 'border'], 'mobileWidth', 'theme'],
    },
  ],
})

export type ColumnAlignment = z.infer<typeof columnAlignmentSchema>
export type TableColumn = z.infer<typeof tableColumnSchema>
export type TableConfig = z.infer<typeof tableConfigSchema>
