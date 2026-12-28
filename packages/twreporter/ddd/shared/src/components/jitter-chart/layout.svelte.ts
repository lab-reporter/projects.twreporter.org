import { extent, group, max, median } from 'd3-array'
import { scaleBand, scaleLinear, scaleLog } from 'd3-scale'
import { jitterChartDefaults as defaults } from '../chart/defaults.ts'
import { axisFormat } from '../chart/axis-format.ts'
import { chartLayout, xAxisHeight } from '../../utils/graphic/chart-layout.ts'
import { linearDomain, tickLabelWidth } from '../../utils/graphic/scales.ts'
import { formatNumber } from '../../utils/text/format.ts'
import { textReplace } from '../../utils/text/text-replace.ts'
import type { JitterLayoutOptions, JitterPoint } from './types.ts'

// Distances are in pixels. Band fractions apply to both rows and columns.
const layout = {
  topPadding: 20,
  hiddenAxisFooter: 8,
  labels: {
    groupFontRatio: 8 / 7,
    padding: 12,
    // Space for vertical text, relative to its font size.
    gutterEm: 2,
    firstLineInset: 5,
    groupLinePadding: 8,
    groupLineInset: 6,
  },
  ticks: {
    minLabelWidth: 4,
    minLogLabels: 2,
    edgePadding: 2,
    horizontalGap: 8,
    verticalPadding: 8,
  },
  minCategorySize: 80,
  groupPaddingFraction: 0.08,
  points: {
    gap: 2,
    bandFraction: 0.84,
  },
  annotations: { lineOverhang: 8, medianBandFraction: 0.72 },
} as const

function groupPoints(
  data: readonly JitterPoint[],
  categoryCharWidth: number,
  groupCharWidth: number,
) {
  const categories = [...new Set(data.map((point) => point.category))]
  const groups = group(
    data,
    (p) => p.group ?? '',
    (p) => p.category,
  )
  const names = [...groups.keys()]
  const samples = names.flatMap((name) =>
    categories.map((category) => {
      const rows = groups.get(name)?.get(category) ?? []
      return { name, category, rows, median: median(rows, (p) => p.value) }
    }),
  )
  const { padding } = layout.labels
  const categorySize = Math.max(
    layout.minCategorySize,
    (max(categories, (c) => c.length) ?? 0) * categoryCharWidth + padding,
  )
  const groupSize =
    (max(names, (name) => name.length) ?? 0) * groupCharWidth + padding
  const size =
    Math.max(categorySize * categories.length, groupSize) * names.length
  return { names, categories, samples, size }
}

function valueAxis({
  data,
  annotations = [],
  valueScale,
  yMin,
  yMax,
  yTickCount = defaults.yTickCount,
}: JitterLayoutOptions) {
  const lines = annotations.filter((a) => a.type !== 'median')
  const values = [...data.map((p) => p.value), ...lines.map((a) => a.value)]
  if (valueScale !== 'log') {
    const scale = scaleLinear().domain(linearDomain(values, [yMin, yMax]))
    return { scale, ticks: scale.ticks(yTickCount), lines }
  }

  const scale = scaleLog()
  const [min = 1, max = scale.base()] = extent(values)
  const lo = yMin ?? min
  const hi = yMax ?? max
  scale.domain([lo, lo === hi ? lo * scale.base() : hi]).nice()
  const [start, end] = scale.domain()
  scale.domain([yMin ?? start, yMax ?? end])
  const ticks = scale.ticks(yTickCount)
  const format = scale.tickFormat(yTickCount)
  const major = ticks.filter((tick) => format(tick))
  return {
    scale,
    ticks: major.length >= layout.ticks.minLogLabels ? major : ticks,
    lines,
  }
}

