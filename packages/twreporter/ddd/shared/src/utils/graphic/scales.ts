import { extent, least, max } from 'd3-array'
import { scaleOrdinal } from 'd3-scale'
import { chartLayout, estimateLabelWidth } from './chart-layout.ts'
import { chartPalette } from './colors.ts'

export type AxisDomain = [number | undefined, number | undefined]

export function linearDomain(
  values: Iterable<number>,
  bounds?: AxisDomain,
): [number, number] {
  const [min = 0, max = 0] = extent(values)
  const lo = bounds?.[0] ?? Math.min(0, min)
  const hi = bounds?.[1] ?? Math.max(0, max)
  return [lo, lo === hi ? lo + 1 : hi]
}

export function chartSeries({
  names,
  colors,
  palette = chartPalette,
}: {
  names: Iterable<string>
  colors: Readonly<Record<string, string>>
  palette?: readonly string[]
}) {
  const fallback = scaleOrdinal<string, string>(names, palette)
  const color = (name: string) =>
    Object.hasOwn(colors, name) ? colors[name] : fallback(name)
  const items = fallback
    .domain()
    .map((label) => ({ label, color: color(label) }))
  return { items, color }
}

export function tickLabelWidth(
  ticks: number[],
  format: (n: number) => string,
  fontSize?: number,
) {
  return max(ticks, (tick) => estimateLabelWidth(format(tick), fontSize)) ?? 0
}

export function nearestTick(ticks: number[], value: number) {
  return least(ticks, (tick) => Math.abs(tick - value))
}

export function useMobileTicks(width: number) {
  return width > 0 && width <= chartLayout.mobileTicksMaxWidth
}
