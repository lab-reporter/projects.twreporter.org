import { rgb } from 'd3-color'
import type { Color } from '../../components/layout/config.ts'

const lumaWeights = { red: 0.2126, green: 0.7152, blue: 0.0722 } as const
const darkLumaThreshold = 140

export function isDarkColor(color: Color) {
  const { r, g, b } = rgb(color)
  const luma =
    r * lumaWeights.red + g * lumaWeights.green + b * lumaWeights.blue
  return luma < darkLumaThreshold
}

export const chartPalette = [
  'var(--chart-olive-3)',
  'var(--chart-blue-3)',
  'var(--chart-earth-3)',
  'var(--chart-mint-3)',
]