/** Finds the free spot closest to the center line for each sorted position. */
function swarm(positions: readonly number[], spacing: number) {
  const offsets: number[] = []
  let first = 0
  for (const position of positions) {
    while (position - positions[first] >= spacing) first++
    const near = offsets.slice(first).map((offset, index) => ({
      offset,
      reach: Math.sqrt(
        spacing ** 2 - (position - positions[first + index]) ** 2,
      ),
    }))
    const spots = near.flatMap(({ offset, reach }) => [
      offset - reach,
      offset + reach,
    ])
    const free = [0, ...spots]
      .sort((a, b) => Math.abs(a) - Math.abs(b))
      .find((x) =>
        // Allow for rounding when dots touch.
        near.every((dot) => Math.abs(x - dot.offset) > dot.reach - 1e-6),
      )
    offsets.push(free ?? 0)
  }
  return offsets
}

export class JitterLayout {
  private readonly getOptions: () => JitterLayoutOptions

  constructor(getOptions: () => JitterLayoutOptions) {
    this.getOptions = getOptions
  }

  private options = $derived.by(() => this.getOptions())

  chartWidth = $state(0)
  width = $state(0)
  height = $state(0)
  vertical = $derived(this.options.stackVertically ?? defaults.stackVertically)
  showXAxis = $derived(this.options.showXAxis ?? defaults.showXAxis)
  radius = $derived(this.options.pointRadius ?? defaults.pointRadius)

  private xFontSize = $derived(
    this.options.xAxisFontSize ?? chartLayout.baseFontSize,
  )
  private yFontSize = $derived(
    this.options.yAxisFontSize ?? chartLayout.baseFontSize,
  )
  valueFontSize = $derived(this.vertical ? this.xFontSize : this.yFontSize)
  categoryFontSize = $derived(this.vertical ? this.yFontSize : this.xFontSize)
  groupFontSize = $derived(this.categoryFontSize * layout.labels.groupFontRatio)

  private grouped = $derived(
    groupPoints(this.options.data, this.categoryFontSize, this.groupFontSize),
  )
  private axis = $derived(valueAxis(this.options))
  private hasGroups = $derived(this.grouped.names.some(Boolean))
  private footer = $derived(
    this.showXAxis
      ? xAxisHeight(this.xFontSize) +
          (!this.vertical && this.hasGroups
            ? this.groupFontSize + layout.labels.groupLinePadding
            : 0)
      : layout.hiddenAxisFooter,
  )
  readonly top = layout.topPadding
  bottom = $derived(this.height - this.footer)
  private xFontScale = $derived(this.xFontSize / chartLayout.baseFontSize)
  firstLabelY = $derived(
    this.bottom +
      xAxisHeight(this.xFontSize) -
      layout.labels.firstLineInset * this.xFontScale,
  )
  secondLabelY = $derived(
    this.height - layout.labels.groupLineInset * this.xFontScale,
  )
  rowsHeight = $derived(
    this.vertical
      ? `${this.top + this.grouped.size + this.footer}px`
      : undefined,
  )
  minWidth = $derived(this.vertical ? undefined : `${this.grouped.size}px`)

  private bounds = $derived(this.axis.scale.domain())
  private format = $derived(
    axisFormat(formatNumber, {
      useChineseNumber:
        this.options.useChineseNumber ?? defaults.useChineseNumber,
      width: this.chartWidth,
    }),
  )
  tickWidth = $derived(
    Math.max(
      layout.ticks.minLabelWidth,
      tickLabelWidth(this.axis.ticks, this.format, this.valueFontSize),
    ),
  )
  inset = $derived(
    this.vertical
      ? Math.max(this.radius, this.tickWidth / 2) + layout.ticks.edgePadding
      : 0,
  )
  scale = $derived(
    this.axis.scale
      .copy()
      .range(
        this.vertical
          ? [this.inset, this.width - this.inset]
          : [this.bottom, this.top],
      ),
  )
  ticks = $derived.by(() => {
    const spacing = this.vertical
      ? this.tickWidth + layout.ticks.horizontalGap
      : this.valueFontSize + layout.ticks.verticalPadding
    const ticks = []
    let previous = -Infinity
    for (const value of this.axis.ticks) {
      const position = this.scale(value)
      if (Math.abs(position - previous) < spacing) continue
      ticks.push({ position, label: this.format(value) })
      previous = position
    }
    return ticks
  })
  tickPositions = $derived(this.ticks.map((t) => t.position))

