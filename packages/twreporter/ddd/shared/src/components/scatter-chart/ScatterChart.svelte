<script lang="ts">
  import { scatterChartDefaults as defaults } from '../chart/defaults.ts'
  import {
    chartLayout,
    estimateLabelWidth,
  } from '../../utils/graphic/chart-layout.ts'
  import { linearRegression } from './linear-regression.ts'
  import {
    chartSeries,
    linearDomain,
    nearestTick,
    tickLabelWidth,
    type AxisDomain,
  } from '../../utils/graphic/scales.ts'
  import { verticalLabelParts } from '../../utils/text/vertical-label.ts'
  import { scaleLinear } from 'd3-scale'
  import AnnotationLine from '../chart/AnnotationLine.svelte'
  import { axisFormat } from '../chart/axis-format.ts'
  import type {
    AnnotationLineConfig,
    ChineseNumberMode,
  } from '../chart/config.ts'
  import PlotGrid from '../chart/PlotGrid.svelte'
  import ChartPoint from '../chart/ChartPoint.svelte'
  import Legend from '../chart/Legend.svelte'
  import TitleParts from '../layout/TitleParts.svelte'
  import TooltipOverlay, {
    type TooltipPosition,
  } from '../tooltip/TooltipOverlay.svelte'
  import TooltipRows from '../chart/TooltipRows.svelte'

  const clipId = $props.id()
  const layout = {
    outerPadding: 8,
    rightPadding: 22,
    minYAxisWidth: 12,
    tickBaselineInset: 5,
    hoverLabelGap: 6,
    hoverLabelHeight: 18,
  } as const

  type Point = {
    series: string
    x: number
    y: number
    label?: string
    tooltip?: string
    tooltipRows?: readonly import('../chart/config.ts').TooltipRow[]
  }
  let {
    label,
    title = $bindable(''),
    editable = false,
    data,
    colors = {},
    annotations = [],
    chartBackdrop = defaults.chartBackdrop,
    showLegend = defaults.showLegend,
    showTooltip = defaults.showTooltip,
    showXAxis = defaults.showXAxis,
    showYAxis = defaults.showYAxis,
    showXGrid = defaults.showXGrid,
    showYGrid = defaults.showYGrid,
    hoverFocusXAxis = defaults.hoverFocusXAxis,
    hoverFocusYAxis = defaults.hoverFocusYAxis,
    pointRadius = defaults.pointRadius,
    pointOpacity = defaults.pointOpacity,
    showTrendLine = defaults.showTrendLine,
    xLabel,
    yLabel,
    tooltipXLabel,
    tooltipYLabel,
    tooltipSwatch = defaults.tooltipSwatch,
    yLabelHorizontalTexts = [],
    xDomain,
    yDomain,
    xTickCount = defaults.xTickCount,
    yTickCount = defaults.yTickCount,
    xSuffix = '',
    valueSuffix = '',
    useChineseNumber = defaults.useChineseNumber,
    formatX = (value) => `${value}${xSuffix}`,
    formatY = (value) => `${value}${valueSuffix}`,
  }: {
    label: string
    title?: string
    editable?: boolean
    data: readonly Point[]
    colors?: Record<string, string>
    annotations?: readonly AnnotationLineConfig[]
    chartBackdrop?: boolean
    showLegend?: boolean
    showTooltip?: boolean
    showXAxis?: boolean
    showYAxis?: boolean
    showXGrid?: boolean
    showYGrid?: boolean
    hoverFocusXAxis?: boolean
    hoverFocusYAxis?: boolean
    showTrendLine?: boolean
    pointRadius?: number
    pointOpacity?: number
    xLabel?: string
    yLabel?: string
    tooltipXLabel?: string
    tooltipYLabel?: string
    tooltipSwatch?: boolean
    yLabelHorizontalTexts?: readonly string[]
    xDomain?: AxisDomain
    yDomain?: AxisDomain
    xTickCount?: number
    yTickCount?: number
    xSuffix?: string
    valueSuffix?: string
    useChineseNumber?: ChineseNumberMode
    formatX?: (value: number) => string
    formatY?: (value: number) => string
  } = $props()
  let width = $state(0)
  let height = $state(0)
  let chart = $state<HTMLDivElement>()
  let active = $state<string>()
  let hovered = $state.raw<Point>()
  let tooltipPosition = $state<TooltipPosition>()
  const formatTickX = $derived(
    axisFormat(formatX, { useChineseNumber, width, suffix: xSuffix }),
  )
  const formatTickY = $derived(
    axisFormat(formatY, { useChineseNumber, width, suffix: valueSuffix }),
  )
  const points = $derived(
    data.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
  )
  const { items, color } = $derived(
    chartSeries({ names: points.map((point) => point.series), colors }),
  )
  const xExtent = $derived(
    linearDomain(
      points.map((p) => p.x),
      xDomain,
    ),
  )
  const yExtent = $derived(
    linearDomain(
      [...points.map((p) => p.y), ...annotations.map((a) => a.value)],
      yDomain,
    ),
  )
  const bottom = $derived(
    Math.max(
      layout.outerPadding,
      height - (showXAxis ? chartLayout.xAxisHeight : layout.outerPadding),
    ),
  )
  const yScale = $derived(
    scaleLinear(yExtent, [bottom, chartLayout.plotTopPadding]),
  )
  const yTicks = $derived(yScale.ticks(yTickCount))
  const left = $derived(
    showYAxis
      ? Math.max(
          layout.minYAxisWidth,
          tickLabelWidth(yTicks, formatTickY) + chartLayout.tickLabelGap,
        )
      : layout.outerPadding,
  )
  const right = $derived(Math.max(left, width - layout.rightPadding))
  const xScale = $derived(scaleLinear(xExtent, [left, right]))
  const xTicks = $derived(xScale.ticks(xTickCount))
  const focusedX = $derived(hovered && nearestTick(xTicks, hovered.x))
  const focusedY = $derived(hovered && nearestTick(yTicks, hovered.y))
  const trend = $derived(linearRegression(points))
