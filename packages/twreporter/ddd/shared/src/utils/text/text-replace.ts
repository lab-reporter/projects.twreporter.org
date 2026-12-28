import { format } from 'd3-format'
import { numericText } from './format.ts'

// Accepts {{name}} and Python-style number formats:
// {{name::,}}, {{name::.1f}}, {{name::,.1f}} and {{name::.1%}}
const placeholders = /\{\{([^{}]+?)(?:::(,|,?\.\d+[f%]))?\}\}/g

export function textReplace(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return template.replace(
    placeholders,
    (placeholder, key: string, specifier?: string) => {
      if (!Object.hasOwn(values, key)) return placeholder
      if (!specifier) return values[key]
      const number = numericText.safeParse(values[key])
      if (!number.success) return values[key]
      // A bare "," switches to exponents at 13 digits.
      return format(specifier === ',' ? ',~f' : specifier)(number.data)
    },
  )
}
