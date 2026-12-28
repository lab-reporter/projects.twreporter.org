import { z } from 'zod'

export const numericText = z
  .string()
  .trim()
  .regex(/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/)
  .transform((value) => Number(value.replaceAll(',', '')))
  .pipe(z.number())

export function createNumberFormatter(options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat('zh-TW', options)
}

export const formatNumber = createNumberFormatter().format
