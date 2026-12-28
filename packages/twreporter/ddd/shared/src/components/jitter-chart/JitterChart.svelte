<script lang="ts">
  import { jitterChartDefaults as defaults } from '../chart/defaults.ts'
  import { chartLayout } from '../../utils/graphic/chart-layout.ts'
  import { chartSeries, nearestTick } from '../../utils/graphic/scales.ts'
  import { formatNumber } from '../../utils/text/format.ts'
  import { JitterLayout } from './layout.svelte.ts'
  import type { JitterChartProps, JitterPoint } from './types.ts'
  import AxisTick from '../chart/AxisTick.svelte'
  import AxisTitle from '../chart/AxisTitle.svelte'
  import AnnotationLine from '../chart/AnnotationLine.svelte'
  import ChartPoint from '../chart/ChartPoint.svelte'
  import PlotGrid from '../chart/PlotGrid.svelte'
  import Legend from '../chart/Legend.svelte'
  import ScrollFade from '../controls/ScrollFade.svelte'
  import TooltipOverlay, {
    type TooltipPosition,
  } from '../tooltip/TooltipOverlay.svelte'
  import TooltipRows from '../chart/TooltipRows.svelte'

  const {
    label,
    colors = {},
    seriesStyles = [],
    showYAxis = defaults.showYAxis,
    showYGrid = defaults.showYGrid,
    showXGrid = defaults.showXGrid,
    hoverFocusXAxis = defaults.hoverFocusXAxis,
    hoverFocusYAxis = defaults.hoverFocusYAxis,
    showLegend = defaults.showLegend,
    showTooltip = defaults.showTooltip,
    chartBackdrop = defaults.chartBackdrop,
    pointOpacity = defaults.pointOpacity,
    yLabelHorizontalTexts,
    valueSuffix = '',
    ...options
  }: JitterChartProps = $props()

  const plot = new JitterLayout(() => options)
  let chart = $state<HTMLDivElement>()
  let active = $state<string>()
  let activeStyle = $state<string>()
  let hovered = $state.raw<JitterPoint>()
  let tooltipPosition = $state<TooltipPosition>()

  const seriesOf = (point: JitterPoint) => point.series ?? point.category
  const { items, color } = $derived(
    chartSeries({ names: options.data.map(seriesOf), colors }),
  )
  const styles = $derived(
    new Map(seriesStyles.map(({ series, type }) => [series, type])),
  )
  const styleOf = (name?: string) =>
    name ? (styles.get(name) ?? 'solid-circle') : undefined
  const styleItems = $derived.by(() => {
    const names = new Set(options.data.map((point) => point.styleSeries))
    return [...names]
      .filter((name) => name !== undefined)
      .map((label) => ({
        label,
        color: 'var(--neutral-gray-700)',
        symbol: styleOf(label),
      }))
  })

  const focusedTick = $derived(
    hovered && nearestTick(plot.tickPositions, plot.scale(hovered.value)),
  )
  const focusValueAxis = $derived(
    hovered && (plot.vertical ? hoverFocusXAxis : hoverFocusYAxis),
  )
  const focusCategoryAxis = $derived(
    hovered && (plot.vertical ? hoverFocusYAxis : hoverFocusXAxis),
  )

  function pointLabel(point: JitterPoint) {
    return [...new Set([point.category, point.series, point.styleSeries])]
      .filter(Boolean)
      .join('、')
  }
</script>

