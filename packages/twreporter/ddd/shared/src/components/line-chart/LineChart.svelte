<script lang="ts">
  import { lineChartDefaults as defaults } from '../chart/defaults.ts'
  import {
    chartLayout,
    estimateLabelWidth,
  } from '../../utils/graphic/chart-layout.ts'
  import { textReplace } from '../../utils/text/text-replace.ts'
  import {
    chartSeries,
    useMobileTicks,
    linearDomain,
    nearestTick,
    tickLabelWidth,
    type AxisDomain,
  } from '../../utils/graphic/scales.ts'
  import { verticalLabelParts } from '../../utils/text/vertical-label.ts'
  import { max } from 'd3-array'
  import { scaleLinear } from 'd3-scale'
  import AnnotationLine from '../chart/AnnotationLine.svelte'
  import { axisFormat } from '../chart/axis-format.ts'
  import type {
    AnnotationLineConfig,
    ChineseNumberMode,
    TooltipRow,
  } from '../chart/config.ts'
  import Legend from '../chart/Legend.svelte'
  import TooltipOverlay, {
    type TooltipPosition,
  } from '../tooltip/TooltipOverlay.svelte'
  import TooltipRows from '../chart/TooltipRows.svelte'

  const gradientId = $props.id()
  const layout = {
    edgePadding: 4,
    minRightPadding: 8,
    minTickSpacing: 70,
    labelHeadroom: 26,
    labelLineHeight: 20,
    labelAbove: 13,
    labelBelow: 24,
    labelBaseline: 4,
    labelGap: 6,
    minHitRadius: 10,
    hoverGrowth: 0.5,
    ringGap: 3,
    hitPadding: 2,
  } as const

  type LinePoint = {
    series: string
    x: number
    value: number | null
    valueLabel?: string
    tooltip?: string
    tooltipRows?: readonly TooltipRow[]
  }
  type PlottedPoint = LinePoint & { value: number }

  const {
    label,
    data,
    colors = {},
    annotations = [],
    showLegend = defaults.showLegend,
    pointColor,
    lineSegmentStyle,
    showArea = defaults.showArea,
    showTooltip = defaults.showTooltip,
    showTooltipValue = defaults.showTooltipValue,
    showValue = defaults.showValue,
    showXAxis = defaults.showXAxis,
    hoverFocusXAxis = defaults.hoverFocusXAxis,
    hoverFocusYAxis = defaults.hoverFocusYAxis,
    showYAxis = defaults.showYAxis,
    showXGrid = defaults.showXGrid,
    gridHover = defaults.gridHover,
    showYGrid = defaults.showYGrid,
    chartBackdrop = defaults.chartBackdrop,
    xLabel,
    yLabel,
    yLabelHorizontalTexts = [],
    xDomain,
    yDomain,
    xTickCount = defaults.xTickCount,
    mobileXTickCount,
    mobileYTickCount,
    showAllXTicks = defaults.showAllXTicks,
    yTickCount = defaults.yTickCount,
    connectGaps = defaults.connectGaps,
    gapDasharray = defaults.gapDasharray,
    lineWidth = defaults.lineWidth,
    linePointRadius = defaults.linePointRadius,
    formatX = String,
    valueSuffix = '',
    useChineseNumber = defaults.useChineseNumber,
    formatValue = (value) => `${value}${valueSuffix}`,
    valueTitle,
    valueColor,
    tooltipLabel,
    tooltipLabelTemplate,
  }: {
    label: string
    data: readonly LinePoint[]
    colors?: Record<string, string>
    annotations?: readonly AnnotationLineConfig[]
    showLegend?: boolean
    pointColor?: (series: string, x: number) => string | undefined
    lineSegmentStyle?: (
      series: string,
      fromX: number,
      toX: number,
    ) => { color?: string; dasharray?: string } | undefined
    showArea?: boolean
    showTooltip?: boolean
    showTooltipValue?: boolean
    showValue?: boolean | ((series: string, x: number) => boolean)
    showXAxis?: boolean
    hoverFocusXAxis?: boolean
    hoverFocusYAxis?: boolean
    showYAxis?: boolean
    showXGrid?: boolean
    gridHover?: boolean
    showYGrid?: boolean
    chartBackdrop?: boolean
    xLabel?: string
    yLabel?: string
    yLabelHorizontalTexts?: readonly string[]
    xDomain?: [number, number]
    yDomain?: AxisDomain
    xTickCount?: number
    mobileXTickCount?: number
    mobileYTickCount?: number
    showAllXTicks?: boolean
    connectGaps?: boolean
    gapDasharray?: string
    lineWidth?: number
    linePointRadius?: number
    yTickCount?: number
    formatX?: (value: number) => string
    valueSuffix?: string
    useChineseNumber?: ChineseNumberMode
    formatValue?: (value: number) => string
    valueTitle?: (series: string, x: number) => string | undefined
    valueColor?: (series: string, x: number) => string | undefined
    tooltipLabel?: (series: string, x: number) => string | undefined
    tooltipLabelTemplate?: string
  } = $props()

  const hoverRadius = $derived(linePointRadius + layout.hoverGrowth)
  const ringRadius = $derived(hoverRadius + layout.ringGap)
  const hitRadius = $derived(
    Math.max(layout.minHitRadius, ringRadius + layout.hitPadding),
  )

  let width = $state(0)
  let height = $state(0)
  let chart = $state<HTMLDivElement>()
  let active = $state<string>()
  let hoveredLine = $state<string>()
  let hovered = $state<
    PlottedPoint & {
      position: TooltipPosition
      rows?: readonly PlottedPoint[]
    }
  >()
  const formatTick = $derived(
    axisFormat(formatValue, { useChineseNumber, width, suffix: valueSuffix }),
  )
  const validData = $derived(
    data.filter(
      (point): point is PlottedPoint =>
        point.value !== null &&
        Number.isFinite(point.x) &&
        Number.isFinite(point.value),
    ),
  )
  function labelFor(point: Pick<PlottedPoint, 'value' | 'valueLabel'>) {
    return point.valueLabel ?? formatValue(point.value)
  }
  const { items, color: seriesColor } = $derived(
    chartSeries({ names: validData.map((point) => point.series), colors }),
  )
  const groups = $derived(
    items.map((item) => ({
      ...item,
      segments: segmentsFor(item.label),
      points: validData
        .filter((point) => point.series === item.label)
        .sort((a, b) => a.x - b.x),
    })),
  )
  function segmentsFor(series: string) {
    const segments: { x: number; value: number }[][] = []
    let current: { x: number; value: number }[] = []
    for (const point of data
      .filter((point) => point.series === series)
      .sort((a, b) => a.x - b.x)) {
      if (
        point.value === null ||
        !Number.isFinite(point.value) ||
        !Number.isFinite(point.x)
      ) {
        current = []
      } else {
        if (!current.length) segments.push(current)
        current.push({ x: point.x, value: point.value })
      }
    }
    return segments
  }
  const xValues = $derived(
    [...new Set(data.map((point) => point.x).filter(Number.isFinite))].sort(
      (a, b) => a - b,
    ),
  )
  const xExtent = $derived(
    xDomain ??
      (xValues.length ? [xValues[0], xValues[xValues.length - 1]] : [0, 1]),
  )
  const yExtent = $derived(
    linearDomain(
      [
        ...validData.map((point) => point.value),
        ...annotations.map((a) => a.value),
      ],
      yDomain,
    ),
  )
  const bottom = $derived(
    Math.max(
      0,
      height - (showXAxis ? chartLayout.xAxisHeight : layout.edgePadding),
    ),
  )
  const top = $derived(
    valueTitle
      ? layout.labelHeadroom + layout.labelLineHeight
      : showValue
        ? layout.labelHeadroom
        : chartLayout.plotTopPadding,
  )
  const yScale = $derived(scaleLinear(yExtent, [bottom, top]))
  const mobile = $derived(useMobileTicks(width))
  const yTicks = $derived(
    yScale.ticks(mobile ? (mobileYTickCount ?? yTickCount) : yTickCount),
  )
  const valueLabelPositions = $derived.by(() => {
    const positions = new Map<(typeof validData)[number], number>()
    for (const x of xValues) {
      const points = validData
        .filter((point) => point.x === x)
        .sort((a, b) => yScale(a.value) - yScale(b.value))
      let previous = -Infinity
      for (const point of points) {
        const pointY = yScale(point.value)
        const above = pointY - layout.labelAbove
        const y =
          above - previous < layout.labelLineHeight
            ? Math.max(
                pointY + layout.labelBelow,
                previous + layout.labelLineHeight,
              )
            : above
        positions.set(point, y)
        previous = y
      }
    }
    return positions
  })
  const labelPadding = $derived(
    showValue
      ? (max(validData, (point) => estimateLabelWidth(labelFor(point))) ?? 0) /
          2
      : 0,
  )
  const left = $derived(
    Math.max(
      layout.edgePadding,
      labelPadding,
      showXAxis ? estimateLabelWidth(formatX(xExtent[0])) / 2 : 0,
      showYAxis && yTicks.length
        ? tickLabelWidth(yTicks, formatTick) + chartLayout.tickLabelGap
        : 0,
    ),
  )
  const right = $derived.by(() => {
    if (!showXAxis) return Math.max(labelPadding, layout.edgePadding)
    const sideLabelWidth = max(validData, (point) => {
      const labelY = valueLabelPositions.get(point) ?? 0
      if (labelY + layout.labelBaseline < bottom) return 0
      return (
        estimateLabelWidth(labelFor(point)) +
        linePointRadius +
        2 * layout.labelGap
      )
    })
    return Math.max(
      layout.minRightPadding,
      labelPadding,
      estimateLabelWidth(formatX(xExtent[1])) / 2,
      sideLabelWidth ?? 0,
    )
  })
  const xScale = $derived(
    scaleLinear()
      .domain(
        xExtent[0] === xExtent[1] ? [xExtent[0] - 1, xExtent[0] + 1] : xExtent,
      )
      .range([left, Math.max(left, width - right)]),
  )
  const mobileTickCount = $derived(mobile ? mobileXTickCount : undefined)
  const mobileTickIndices = $derived.by(() => {
    if (mobileTickCount === undefined) return undefined
    const count = Math.min(xValues.length, Math.max(2, mobileTickCount))
    return new Set(
      Array.from({ length: count }, (_, index) =>
        Math.round((index * (xValues.length - 1)) / Math.max(1, count - 1)),
      ),
    )
  })
  const xTicks = $derived.by(() => {
    if (mobileTickIndices)
      return xValues.filter((_, index) => mobileTickIndices.has(index))
    if (showAllXTicks) return xValues
    const capacity = Math.floor((width - left - right) / layout.minTickSpacing)
    const count = Math.max(1, Math.min(xTickCount, capacity))
    const step = Math.max(1, Math.ceil(xValues.length / count))
    return xValues.filter(
      (_, index) => index % step === 0 || index === xValues.length - 1,
    )
  })
  const focused = $derived(
    active ?? (hovered?.rows ? undefined : (hovered?.series ?? hoveredLine)),
  )
  function isDimmed(series: string) {
    if (focused !== undefined) return focused !== series
    return (
      hovered?.rows !== undefined &&
      !hovered.rows.some((row) => row.series === series)
    )
  }
  const focusedYTicks = $derived(
    (hovered?.rows ?? (hovered ? [hovered] : [])).map((point) =>
      nearestTick(yTicks, point.value),
    ),
  )
  function hoverTick(tick: number, position: TooltipPosition) {
    const rows = validData.filter((point) => point.x === tick)
    if (!rows.length) {
      hovered = undefined
      return
    }
    hovered = { ...rows[0], position, rows }
  }
  function trackTick(tick: number, event: PointerEvent) {
    if (event.pointerType !== 'touch') {
      hoverTick(tick, { x: event.clientX, y: event.clientY })
    }
  }
  function leavePointer(event: PointerEvent) {
    if (event.pointerType !== 'touch') hovered = undefined
  }
  function hoverPoint(point: PlottedPoint, position: TooltipPosition) {
    hovered = { ...point, position }
  }
  function path(points: readonly { x: number; value: number }[]) {
    return points
      .map(
        (point, index) =>
          `${index ? 'L' : 'M'}${xScale(point.x)},${yScale(point.value)}`,
      )
      .join(' ')
  }