</script>

<div class="chart" class:plain={!chartBackdrop} bind:this={chart}>
  {#if editable || title.trim()}
    <h2 class="title">
      <TitleParts bind:title {editable} placeholder={label} />
    </h2>
  {/if}
  {#if showLegend && items.length > 1}<Legend
      {items}
      active={active ?? hovered?.series}
      onhover={(value) => (active = value)}
    />{/if}
  <div class="chart-body">
    {#if showYAxis && yLabel}<div class="y-label">
        {#each verticalLabelParts(yLabel, yLabelHorizontalTexts) as part}
          {#if part.horizontal}<span class="horizontal-text">{part.text}</span
            >{:else}{part.text}{/if}
        {/each}
      </div>{/if}
    <div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
      <svg role="img" aria-label={label}>
        <PlotGrid
          {left}
          {right}
          top={chartLayout.plotTopPadding}
          {bottom}
          {showXAxis}
          {showYAxis}
          x={showXGrid ? xTicks.map((tick) => xScale(tick)) : []}
          y={showYGrid ? yTicks.map((tick) => yScale(tick)) : []}
        />
        {#each xTicks as tick}
          {#if showXAxis}<text
              visibility={hovered &&
              Math.abs(xScale(tick) - xScale(hovered.x)) <
                (estimateLabelWidth(formatX(hovered.x)) +
                  estimateLabelWidth(formatTickX(tick))) /
                  2 +
                  layout.hoverLabelGap
                ? 'hidden'
                : undefined}
              class:dimmed={hoverFocusXAxis && !!hovered && tick !== focusedX}
              class:focused={hoverFocusXAxis && !!hovered && tick === focusedX}
              x={xScale(tick)}
              y={height - layout.tickBaselineInset}
              text-anchor="middle">{formatTickX(tick)}</text
            >{/if}
        {/each}
        {#each yTicks as tick}
          {#if showYAxis}<text
              visibility={hovered &&
              Math.abs(yScale(tick) - yScale(hovered.y)) <
                layout.hoverLabelHeight
                ? 'hidden'
                : undefined}
              class:dimmed={hoverFocusYAxis && !!hovered && tick !== focusedY}
              class:focused={hoverFocusYAxis && !!hovered && tick === focusedY}
              x={left - chartLayout.tickLabelGap}
              y={yScale(tick)}
              text-anchor="end"
              dominant-baseline="middle">{formatTickY(tick)}</text
            >{/if}
        {/each}
        {#if showTrendLine && trend}
          {#if showXAxis && yScale.domain()[0] < 0 && yScale.domain()[1] > 0}
            <line
              class="baseline"
              x1={left}
              x2={right}
              y1={yScale(0)}
              y2={yScale(0)}
            />
          {/if}
          {#if showYAxis && xScale.domain()[0] < 0 && xScale.domain()[1] > 0}
            <line
              class="baseline"
              x1={xScale(0)}
              x2={xScale(0)}
              y1={chartLayout.plotTopPadding}
              y2={bottom}
            />
          {/if}
          <defs
            ><clipPath id={clipId}
              ><rect
                x={left}
                y={chartLayout.plotTopPadding}
                width={Math.max(0, right - left)}
                height={Math.max(0, bottom - chartLayout.plotTopPadding)}
              /></clipPath
            ></defs
          >
          <g clip-path={`url(#${clipId})`}>
            <AnnotationLine
              trend
              x1={xScale(xScale.domain()[0])}
              y1={yScale(trend.slope * xScale.domain()[0] + trend.intercept)}
              x2={xScale(xScale.domain()[1])}
              y2={yScale(trend.slope * xScale.domain()[1] + trend.intercept)}
            />
          </g>
        {/if}
        {#if hovered}
          <path
            class="indicator"
            d={`M ${left} ${yScale(hovered.y)} H ${xScale(hovered.x)} V ${bottom}`}
          />
        {/if}
        {#each annotations as annotation}
          {#if annotation.value >= yScale.domain()[0] && annotation.value <= yScale.domain()[1]}
            <AnnotationLine
              trend
              label={annotation.label}
              x1={left}
              x2={right}
              y1={yScale(annotation.value)}
            />
          {/if}
        {/each}
        {#each points as point}
          <ChartPoint
            label={point.tooltip ??
              `${point.label ?? point.series} ${xLabel ?? 'X'} ${formatX(point.x)} ${yLabel ?? 'Y'} ${formatY(point.y)}`}
            x={xScale(point.x)}
            y={yScale(point.y)}
            radius={pointRadius}
            opacity={pointOpacity}
            color={color(point.series)}
            hovered={hovered === point}
            dimmed={active
              ? point.series !== active
              : !!hovered && hovered !== point}
            onhover={(position) => {
              hovered = position ? point : undefined
              tooltipPosition = position
            }}
          />
        {/each}
        {#if hovered}
          {#if showXAxis}
            <text
              class="hover-axis-value"
              x={xScale(hovered.x)}
              y={height - layout.tickBaselineInset}
              text-anchor="middle">{formatX(hovered.x)}</text
            >
          {/if}
          {#if showYAxis}
            <text
              class="hover-axis-value"
              x={left - chartLayout.tickLabelGap}
              y={yScale(hovered.y)}
              text-anchor="end"
              dominant-baseline="middle">{formatY(hovered.y)}</text
            >
          {/if}
        {/if}
      </svg>
    </div>
  </div>
  {#if showXAxis && xLabel}<div class="x-label">{xLabel}</div>{/if}
</div>
{#if showTooltip && hovered}<TooltipOverlay
    title={hovered.tooltip ? undefined : (hovered.label ?? hovered.series)}
    {...tooltipPosition}
    boundary={chart}
  >
    <TooltipRows
      entries={[
        {
          tooltip: hovered.tooltip,
          tooltipRows: hovered.tooltipRows,
          fallbackRows: [
            {
              label: tooltipXLabel ?? xLabel ?? 'X',
              value: formatX(hovered.x),
            },
            {
              label: tooltipYLabel ?? yLabel ?? hovered.series,
              value: formatY(hovered.y),
              color: tooltipSwatch ? color(hovered.series) : undefined,
            },
          ],
        },
      ]}
    />
  </TooltipOverlay>{/if}

<style>
  .chart {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    height: var(--scatter-chart-height, 100%);
    padding: 12px 8px 8px;
    gap: 7px;
    background: var(--neutral-gray-50);
    color: var(--text-color);
    font-size: var(--text-xs);
    box-sizing: border-box;
  }
  .plain {
    padding: 0;
    background: transparent;
  }
  .title {
    flex-shrink: 0;
    margin: 0;
    font-size: var(--text-m);
    font-weight: 700;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .chart-body {
    display: flex;
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
    gap: 4px;
    align-items: center;
  }
  .horizontal-text {
    transform: translateX(1px);
    display: inline-block;
    writing-mode: vertical-rl;
    text-orientation: sideways;
  }
  .y-label {
    display: flex;
    align-items: center;
    gap: 0.075em;
    writing-mode: vertical-rl;
    text-orientation: upright;
    white-space: nowrap;
    flex-shrink: 0;
    letter-spacing: 0.075em;
  }
  .x-label {
    text-align: center;
    letter-spacing: 0.025em;
  }
  .plot {
    position: relative;
    flex: 1 1 auto;
    min-width: 0;
    min-height: 0;
    align-self: stretch;
    aspect-ratio: var(--scatter-chart-aspect-ratio, 4 / 3);
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .baseline {
    stroke: var(--neutral-gray-500);
    pointer-events: none;
  }
  .indicator {
    stroke: var(--neutral-gray-500);
    stroke-dasharray: 2 2;
    fill: none;
    pointer-events: none;
  }
  text {
    fill: var(--neutral-gray-700);
    transition: opacity 150ms ease;
  }
  .focused {
    font-weight: 700;
    fill: var(--text-color);
  }
  .hover-axis-value {
    fill: var(--text-color);
    stroke: var(--neutral-gray-100);
    stroke-width: 4px;
    stroke-linejoin: round;
    paint-order: stroke fill;
    pointer-events: none;
  }
  .dimmed {
    opacity: 0.25;
  }
  @media (prefers-reduced-motion: reduce) {
    text {
      transition: none;
    }
  }
</style>