{#snippet valueLabels()}
  {#each plot.ticks as { position, label }}
    <AxisTick
      font-size={plot.valueFontSize}
      x={plot.vertical ? position : plot.tickWidth}
      y={plot.vertical ? plot.firstLabelY : position}
      text-anchor={plot.vertical ? 'middle' : 'end'}
      dominant-baseline={plot.vertical ? undefined : 'middle'}
      focused={focusValueAxis ? position === focusedTick : undefined}
      >{label}</AxisTick
    >
  {/each}
{/snippet}

{#snippet categoryLabels()}
  {#each plot.groups as { name, center }}
    <AxisTick
      emphasized
      vertical={plot.vertical}
      font-size={`calc(var(--text-s) * ${plot.categoryFontSize / chartLayout.baseFontSize})`}
      x={plot.vertical ? plot.groupGutter / 2 : center}
      y={plot.vertical ? center : plot.secondLabelY}
      text-anchor="middle">{name}</AxisTick
    >
  {/each}
  {#each plot.bands as { name, category, center }}
    <AxisTick
      vertical={plot.vertical}
      font-size={plot.categoryFontSize}
      text-anchor="middle"
      x={plot.vertical ? plot.groupGutter + plot.categoryGutter / 2 : center}
      y={plot.vertical ? center : plot.firstLabelY}
      focused={focusCategoryAxis
        ? hovered?.category === category && (hovered.group ?? '') === name
        : undefined}>{category}</AxisTick
    >
  {/each}
{/snippet}

<div
  class="chart"
  class:plain={!chartBackdrop}
  bind:this={chart}
  bind:clientWidth={plot.chartWidth}
>
  {#if showLegend && (items.length > 1 || styleItems.length)}
    <div class="legends">
      {#if items.length > 1}
        <Legend
          {items}
          active={active ?? (hovered && seriesOf(hovered))}
          onhover={(value) => (active = value)}
        />
      {/if}
      {#if styleItems.length}
        <Legend
          items={styleItems}
          active={activeStyle ?? hovered?.styleSeries}
          onhover={(value) => (activeStyle = value)}
        />
      {/if}
    </div>
  {/if}
  <div
    class="body"
    style:--rows-height={plot.rowsHeight}
    bind:clientHeight={plot.height}
  >
    {#if showYAxis}
      {#if !plot.vertical && options.yLabel}
        <AxisTitle
          text={options.yLabel}
          vertical
          horizontalTexts={yLabelHorizontalTexts}
        />
      {/if}
      <svg
        class="axis"
        width={plot.axisWidth}
        height={plot.height}
        aria-hidden="true"
      >
        {#if plot.vertical}
          {@render categoryLabels()}
        {:else}
          {@render valueLabels()}
        {/if}
      </svg>
    {/if}
    <div class="viewport">
      <ScrollFade {label}>
        <svg
          class="plot"
          role="img"
          aria-label={label}
          height={plot.height}
          style:min-width={plot.minWidth}
          bind:clientWidth={plot.width}
        >
          <PlotGrid
            left={plot.inset || 0.5}
            right={plot.width - plot.inset}
            top={plot.top}
            bottom={plot.bottom}
            showXAxis={plot.showXAxis}
            {showYAxis}
            x={showXGrid ? plot.xGrid : []}
            y={showYGrid ? plot.yGrid : []}
          />
          {#if plot.showXAxis}
            {#if plot.vertical}
              {@render valueLabels()}
            {:else}
              {@render categoryLabels()}
            {/if}
          {/if}
          {#each plot.bands as { points }}
            {#each points as { point, x, y }}
              <ChartPoint
                label={point.tooltip ||
                  [
                    point.label,
                    point.group,
                    pointLabel(point),
                    formatNumber(point.value) + valueSuffix,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                {x}
                {y}
                radius={plot.radius}
                opacity={pointOpacity}
                color={color(seriesOf(point))}
                symbol={styleOf(point.styleSeries)}
                hovered={hovered === point}
                dimmed={(!!active && active !== seriesOf(point)) ||
                  (!!activeStyle && activeStyle !== point.styleSeries) ||
                  (!!hovered && hovered !== point)}
                onhover={(pos) => {
                  hovered = pos ? point : undefined
                  tooltipPosition = pos
                }}
              />
            {/each}
          {/each}
          {#each plot.lines as line}
            <AnnotationLine trend {...line} />
          {/each}
        </svg>
      </ScrollFade>
    </div>
  </div>
  {#if plot.vertical && plot.showXAxis && options.yLabel}
    <AxisTitle text={options.yLabel} />
  {/if}
</div>
{#if showTooltip && hovered}
  <TooltipOverlay
    title={hovered.tooltip ? undefined : (hovered.label ?? hovered.group)}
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
              label: pointLabel(hovered),
              color: color(seriesOf(hovered)),
              symbol: styleOf(hovered.styleSeries),
              value: formatNumber(hovered.value) + valueSuffix,
            },
          ],
        },
      ]}
    />
  </TooltipOverlay>
{/if}

<style>
  .chart {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    padding: 12px 8px 8px;
    gap: 7px;
    background: var(--neutral-gray-50);
    color: var(--text-color);
    font-size: var(--text-xs);
  }
  .plain {
    padding: 0;
    background: transparent;
  }
  .legends {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 6px 28px;
  }
  .body {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    min-height: 0;
    height: var(
      --jitter-chart-height,
      var(--rows-height, clamp(375px, 52cqi, 510px))
    );
  }
  .viewport {
    flex: 1;
    min-width: 0;
  }
  svg {
    display: block;
  }
  .axis {
    flex-shrink: 0;
  }
  .plot {
    width: 100%;
  }
</style>