</script>

<div
  class="chart"
  bind:this={chart}
  class:plain={!chartBackdrop}
  class:axis-hovered={hovered !== undefined}
>
  {#if showLegend && items.length > 1}<Legend
      {items}
      active={focused ?? hovered?.rows?.map((row) => row.series)}
      onhover={(name) => (active = name)}
    />{/if}
  <div class="chart-body">
    {#if showYAxis && yLabel}
      <div class="axis-label y-label">
        {#each verticalLabelParts(yLabel, yLabelHorizontalTexts) as part}
          {#if part.horizontal}
            <span class="horizontal-text">{part.text}</span>
          {:else}
            {part.text}
          {/if}
        {/each}
      </div>
    {/if}
    <div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
        {#if validData.length && width > left && height > chartLayout.plotTopPadding + chartLayout.xAxisHeight}
          {#if showXGrid}
            {#each xTicks as tick}
              <g
                role="group"
                aria-label={formatX(tick)}
                onpointerenter={(event) => trackTick(tick, event)}
                onpointermove={(event) => trackTick(tick, event)}
                onpointerleave={leavePointer}
              >
                <line
                  class="grid x-grid"
                  x1={xScale(tick)}
                  x2={xScale(tick)}
                  y1={chartLayout.plotTopPadding}
                  y2={bottom}
                />
                {#if gridHover}<line
                    class="x-grid-hit"
                    x1={xScale(tick)}
                    x2={xScale(tick)}
                    y1={chartLayout.plotTopPadding}
                    y2={bottom}
                  />{/if}
              </g>
            {/each}
          {/if}
          {#if showYGrid}
            {#each yTicks as tick}
              <line
                class="grid y-grid"
                x1={left}
                x2={width - right}
                y1={yScale(tick)}
                y2={yScale(tick)}
              />
            {/each}
          {/if}
          {#if showYAxis}
            <line
              class="baseline y-axis"
              x1={left}
              x2={left}
              y1={chartLayout.plotTopPadding}
              y2={bottom}
            />
            {#each yTicks as tick}
              <text
                class:axis-focused={focusedYTicks.includes(tick)}
                class:axis-focus-disabled={!hoverFocusYAxis}
                class="axis-tick"
                x={left - chartLayout.tickLabelGap}
                y={yScale(tick)}
                text-anchor="end"
                dominant-baseline="middle">{formatTick(tick)}</text
              >
            {/each}
          {/if}
          {#if showXAxis}
            <line
              class="baseline x-axis"
              x1={left}
              x2={width - right}
              y1={bottom}
              y2={bottom}
            />
            {#each xTicks as tick}
              <g
                role="button"
                tabindex="0"
                aria-label={`查看 ${formatX(tick)}`}
                onpointerenter={(event) => trackTick(tick, event)}
                onpointermove={(event) => trackTick(tick, event)}
                onpointerleave={leavePointer}
                onclick={(event) =>
                  hoverTick(tick, { anchor: event.currentTarget })}
                onfocus={(event) =>
                  hoverTick(tick, { anchor: event.currentTarget })}
                onblur={() => (hovered = undefined)}
                onkeydown={(event) => {
                  if (event.key === 'Escape') hovered = undefined
                }}
              >
                <text
                  class:axis-focused={hovered?.x === tick}
                  class:axis-focus-disabled={!hoverFocusXAxis}
                  class="axis-tick"
                  x={xScale(tick)}
                  y={height - layout.edgePadding}
                  text-anchor="middle">{formatX(tick)}</text
                >
              </g>
            {/each}
          {/if}
          {#if hovered}
            <line
              class="hover-indicator"
              x1={xScale(hovered.x)}
              x2={xScale(hovered.x)}
              y1={top}
              y2={bottom}
            />
          {/if}
          {#each annotations as annotation}
            {#if annotation.value >= yScale.domain()[0] && annotation.value <= yScale.domain()[1]}
              <AnnotationLine
                label={annotation.label}
                x1={left}
                x2={xScale.range()[1]}
                y1={yScale(annotation.value)}
              />
            {/if}
          {/each}
          {#each groups as group, index}
            <g class:dimmed={isDimmed(group.label)}>
              {#each connectGaps ? group.segments.slice(1) : [] as segment, segmentIndex}
                {@const previous = group.segments[segmentIndex]}
                <path
                  d={path([previous[previous.length - 1], segment[0]])}
                  fill="none"
                  stroke={group.color}
                  stroke-width={lineWidth}
                  stroke-dasharray={gapDasharray}
                  stroke-linecap="round"
                />
              {/each}
              {#if showArea && group.points.length > 1}
                <defs>
                  <linearGradient
                    id={`${gradientId}-area-${index}`}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stop-color={group.color}
                      stop-opacity="0.5"
                    />
                    <stop
                      offset="100%"
                      stop-color={group.color}
                      stop-opacity="0"
                    />
                  </linearGradient>
                </defs>
                {#each group.segments as segment}
                  <path
                    d={`${path(segment)} L${xScale(segment[segment.length - 1].x)},${yScale(Math.max(yExtent[0], Math.min(yExtent[1], 0)))} L${xScale(segment[0].x)},${yScale(Math.max(yExtent[0], Math.min(yExtent[1], 0)))} Z`}
                    fill={`url(#${gradientId}-area-${index})`}
                  />
                {/each}
              {/if}
              {#each group.segments as segment}
                <g
                  role="group"
                  aria-label={group.label}
                  onpointerenter={() => {
                    hoveredLine = group.label
                    hovered = undefined
                  }}
                  onpointerleave={() => (hoveredLine = undefined)}
                >
                  <path class="line-hit" d={path(segment)} />
                </g>
                {#each lineSegmentStyle && segment.length > 1 ? segment
                      .slice(1)
                      .map( (point, index) => [segment[index], point] ) : [segment] as part}
                  {@const style = lineSegmentStyle?.(
                    group.label,
                    part[0].x,
                    part[part.length - 1].x,
                  )}
                  <path
                    d={path(part)}
                    fill="none"
                    stroke={style?.color ?? group.color}
                    stroke-dasharray={style?.dasharray}
                    stroke-width={lineWidth}
                    stroke-linejoin="round"
                    stroke-linecap="round"
                  />
                {/each}
              {/each}
              {#each group.points as point}
                <g
                  style:--point-hover-radius={`${hoverRadius}px`}
                  role="button"
                  tabindex="0"
                  aria-label={point.tooltip ??
                    `${group.label} ${formatX(point.x)} ${labelFor(point)}`}
                  onpointerenter={(event) => {
                    if (event.pointerType !== 'touch') {
                      hoverPoint(point, { x: event.clientX, y: event.clientY })
                    }
                  }}
                  onpointermove={(event) => {
                    if (hovered && event.pointerType !== 'touch') {
                      hovered.position = { x: event.clientX, y: event.clientY }
                    }
                  }}
                  onpointerleave={leavePointer}
                  onclick={(event) =>
                    hoverPoint(point, { anchor: event.currentTarget })}
                  onfocus={(event) =>
                    hoverPoint(point, { anchor: event.currentTarget })}
                  onblur={() => (hovered = undefined)}
                  onkeydown={(event) => {
                    if (event.key === 'Escape') hovered = undefined
                  }}
                >
                  <circle
                    cx={xScale(point.x)}
                    cy={yScale(point.value)}
                    r={hitRadius}
                    fill="transparent"
                  />
                  <circle
                    class="point-ring"
                    cx={xScale(point.x)}
                    cy={yScale(point.value)}
                    r={ringRadius}
                    stroke={pointColor?.(group.label, point.x) ?? group.color}
                  />
                  <circle
                    cx={xScale(point.x)}
                    cy={yScale(point.value)}
                    r={linePointRadius}
                    fill={pointColor?.(group.label, point.x) ?? group.color}
                  />
                </g>
              {/each}
            </g>
          {/each}
          {#each groups as group}
            <g class:dimmed={isDimmed(group.label)}>
              {#each group.points as point, pointIndex}
                {#if (typeof showValue === 'function' ? showValue(group.label, point.x) : showValue) || hoveredLine === group.label || (hovered?.x === point.x && (hovered.rows !== undefined || hovered.series === group.label))}
                  {@const labelY =
                    valueLabelPositions.get(point) ??
                    yScale(point.value) - layout.labelAbove}
                  {@const beside =
                    showXAxis && labelY + layout.labelBaseline >= bottom}
                  {@const onRight =
                    pointIndex === group.points.length - 1 ||
                    xScale(point.x) <= width / 2}
                  {@const labelX =
                    xScale(point.x) +
                    (beside
                      ? (onRight ? 1 : -1) * (linePointRadius + layout.labelGap)
                      : 0)}
                  <text
                    class="value"
                    style:fill={valueColor?.(group.label, point.x)}
                    class:dimmed={hovered
                      ? !(
                          hovered.x === point.x &&
                          (hovered.rows !== undefined ||
                            hovered.series === group.label)
                        )
                      : hoveredLine !== undefined &&
                        hoveredLine !== group.label}
                    class:highlighted={hovered?.x === point.x &&
                      (hovered.rows !== undefined ||
                        hovered.series === group.label)}
                    x={labelX}
                    y={beside
                      ? Math.min(
                          yScale(point.value) + layout.labelBaseline,
                          bottom - layout.labelGap,
                        )
                      : labelY}
                    text-anchor={beside
                      ? onRight
                        ? 'start'
                        : 'end'
                      : pointIndex === 0
                        ? 'start'
                        : pointIndex === group.points.length - 1
                          ? 'end'
                          : 'middle'}
                    pointer-events="none"
                  >
                    {#if valueTitle?.(group.label, point.x)}
                      {#each [valueTitle(group.label, point.x), labelFor(point)] as line, lineIndex}
                        <tspan
                          x={labelX}
                          dy={`${lineIndex === 0 ? -chartLayout.labelLineHeightEm : chartLayout.labelLineHeightEm}em`}
                          >{line}</tspan
                        >
                      {/each}
                    {:else}
                      {labelFor(point)}
                    {/if}
                  </text>
                {/if}
              {/each}
            </g>
          {/each}
        {/if}
      </svg>
    </div>
  </div>
  {#if showXAxis && xLabel}<div class="axis-label bottom">{xLabel}</div>{/if}
</div>
{#if showTooltip && hovered}
  {@const pointX = hovered.x}
  <TooltipOverlay {...hovered.position} boundary={chart} title={formatX(pointX)}
    ><TooltipRows
      entries={(hovered.rows ?? [hovered]).map((row) => {
        const color = seriesColor(row.series)
        const name = tooltipLabel
          ? tooltipLabel(row.series, pointX)
          : row.series
        return {
          tooltip: row.tooltip,
          tooltipRows: row.tooltipRows,
          color,
          fallbackRows: [
            {
              label:
                tooltipLabelTemplate && name
                  ? textReplace(tooltipLabelTemplate, { name })
                  : (name ?? row.series),
              value: showTooltipValue ? labelFor(row) : undefined,
              color,
            },
          ],
        }
      })}
    /></TooltipOverlay
  >{/if}

<style>
  .axis-focused:not(.axis-focus-disabled) {
    font-weight: 700;
    fill: var(--text-color);
  }
  .axis-tick {
    transition: opacity 150ms ease;
  }
  .axis-hovered .axis-tick:not(.axis-focused):not(.axis-focus-disabled) {
    opacity: 0.25;
  }
  @media (prefers-reduced-motion: reduce) {
    .axis-tick {
      transition: none;
    }
  }
  .hover-indicator {
    stroke: var(--neutral-gray-500);
    stroke-width: 1px;
    stroke-dasharray: 2 2;
    pointer-events: none;
  }
  .baseline {
    stroke: var(--neutral-gray-500);
    pointer-events: none;
  }
  .chart {
    display: flex;
    flex-direction: column;
    height: var(--line-chart-height, 100%);
    min-height: 0;
    min-width: 0;
    box-sizing: border-box;
    padding: 12px 8px 8px;
    gap: 7px;
    background: var(--neutral-gray-50);
    color: var(--text-color);
    font-size: var(--text-xs);
    --y-label-horizontal-offset: 1px;
  }
  .chart.plain {
    padding: 0;
    background: transparent;
  }
  .chart-body {
    display: flex;
    align-items: center;
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    gap: 4px;
  }
  .horizontal-text {
    transform: translateX(1px);
    display: inline-block;
    writing-mode: vertical-rl;
    text-orientation: sideways;
    letter-spacing: 0;
  }
  .y-label {
    display: flex;
    align-items: center;
    flex-shrink: 0;
    writing-mode: vertical-rl;
    text-orientation: upright;
    white-space: nowrap;
    letter-spacing: 0.05em;
  }
  .plot {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    align-self: stretch;
    width: 100%;
    aspect-ratio: var(--line-chart-aspect-ratio, 4 / 3);
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    overflow: visible;
  }
  text {
    fill: var(--neutral-gray-700);
  }
  .value {
    fill: var(--neutral-gray-700);
    transition: opacity 150ms ease;
    paint-order: stroke;
    stroke-opacity: 0.7;
    stroke: var(--neutral-gray-50);
    stroke-width: 4px;
    stroke-linejoin: round;
  }
  .plain .value {
    stroke: var(--background, var(--neutral-white, #fff));
  }
  .value.highlighted {
    font-weight: 500;
  }
  .dimmed {
    opacity: 0.25;
  }
  .grid {
    stroke: var(--neutral-gray-300);
    pointer-events: none;
  }
  .x-grid-hit {
    stroke: transparent;
    stroke-width: 16px;
    pointer-events: stroke;
  }
  path {
    pointer-events: none;
  }
  .line-hit {
    fill: none;
    stroke: transparent;
    stroke-width: 12px;
    pointer-events: stroke;
  }
  .x-grid {
    stroke: var(--neutral-gray-200);
  }
  .axis-label {
    color: var(--neutral-gray-700);
    letter-spacing: 0.025em;
  }
  .bottom {
    text-align: center;
  }
  g {
    transition: opacity 150ms ease;
  }
  g[role='button'] {
    cursor: pointer;
  }
  .point-ring {
    fill: var(--neutral-gray-50);
    stroke-width: 2px;
    opacity: 0;
    pointer-events: none;
  }
  .plain .point-ring {
    fill: var(--background, var(--neutral-white, #fff));
  }
  g[role='button']:hover .point-ring,
  g[role='button']:focus .point-ring {
    opacity: 1;
  }
  g[role='button']:hover circle:last-child,
  g[role='button']:focus circle:last-child {
    r: var(--point-hover-radius);
  }
  @media (prefers-reduced-motion: reduce) {
    .value {
      transition: none;
    }
    g {
      transition: none;
    }
  }
</style>
