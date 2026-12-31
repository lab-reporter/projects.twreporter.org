import { z } from 'zod'
import { colorPresets } from '../../../config/theme.ts'

export function configJsonSchema(schema: z.ZodType) {
  let hasColor = false
  const json = z.toJSONSchema(schema, {
    target: 'draft-07',
    override({ jsonSchema }) {
      if (jsonSchema['ui:widget'] === 'color') hasColor = true
    },
  })
  if (hasColor) json['ui:colorPresets'] = colorPresets
  return json
}

type FieldName<Config> = keyof Config & string
export type EditorRows<Key> = readonly (Key | readonly [Key, Key])[]
export type EditorGroup<Key> = {
  title: string
  rows: EditorRows<Key>
  showInCmsStoryView?: boolean
}
type EditorGroups<Key> = readonly (
  EditorGroup<Key> | readonly EditorGroup<Key>[]
)[]
type Match<Value> = Value | readonly [Value, ...Value[]]

type ForString<Value, Option> = [Value] extends [null | undefined]
  ? never
  : NonNullable<Value> extends string
    ? Option
    : never

type StringKeys<Item> = {
  [Key in FieldName<Item>]-?: ForString<Item[Key], Key>
}[FieldName<Item>]

type CsvHint<Key> = { column: Key } & (
  | { fallbackColumn?: Key; fallbackHeader?: never }
  | { fallbackHeader?: Key; fallbackColumn?: never }
)

type ListSource<Field, Value> =
  NonNullable<Value> extends readonly (infer Item extends object)[]
    ? StringKeys<Item> extends never
      ? never
      : { field: Field; valueKey: StringKeys<Item> }
    : never

type ListOptions<Config> = {
  [Field in FieldName<Config>]-?: ListSource<Field, Config[Field]>
}[FieldName<Config>]

export type OptionsFrom<Schema extends z.ZodObject> = ListOptions<
  z.output<Schema>
>

type ShowWhen<Config> = {
  [Key in FieldName<Config>]-?: NonNullable<Config[Key]> extends
    string | boolean
    ? | Key
      | (Record<Key, Match<NonNullable<Config[Key]>>> &
          Partial<Record<Exclude<FieldName<Config>, Key>, never>>)
    : never
}[FieldName<Config>]

type ListTitle<Value> =
  NonNullable<Value> extends readonly (infer Item extends object)[]
    ? | { titleKey?: FieldName<Item>; titleTemplate?: never }
      | { titleTemplate: string; titleKey?: never }
    : { titleKey?: never; titleTemplate?: never }

type FieldOptions<
  Value,
  Siblings = undefined,
  Root extends z.ZodObject = never,
> = ListTitle<Value> & {
  /** Match one sibling's value, any listed value, or a truthy field by name. */
  showWhen?: ShowWhen<Siblings>
  widget?: 'color' | 'hidden' | 'radio' | 'range' | 'textarea'
  placeholder?: string
  layout?: 'two-column' | 'single-column' | 'no-title'
  column?: ForString<Value, boolean>
  /** Show a preview and uploader alongside the editable URL. */
  asset?: ForString<Value, 'image' | 'video' | 'audio'>
  /** Map list item fields to CSV column bindings on the root config. */
  csvHints?: NonNullable<Value> extends readonly (infer Item extends object)[]
    ? Partial<Record<StringKeys<Item>, CsvHint<StringKeys<z.output<Root>>>>>
    : never
  optionsFrom?: ForString<Value, OptionsFrom<Root>>
  rows?: number
  enumNames?: string extends Value
    ? never
    : Record<Extract<Value, string>, string>
  enumOrder?: readonly Extract<Value, string>[]
}

type Editor<Config, Root extends z.ZodObject> = {
  /** Nested editors read dropdown options and CSV bindings from this schema. */
  root?: Root
  /** Mix individual groups and group lists without spreading. The first group opens by default. */
  groups?: EditorGroups<FieldName<Config>>
  layout?: 'pair'
  order?: readonly (FieldName<Config> | '*')[]
  fields?: {
    [Key in keyof Config]?: FieldOptions<Config[Key], Omit<Config, Key>, Root>
  }
}

export function editorField<Schema extends z.ZodType>(
  schema: Schema,
  options: FieldOptions<z.output<Schema>>,
) {
  return schema.meta(fieldMetadata(options))
}

export const imageUrlSchema = editorField(z.url(), { asset: 'image' })

function fieldMetadata<Value, Siblings, Root extends z.ZodObject>({
  showWhen,
  titleKey,
  titleTemplate,
  ...controls
}: FieldOptions<Value, Siblings, Root>) {
  const metadata = Object.fromEntries(
    Object.entries(controls).map(([key, value]) => [`ui:${key}`, value]),
  )
  if (typeof showWhen === 'string') {
    metadata['ui:when'] = [showWhen]
  } else if (showWhen) {
    const [[field, match]] = Object.entries(showWhen)
    metadata['ui:when'] = Array.isArray(match)
      ? [field, ...match]
      : [field, match]
  }
  if (titleTemplate)
    metadata['ui:options'] = { titleTemplate, collapsible: true }
  if (titleKey) metadata['ui:options'] = { titleKey, collapsible: true }
  return metadata
}

export function defineEditor<
  Schema extends z.ZodObject,
  Root extends z.ZodObject = Schema,
>(
  schema: Schema,
  { groups, layout, order, fields }: Editor<z.output<Schema>, Root>,
): Schema {
  const properties = { ...schema.shape }
  for (const key in fields) {
    const options = fields[key]
    if (!options) continue
    properties[key] = properties[key].meta(fieldMetadata(options))
  }

  // Database JSON can reorder keys. Keep nested fields in declaration order.
  return schema.clone({ ...schema.def, shape: properties }).meta({
    ...schema.meta(),
    'ui:groups': groups?.flat(),
    'ui:order':
      order ?? (groups ? undefined : [...Object.keys(properties), '*']),
    'ui:layout': layout,
  })
}