  groupGutter = $derived(
    this.hasGroups ? this.groupFontSize * layout.labels.gutterEm : 0,
  )
  categoryGutter = $derived(this.categoryFontSize * layout.labels.gutterEm)
  axisWidth = $derived(
    this.vertical
      ? this.groupGutter + this.categoryGutter
      : this.tickWidth + chartLayout.tickLabelGap,
  )
  private groupScale = $derived(
    scaleBand(
      this.grouped.names,
      this.vertical ? [this.top, this.bottom] : [0, this.width],
    )
      .paddingInner(layout.groupPaddingFraction)
      .paddingOuter(layout.groupPaddingFraction / 2),
  )
  groups = $derived(
    this.hasGroups
      ? this.grouped.names.map((name) => ({
          name,
          center:
            (this.groupScale(name) ?? 0) + this.groupScale.bandwidth() / 2,
        }))
      : [],
  )
  private categoryScale = $derived(
    scaleBand(this.grouped.categories, [0, this.groupScale.bandwidth()]),
  )
  private band = $derived(this.categoryScale.bandwidth())
  bands = $derived(
    this.grouped.samples.map(({ name, category, rows, median }) => {
      const center =
        (this.groupScale(name) ?? 0) +
        (this.categoryScale(category) ?? 0) +
        this.band / 2
      return {
        name,
        category,
        center,
        median,
        points: this.placePoints(rows, center),
      }
    }),
  )
  private centers = $derived(this.bands.map((b) => b.center))
  xGrid = $derived(this.vertical ? this.tickPositions : this.centers)
  yGrid = $derived(this.vertical ? this.centers : this.tickPositions)

  private inRange(value: number) {
    const [low, high] = this.bounds
    return value >= low && value <= high
  }

  private placePoints(rows: readonly JitterPoint[], center: number) {
    const { gap, bandFraction } = layout.points
    const spacing = this.radius * 2 + gap
    const limit = Math.max(0, this.band * bandFraction - spacing) / 2
    const dots = rows
      .filter((p) => this.inRange(p.value))
      .map((point) => ({ point, position: this.scale(point.value) }))
      .sort((a, b) => a.position - b.position)
    const offsets = swarm(
      dots.map((dot) => dot.position),
      spacing,
    )
    const reach = max(offsets, Math.abs) ?? 0
    const squeeze = reach > limit ? limit / reach : 1
    return dots.map(({ point, position }, index) => {
      const jitter = center + offsets[index] * squeeze
      return {
        point,
        x: this.vertical ? position : jitter,
        y: this.vertical ? jitter : position,
      }
    })
  }

  private referenceLine(value: number, start: number, end: number) {
    const position = this.scale(value)
    return this.vertical
      ? {
          x1: position,
          x2: position,
          y1: start,
          y2: end,
          alignEnd: position > this.width / 2,
        }
      : { x1: start, x2: end, y1: position }
  }

  lines = $derived.by(() => {
    const lines = []
    for (const { value, label } of this.axis.lines) {
      if (!this.inRange(value)) continue
      lines.push({
        label,
        ...this.referenceLine(
          value,
          this.vertical ? this.top - layout.annotations.lineOverhang : 0,
          this.vertical ? this.bottom : this.width,
        ),
      })
    }
    const half = (this.band * layout.annotations.medianBandFraction) / 2
    for (const annotation of this.options.annotations ?? []) {
      if (annotation.type !== 'median') continue
      for (const { center, median } of this.bands) {
        if (median === undefined || !this.inRange(median)) continue
        lines.push({
          centered: true,
          label: textReplace(annotation.label ?? '中位數 {{value}}', {
            value: formatNumber(median),
          }),
          ...this.referenceLine(median, center - half, center + half),
        })
      }
    }
    return lines
  })
}
