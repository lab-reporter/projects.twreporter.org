import { isInlineCsv, isInlineJson } from '../../utils/graphic/inputs.ts'
import type { ComponentAttributes } from '../types.ts'
import { publicUrl } from './public-url.ts'

export function serializeHTMLAttr(attributes: ComponentAttributes) {
  return Object.entries(attributes)
    .map(([name, value]) => {
      let text = String(value)
      if (
        text &&
        ((name === 'src' && !isInlineCsv(text)) ||
          (name === 'config' && !isInlineJson(text)))
      ) {
        text = publicUrl(text)
      }
      const escaped = text
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      return `  ${name}="${escaped}"`
    })
    .join('\n')
}
