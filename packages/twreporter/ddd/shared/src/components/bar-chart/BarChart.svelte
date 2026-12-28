<script lang="ts">
  import { barChartDefaults as defaults } from '../chart/defaults.ts'
  import { chartLayout } from '../../utils/graphic/chart-layout.ts'
  import { scaleBand, scaleLinear } from 'd3-scale'
  import { lab } from 'd3-color'
  import { onMount } from 'svelte'
  import {
    chartSeries,
    linearDomain,
    nearestTick,
    useMobileTicks,
  } from '../../utils/graphic/scales.ts'
  import { formatNumber } from '../../utils/text/format.ts'
  import TooltipOverlay from '../tooltip/TooltipOverlay.svelte'
  import TooltipRows from '../chart/TooltipRows.svelte'
  import AnnotationLine from '../chart/AnnotationLine.svelte'
  import { axisFormat } from '../chart/axis-format.ts'
  import Legend from '../chart/Legend.svelte'
  import type { BarChartBar, BarChartProps } from './types.ts'

  const descriptionId = $props.id()
  const { tickLabelGap, baseFontSize } = chartLayout
  const layout = {
    annotationStep: 32,
    categoryBaselineEm: 0.32,
    categoryPadding: 4,
    groupLabelGap: 6,
    negativeLabelMinOffset: 38,
    topPadding: 24,
    estimatedCharWidth: 8.5,
    glyphPadding: 4,
    horizontalLabelInset: 8,
    verticalLabelInset: 4,
    minValueHeight: 16,
    outsideValueGap: 6,
    negativeValueOffset: 16,
    cornerRadius: 2,
    stackGap: 1,
    tickCount: 6,
    compactTickCount: 3,
    compactMaxWidth: 260,
  } as const
  const darkLabThreshold = 55

  function contrastText(node: SVGTextElement, color: string | undefined) {
    let frame = 0
    function update(color: string | undefined) {
      cancelAnimationFrame(frame)
      node.style.removeProperty('fill')
      if (color === undefined) return
      frame = requestAnimationFrame(() => {
        node.style.fill =
          lab(getComputedStyle(node).stroke).l < darkLabThreshold
            ? 'var(--neutral-white, #fff)'
            : 'var(--text-color, #333)'
      })
    }
    update(color)
    return { update, destroy: () => cancelAnimationFrame(frame) }
  }
  const {
    label,
    groups: rawGroups,
    hiddenValueLabels,
    sortOrder = 'original',
    sortBy,
    orientation = defaults.orientation,
    mobileOrientation = 'default',
    mode = defaults.mode,
    chartBackdrop = defaults.chartBackdrop,
    barGap = defaults.barGap,
    groupGap = defaults.groupGap,
    showXAxis = defaults.showXAxis,
    hoverFocusXAxis = defaults.hoverFocusXAxis,
    hoverFocusYAxis = defaults.hoverFocusYAxis,
    showXGrid = true,
    xAxisPosition = 'bottom',
    valueTicks,
    showValues = defaults.showValues,
    valueSeries = [],
    valueTopN,
    showTooltip = defaults.showTooltip,
    showTotals = defaults.showTotals,
    valuePosition,
    xAxisFontSize,
    yAxisFontSize,
    mobileXTickCount,
    mobileYTickCount,
    colors = {},
    showLegend = defaults.showLegend,
    annotations = [],
    axisLabel,
    valueSuffix = '',
    useChineseNumber = defaults.useChineseNumber,
    formatValue = (value) =>
      mode === 'stacked-percent'
        ? `${Number(value.toFixed(1))}%`
        : formatNumber(value) + valueSuffix,
  }: BarChartProps = $props()

  let width = $state(0)
  let chartWidth = $state(0)
  let height = $state(0)
  let chartElement = $state<HTMLDivElement>()
  let measureContext = $state.raw<CanvasRenderingContext2D | null>(null)
  let fontFamily = $state('sans-serif')
  let themeFontSize = $state<number>(baseFontSize)
  onMount(() => {
    const context = document.createElement('canvas').getContext('2d')
    const updateFont = () => {
      if (!chartElement) return
      const style = getComputedStyle(chartElement)
      fontFamily = style.fontFamily
      themeFontSize = parseFloat(style.fontSize)
      measureContext = context
    }
    updateFont()
    void document.fonts.ready.then(() => {
      updateFont()
      measureContext = document.createElement('canvas').getContext('2d')
    })
    const observer = new ResizeObserver(updateFont)
    if (chartElement) observer.observe(chartElement)
    return () => observer.disconnect()
  })
  const formatTick = $derived(
    axisFormat(formatValue, {
      useChineseNumber,
      width: chartWidth,
      suffix: valueSuffix,
    }),
  )
  let hoveredSeries = $state<string>()
  const inputGroups = $derived.by(() => {
    if (!hiddenValueLabels?.length) return rawGroups
    return rawGroups.map((group) => ({
      ...group,
      bars: group.bars.map((bar) =>
        hiddenValueLabels.some(
          (rule) =>
            rule.series === bar.series &&
            (!rule.group || rule.group === group.label) &&
            (!rule.label || rule.label === bar.label),
        )
          ? { ...bar, valueLabels: [] }
          : bar,
      ),
    }))
  })
  const sourceGroups = $derived.by(() => {
    if (sortOrder === 'original') return inputGroups
    const total = (group: (typeof inputGroups)[number]) => {
      const value = group.bars.reduce(
        (sum, bar) => sum + (!sortBy || bar.series === sortBy ? bar.value : 0),
        0,
      )
      if (mode !== 'stacked-percent') return value
      const sum = group.bars.reduce((sum, bar) => sum + Math.abs(bar.value), 0)
      return sum ? value / sum : 0
    }
    return [...inputGroups].sort(
      (a, b) => (total(a) - total(b)) * (sortOrder === 'ascending' ? 1 : -1),
    )
  })
  const stacked = $derived(mode !== 'grouped')
  const groupedStacks = $derived(
    stacked &&
      sourceGroups.some((group) => group.bars.some((bar) => bar.label)),
  )
  const stackGroups = $derived.by(() => {
    if (!groupedStacks)
      return sourceGroups.map((group, outerIndex) => ({
        ...group,
        outerIndex,
        stackLabel: undefined as string | undefined,
      }))
    return sourceGroups.flatMap((group, outerIndex) => {
      const stacks = new Map<string, BarChartBar[]>()
      for (const bar of group.bars) {
        const key = bar.label ?? ''
        const existing = stacks.get(key)
        if (existing) existing.push(bar)
        else stacks.set(key, [bar])
      }
      return [...stacks].map(([stackLabel, bars], index) => ({
        ...group,
        bars,
        outerIndex,
        stackLabel: stackLabel || undefined,
        gapAfter: index === stacks.size - 1 ? group.gapAfter : undefined,
        separatorAfter: index === stacks.size - 1 && group.separatorAfter,
      }))
    })
  })
  const groups = $derived(
    stackGroups.map((group) => {
      const rawTotal = group.bars.reduce((sum, bar) => sum + bar.value, 0)
      if (mode !== 'stacked-percent') return { ...group, rawTotal }
      const total = group.bars.reduce(
        (sum, bar) => sum + Math.abs(bar.value),
        0,
      )
      return {
        ...group,
        rawTotal,
        bars: group.bars.map((bar) => ({
          ...bar,
          value: total ? (bar.value / total) * 100 : 0,
        })),
      }
    }),
  )
  const labelPosition = $derived(
    !valuePosition || valuePosition === 'auto'
      ? stacked
        ? 'center'
        : 'outside'
      : valuePosition,
  )
  function labelsFor(bar: BarChartBar) {
    return (
      bar.valueLabels ?? [
        {
          text: bar.valueLabel ?? formatValue(bar.value),
          position: bar.valuePosition ?? labelPosition,
        },
        ...(bar.outsideValueLabel && labelPosition !== 'outside'
          ? [{ text: bar.outsideValueLabel, position: 'outside' as const }]
          : []),
      ]
    )
  }
  let hovered = $state.raw<{
    x: number
    y: number
    labels: string
    bar: BarChartBar
    rows: readonly BarChartBar[]
  }>()
  const horizontal = $derived(
    (useMobileTicks(chartWidth) && mobileOrientation !== 'default'
      ? mobileOrientation
      : orientation) === 'horizontal',
  )
  const nonemptyGroups = $derived(groups.filter((group) => group.bars.length))
  const bars = $derived(nonemptyGroups.flatMap((group) => group.bars))
  const { items, color: seriesColor } = $derived(
    chartSeries({
      names: bars.map((bar) => bar.series),
      colors,
      palette: ['var(--bar-chart-color, currentColor)'],
    }),
  )
  const hasGroupLabels = $derived(nonemptyGroups.some((group) => group.label))
  const barLabels = $derived(bars.map((bar) => bar.label ?? ''))
  const hasBarLabels = $derived(
    (!stacked || groupedStacks) && barLabels.some(Boolean),
  )
  const gapWidth = $derived(
    (stacked
      ? groupedStacks
        ? groupGap *
          Math.max(
            0,
            new Set(nonemptyGroups.map((group) => group.outerIndex)).size - 1,
          )
        : 0
      : groupGap * Math.max(0, nonemptyGroups.length - 1)) +
      nonemptyGroups
        .slice(0, -1)
        .reduce((sum, group) => sum + (group.gapAfter ?? 0), 0),
  )
  const values = $derived([
    ...(stacked
      ? nonemptyGroups.flatMap((group) => [
          group.bars.reduce((sum, bar) => sum + Math.min(0, bar.value), 0),
          group.bars.reduce((sum, bar) => sum + Math.max(0, bar.value), 0),
        ])
      : bars.map((bar) => bar.value)),
    ...annotations.map((annotation) => annotation.value),
  ])
  const [minValue, maxValue] = $derived(linearDomain(values))
  const valueDomainScale = $derived(
    scaleLinear(
      mode === 'stacked-percent'
        ? [minValue < 0 ? -100 : 0, maxValue > 0 ? 100 : 0]
        : [minValue, maxValue],
      [0, 1],
    ).nice(layout.tickCount),
  )
  const negativeValueGutter = $derived(
    horizontal &&
      minValue < 0 &&
      bars.some((bar) =>
        labelsFor(bar).some((label) => label.position === 'outside'),
      ) &&
      showValues
      ? estimatedLabelWidth(
          values
            .filter((value) => value < 0)
            .map((value) => formatValue(value)),
        ) + tickLabelGap
      : 0,
  )
  const barLabelGutter = $derived(
    horizontal && hasBarLabels
      ? estimatedLabelWidth(
          barLabels.flatMap((label) => label.split(/\r\n|\r|\n/)),
          yAxisFontSize,
        ) + tickLabelGap
      : 0,
  )
  const groupLabelGutter = $derived(
    horizontal && hasGroupLabels
      ? estimatedLabelWidth(
          nonemptyGroups.flatMap((group) =>
            (group.label ?? '').split(/\r\n|\r|\n/),
          ),
          yAxisFontSize,
        ) + tickLabelGap
      : 0,
  )
  const valueTickEdgeGutter = $derived(
    horizontal && showXAxis
      ? Math.ceil(
          estimatedLabelWidth(
            valueTicks?.map((tick) => tick.label) ??
              valueDomainScale
                .ticks(layout.tickCount)
                .map((tick) => formatTick(tick)),
            xAxisFontSize,
          ) / 2,
        )
      : 0,
  )
  const leftGutter = $derived(
    horizontal
      ? Math.max(
          groupLabelGutter + barLabelGutter + negativeValueGutter,
          valueTickEdgeGutter,
        )
      : estimatedLabelWidth(
          valueTicks?.map((tick) => tick.label) ??
            valueDomainScale
              .ticks(layout.tickCount)
              .map((tick) => formatTick(tick)),
          yAxisFontSize,
        ) + tickLabelGap,
  )
  const rightGutter = $derived(
    Math.max(
      valueTickEdgeGutter,
      horizontal &&
        ((stacked && showTotals) ||
          (showValues &&
            bars.some((bar) =>
              labelsFor(bar).some((label) => label.position === 'outside'),
            )))
        ? estimatedLabelWidth([
            ...values
              .filter((value) => value >= 0)
              .map((value) => formatValue(value)),
            ...(stacked && showTotals
              ? [
                  ...bars.flatMap((bar) =>
                    bar.totalLabel ? [bar.totalLabel] : [],
                  ),
                  ...(mode === 'stacked-percent'
                    ? nonemptyGroups.map((group) =>
                        formatNumber(group.rawTotal),
                      )
                    : []),
                ]
              : []),
            ...bars.flatMap((bar) =>
              labelsFor(bar)
                .filter((label) => label.position === 'outside')
                .map((label) => label.text),
            ),
          ]) + tickLabelGap
        : 0,
    ),
  )
  const categoryEdgeGutter = $derived(
    horizontal && (hasGroupLabels || hasBarLabels || showValues)
      ? Math.ceil(Math.max(yAxisFontSize ?? themeFontSize, themeFontSize) / 2)
      : 0,
  )
  const categoryFontSize = $derived(
    Math.max(baseFontSize, xAxisFontSize ?? baseFontSize),
  )
  const valueAxisHeight = $derived(
    Math.max(baseFontSize, xAxisFontSize ?? themeFontSize) + tickLabelGap,
  )
  const topGutter = $derived(
    horizontal
      ? categoryEdgeGutter +
          annotations.filter((annotation) => annotation.label).length *
            layout.annotationStep +
          (showXAxis && xAxisPosition === 'top' ? valueAxisHeight : 0)
      : layout.topPadding,
  )
  const bottomGutter = $derived.by(() => {
    if (!showXAxis) return 0
    if (!horizontal) {
      const labelBaseline = Math.max(
        minValue < 0 ? layout.negativeLabelMinOffset : 0,
        categoryFontSize + layout.categoryPadding,
      )
      const secondRow =
        hasBarLabels && hasGroupLabels
          ? categoryFontSize + layout.groupLabelGap
          : 0
      return (
        labelBaseline +
        secondRow +
        Math.ceil(categoryFontSize * 0.35) +
        layout.categoryPadding
      )
    }
    return xAxisPosition === 'top' ? 0 : valueAxisHeight
  })
  const plotWidth = $derived(Math.max(0, width - leftGutter - rightGutter))
  const plotHeight = $derived(
    Math.max(0, height - topGutter - categoryEdgeGutter - bottomGutter),
  )
  const categoryLabelY = $derived(
    plotHeight +
      Math.max(
        minValue < 0 ? layout.negativeLabelMinOffset : 0,
        categoryFontSize + layout.categoryPadding,
      ),
  )
  const mobile = $derived(useMobileTicks(width))
  const tickCount = $derived(
    (mobile ? (horizontal ? mobileXTickCount : mobileYTickCount) : undefined) ??
      (horizontal && plotWidth < layout.compactMaxWidth
        ? layout.compactTickCount
        : layout.tickCount),
  )
  function categoryTickVisible(index: number, total: number) {
    const count = mobile
      ? horizontal
        ? mobileYTickCount
        : mobileXTickCount
      : undefined
    return (
      count === undefined ||
      index % Math.max(1, Math.ceil((total - 1) / Math.max(1, count - 1))) ===
        0 ||
      index === total - 1
    )
  }
  const valueScale = $derived(
    valueDomainScale
      .copy()
      .range(horizontal ? [0, plotWidth] : [plotHeight, 0]),
  )
  const ticks = $derived(
    valueTicks?.map((tick) => tick.value) ?? valueScale.ticks(tickCount),
  )
  const baseline = $derived(valueScale(0))
  const categoryCount = $derived(stacked ? nonemptyGroups.length : bars.length)
  const categoryLength = $derived(
    Math.max(0, (horizontal ? plotHeight : plotWidth) - gapWidth),
  )
  // Reserve group gaps before placing the equal-width bands.
  const categoryScale = $derived(
    scaleBand(
      (stacked ? nonemptyGroups : bars).map((_, index) => index),
      [0, categoryLength],
    )
      .paddingInner(
        categoryCount > 1
          ? Math.min(
              1,
              (barGap * categoryCount) / (categoryLength + barGap || 1),
            )
          : 0,
      )
      .paddingOuter(0),
  )
  const band = $derived(categoryScale.bandwidth())
  const plottedGroups = $derived.by(() => {
    let index = 0
    let extraGap = 0
    return nonemptyGroups.map((group, groupIndex) => {
      let positive = 0
      let negative = 0
      let lastPositive = -1
      let lastNegative = -1
      if (stacked) {
        group.bars.forEach(({ value }, i) => {
          if (value > 0) lastPositive = i
          if (value < 0) lastNegative = i
        })
      }
      const plottedBars = group.bars.map((bar, barIndex) => {
        const offset = stacked
          ? (categoryScale(groupIndex) ?? 0) + extraGap
          : (categoryScale(index++) ?? 0) + groupIndex * groupGap + extraGap
        const base = stacked ? (bar.value < 0 ? negative : positive) : 0
        if (bar.value < 0) negative += bar.value
        else positive += bar.value

        const start = valueScale(base)
        const end = valueScale(base + bar.value)
        // Neighboring segments of the same sign each give up half the gap.
        const before = base !== 0 && bar.value !== 0 ? layout.stackGap / 2 : 0
        const last = bar.value < 0 ? lastNegative : lastPositive
        const after =
          barIndex < last && bar.value !== 0 ? layout.stackGap / 2 : 0
        const inset = start < end ? before : after
        return {
          ...bar,
          offset,
          center: offset + band / 2,
          start,
          end,
          visibleStart: Math.min(start, end) + inset,
          visibleLength: Math.max(0, Math.abs(end - start) - before - after),
        }
      })
      const center =
        (plottedBars[0]?.offset ?? 0) +
        (stacked ? 0 : ((plottedBars.length - 1) * categoryScale.step()) / 2) +
        band / 2
      extraGap += group.gapAfter ?? 0
      if (
        groupedStacks &&
        nonemptyGroups[groupIndex + 1]?.outerIndex !== undefined &&
        nonemptyGroups[groupIndex + 1].outerIndex !== group.outerIndex
      )
        extraGap += groupGap
      return {
        label: group.label,
        stackLabel: group.stackLabel,
        outerIndex: group.outerIndex,
        emphasized: group.emphasized,
        separatorAfter: group.separatorAfter,
        center,
        bars: plottedBars,
        positive,
        negative,
        totalLabel: group.bars.find((bar) => bar.totalLabel)?.totalLabel,
        rawTotal: group.rawTotal,
      }
    })
  })
  const description = $derived(
    [
      ...nonemptyGroups.map((group) =>
        [
          group.label,
          ...group.bars.map((bar) =>
            [bar.label, bar.series, formatValue(bar.value)]
              .filter(Boolean)
              .join(' '),
          ),
        ]
          .filter(Boolean)
          .join('，'),
      ),
      ...annotations.map(
        (annotation) => `${annotation.label} ${formatValue(annotation.value)}`,
      ),
    ].join('。'),
  )

  function estimatedLabelWidth(
    labels: readonly string[],
    fontSize = themeFontSize,
  ) {
    return Math.max(
      0,
      ...labels.map((label) => {
        if (measureContext) {
          measureContext.font = `700 ${fontSize}px ${fontFamily}`
          // Leave room for glyph edges beyond the measured advance width.
          return (
            Math.ceil(measureContext.measureText(label).width) +
            layout.glyphPadding
          )
        }
        const wideCharacters = label.match(/[^\x00-\x7f]/g)?.length ?? 0
        const narrowCharacters = label.length - wideCharacters
        return Math.ceil(
          ((narrowCharacters * layout.estimatedCharWidth +
            wideCharacters * baseFontSize) *
            fontSize) /
            baseFontSize,
        )
      }),
    )
  }

  function axisLine(position: number) {
    return horizontal
      ? { x1: position, x2: position, y2: plotHeight }
      : { y1: position, y2: position, x2: plotWidth }
  }

  function hoverBar(
    event: { clientX: number; clientY: number; pointerType?: string },
    bar: BarChartBar,
    group: { label?: string; bars: readonly BarChartBar[] },
  ) {
    if (event.pointerType === 'touch') return
    const labels = group.label || bar.label || bar.series
    const rows = group.label
      ? group.bars.filter((item) => item.value !== 0)
      : [bar]
    hovered = { x: event.clientX, y: event.clientY, labels, bar, rows }
  }

  function hideTooltip() {
    hovered = undefined
  }
  const focusedTick = $derived(
    hovered &&
      (valueTicks
        ? hovered.bar.axisValue
        : nearestTick(ticks, hovered.bar.value)),
  )

  function isDimmed(bar: BarChartBar) {
    return hoveredSeries !== undefined
      ? bar.series !== hoveredSeries
      : hovered !== undefined && hovered.bar !== bar
  }
</script>

<svelte:window
  onscrollcapture={hideTooltip}
  onresize={hideTooltip}
  onpointerdown={hideTooltip}
/>

{#if bars.length}
  <div
    class="chart"
    class:plain={!chartBackdrop}
    class:axis-hovered={hovered !== undefined}
    bind:this={chartElement}
    bind:clientWidth={chartWidth}
  >
    {#if showLegend}
      <Legend
        {items}
        active={hoveredSeries ?? hovered?.bar.series}
        onhover={(name) => {
          hoveredSeries = name
        }}
      />
    {/if}
    <div class="plot-body">
      {#if axisLabel && !horizontal}
        <p class="axis-label y-label">{axisLabel}</p>
      {/if}
      <div class="plot" bind:clientWidth={width} bind:clientHeight={height}>
        {#if width}
          <svg
            viewBox="0 0 {width} {height}"
            role="img"
            aria-label={label}
            aria-describedby={descriptionId}
          >
            <desc id={descriptionId}>{description}</desc>
            <g transform="translate({leftGutter}, {topGutter})">
              {#each horizontal && !showXAxis ? [] : ticks as tick (tick)}
                {@const position = valueScale(tick)}
                {#if !horizontal || showXGrid}<line
                    class="grid"
                    {...axisLine(position)}
                  />{/if}
                <text
                  class="tick"
                  class:axis-focus-disabled={!(horizontal
                    ? hoverFocusXAxis
                    : hoverFocusYAxis)}
                  class:axis-focused={tick === focusedTick}
                  style:font-size={horizontal
                    ? xAxisFontSize
                      ? `${xAxisFontSize}px`
                      : undefined
                    : yAxisFontSize
                      ? `${yAxisFontSize}px`
                      : undefined}
                  x={horizontal ? position : -tickLabelGap}
                  y={horizontal
                    ? xAxisPosition === 'top'
                      ? -tickLabelGap
                      : plotHeight +
                        Math.max(
                          baseFontSize + layout.categoryPadding,
                          xAxisFontSize ?? baseFontSize,
                        )
                    : position}
                  text-anchor={horizontal ? 'middle' : 'end'}
                  dominant-baseline={horizontal ? undefined : 'middle'}
                  >{valueTicks?.find((item) => item.value === tick)?.label ??
                    formatTick(tick)}</text
                >
              {/each}
              {#each plottedGroups as group, groupIndex}
                {#if group.separatorAfter && plottedGroups[groupIndex + 1]}
                  {@const separator =
                    ((group.bars.at(-1)?.offset ?? 0) +
                      band +
                      (plottedGroups[groupIndex + 1].bars[0]?.offset ?? 0)) /
                    2}
                  <line
                    class="group-separator"
                    x1={horizontal ? -leftGutter : separator}
                    x2={horizontal ? plotWidth : separator}
                    y1={horizontal ? separator : 0}
                    y2={horizontal ? separator : plotHeight}
                  />
                {/if}
                {#if stacked}
                  <defs>
                    <clipPath id="{descriptionId}-stack-{groupIndex}">
                      <rect
                        x={horizontal
                          ? valueScale(group.negative)
                          : group.center - band / 2}
                        y={horizontal
                          ? group.center - band / 2
                          : valueScale(group.positive)}
                        width={horizontal
                          ? valueScale(group.positive) -
                            valueScale(group.negative)
                          : band}
                        height={horizontal
                          ? band
                          : valueScale(group.negative) -
                            valueScale(group.positive)}
                        rx={layout.cornerRadius}
                      />
                    </clipPath>
                  </defs>
                {/if}
                {#each group.bars as bar, barIndex}
                  {@const { center, visibleStart, visibleLength } = bar}
                  <g
                    role="button"
                    tabindex="0"
                    aria-label={bar.tooltip ??
                      `${group.label ?? bar.label ?? ''} ${bar.series} ${formatValue(bar.value)}`}
                    onclick={(event) =>
                      hoverBar(
                        { clientX: event.clientX, clientY: event.clientY },
                        bar,
                        group,
                      )}
                    onkeydown={(event) => {
                      if (event.key === 'Escape') hideTooltip()
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        const bounds =
                          event.currentTarget.getBoundingClientRect()
                        hoverBar(
                          {
                            clientX: bounds.x + bounds.width / 2,
                            clientY: bounds.y + bounds.height / 2,
                          },
                          bar,
                          group,
                        )
                      }
                    }}
                    onpointerenter={(event) => hoverBar(event, bar, group)}
                    onpointermove={(event) => hoverBar(event, bar, group)}
                    onpointerleave={(event) => {
                      if (event.pointerType !== 'touch') hideTooltip()
                    }}
                    onpointercancel={hideTooltip}
                  >
                    <rect
                      x={horizontal ? visibleStart : bar.offset}
                      y={horizontal ? bar.offset : visibleStart}
                      width={horizontal ? visibleLength : band}
                      height={horizontal ? band : visibleLength}
                      fill={seriesColor(bar.series)}
                      opacity={isDimmed(bar) ? 0.5 : 1}
                      clip-path={stacked
                        ? `url(#${descriptionId}-stack-${groupIndex})`
                        : undefined}
                      rx={stacked ? undefined : layout.cornerRadius}
                    />
                    {#if !stacked && horizontal}
                      {#if bar.label && categoryTickVisible(groupIndex, plottedGroups.length) && categoryTickVisible(barIndex, group.bars.length)}
                        {@const lines = bar.label.split(/\r\n|\r|\n/)}
                        <text
                          class="category"
                          class:axis-focus-disabled={!(horizontal
                            ? hoverFocusYAxis
                            : hoverFocusXAxis)}
                          class:axis-focused={hovered?.bar === bar}
                          style:font-size={yAxisFontSize
                            ? `${yAxisFontSize}px`
                            : undefined}
                          x={-tickLabelGap - negativeValueGutter}
                          y={center}
                          text-anchor="end"
                        >
                          {#each lines as line, index}
                            <tspan
                              x={-tickLabelGap - negativeValueGutter}
                              dy={`${index === 0 ? layout.categoryBaselineEm - ((lines.length - 1) * chartLayout.labelLineHeightEm) / 2 : chartLayout.labelLineHeightEm}em`}
                              >{line}</tspan
                            >
                          {/each}
                        </text>
                      {/if}
                    {:else if !stacked}
                      {#if bar.label && showXAxis && categoryTickVisible(groupIndex, plottedGroups.length) && categoryTickVisible(barIndex, group.bars.length)}
                        <text
                          class="category bar-label"
                          class:axis-focus-disabled={!hoverFocusXAxis}
                          class:axis-focused={hovered?.bar === bar}
                          style:font-size={xAxisFontSize
                            ? `${xAxisFontSize}px`
                            : undefined}
                          x={center}
                          y={categoryLabelY}
                          text-anchor="middle"
                          >{bar.label.replace(/\r\n|\r|\n/g, '')}</text
                        >
                      {/if}
                    {/if}
                  </g>
                {/each}
                {#if stacked && showTotals && group.negative === 0}
                  <text
                    class="value"
                    x={horizontal
                      ? valueScale(group.positive) + layout.outsideValueGap
                      : group.center}
                    y={horizontal
                      ? group.center
                      : valueScale(group.positive) - layout.outsideValueGap}
                    text-anchor={horizontal ? 'start' : 'middle'}
                    dominant-baseline={horizontal ? 'middle' : undefined}
                    >{group.totalLabel ??
                      (mode === 'stacked-percent'
                        ? formatNumber(group.rawTotal)
                        : formatValue(group.positive))}</text
                  >
                {/if}
                {#if groupedStacks && group.stackLabel && (horizontal || showXAxis) && categoryTickVisible(groupIndex, plottedGroups.length)}
                  {@const lines = horizontal
                    ? group.stackLabel.split(/\r\n|\r|\n/)
                    : [group.stackLabel.replace(/\r\n|\r|\n/g, '')]}
                  <text
                    class="category"
                    style:font-size={(
                      horizontal ? yAxisFontSize : xAxisFontSize
                    )
                      ? `${horizontal ? yAxisFontSize : xAxisFontSize}px`
                      : undefined}
                    x={horizontal
                      ? -tickLabelGap - negativeValueGutter
                      : group.center}
                    y={horizontal ? group.center : categoryLabelY}
                    text-anchor={horizontal ? 'end' : 'middle'}
                  >
                    {#each lines as line, index}
                      <tspan
                        x={horizontal
                          ? -tickLabelGap - negativeValueGutter
                          : group.center}
                        dy={horizontal
                          ? `${index === 0 ? layout.categoryBaselineEm - ((lines.length - 1) * chartLayout.labelLineHeightEm) / 2 : chartLayout.labelLineHeightEm}em`
                          : undefined}>{line}</tspan
                      >
                    {/each}
                  </text>
                {/if}
                {#if group.label && (horizontal || showXAxis) && (!groupedStacks || groupIndex === 0 || plottedGroups[groupIndex - 1].outerIndex !== group.outerIndex) && categoryTickVisible(groupIndex, plottedGroups.length)}
                  {@const groupCenter = groupedStacks
                    ? (group.center +
                        ([...plottedGroups]
                          .reverse()
                          .find((item) => item.outerIndex === group.outerIndex)
                          ?.center ?? group.center)) /
                      2
                    : group.center}
                  {#if horizontal}
                    {@const lines = group.label.split(/\r\n|\r|\n/)}
                    {@const firstBaseline =
                      layout.categoryBaselineEm -
                      ((lines.length - 1) * chartLayout.labelLineHeightEm) / 2}
                    <text
                      class="category"
                      class:emphasized={group.emphasized}
                      class:axis-focus-disabled={!(horizontal
                        ? hoverFocusYAxis
                        : hoverFocusXAxis)}
                      class:axis-focused={hovered?.labels === group.label}
                      style:font-size={yAxisFontSize
                        ? `${yAxisFontSize}px`
                        : undefined}
                      x={-tickLabelGap - barLabelGutter - negativeValueGutter}
                      y={groupCenter}
                      text-anchor="end"
                    >
                      {#each lines as line, index}
                        <tspan
                          x={-tickLabelGap -
                            barLabelGutter -
                            negativeValueGutter}
                          dy={`${index === 0 ? firstBaseline : chartLayout.labelLineHeightEm}em`}
                          >{line}</tspan
                        >
                      {/each}
                    </text>
                  {:else}
                    <text
                      class="category"
                      class:axis-focus-disabled={!(horizontal
                        ? hoverFocusYAxis
                        : hoverFocusXAxis)}
                      class:axis-focused={hovered?.labels === group.label}
                      style:font-size={xAxisFontSize
                        ? `${xAxisFontSize}px`
                        : undefined}
                      x={groupCenter}
                      y={categoryLabelY +
                        (hasBarLabels
                          ? categoryFontSize + layout.groupLabelGap
                          : 0)}
                      text-anchor="middle"
                      >{group.label.replace(/\r\n|\r|\n/g, '')}</text
                    >
                  {/if}
                {/if}
              {/each}
              {#if !horizontal || showXAxis}<line
                  class="baseline"
                  {...axisLine(baseline)}
                />{/if}
              {#each annotations as annotation, index}
                {@const position = valueScale(annotation.value)}
                {#if horizontal}
                  {@const lane = annotation.label
                    ? annotations.slice(0, index).filter((item) => item.label)
                        .length *
                        layout.annotationStep +
                      themeFontSize -
                      topGutter
                    : 0}
                  <AnnotationLine
                    label={annotation.label}
                    x1={position}
                    x2={position}
                    y1={lane}
                    y2={plotHeight}
                    alignEnd={position > plotWidth / 2}
                  />
                {:else}
                  <AnnotationLine
                    label={annotation.label}
                    x1={0}
                    x2={plotWidth}
                    y1={position}
                  />
                {/if}
              {/each}
              <g class="value-layer" pointer-events="none">
                {#each plottedGroups as group}
                  {@const topBars =
                    valueTopN === undefined
                      ? undefined
                      : [...group.bars]
                          .sort((a, b) => b.value - a.value)
                          .slice(0, valueTopN)}
                  {#each group.bars as bar}
                    {@const showValue =
                      showValues &&
                      bar.value !== 0 &&
                      ((topBars === undefined && !valueSeries.length) ||
                        valueSeries.includes(bar.series) ||
                        topBars?.includes(bar) ||
                        hovered?.bar === bar ||
                        hoveredSeries === bar.series)}
                    {@const { center, visibleStart, visibleLength } = bar}
                    {#each labelsFor(bar) as valueLabel}
                      {@const position =
                        valueLabel.position === 'stretch'
                          ? !stacked
                            ? 'center'
                            : bar ===
                                group.bars.find((item) => item.value !== 0)
                              ? 'left'
                              : bar ===
                                  [...group.bars]
                                    .reverse()
                                    .find((item) => item.value !== 0)
                                ? 'right'
                                : 'center'
                          : valueLabel.position}
                      {@const fits =
                        position === 'outside' ||
                        ((horizontal ? visibleLength : band) >
                          estimatedLabelWidth([valueLabel.text]) +
                            layout.horizontalLabelInset &&
                          (horizontal ? band : visibleLength) >
                            (!horizontal &&
                            (position === 'left' || position === 'right')
                              ? Math.max(
                                  layout.minValueHeight,
                                  themeFontSize + 2 * layout.verticalLabelInset,
                                )
                              : layout.minValueHeight))}
                      {#if showValue && valueLabel.text && fits}
                        <text
                          class="value"
                          style:stroke-opacity={isDimmed(bar) ? 0 : 0.8}
                          style:stroke={position === 'outside'
                            ? undefined
                            : seriesColor(bar.series)}
                          use:contrastText={position === 'outside'
                            ? undefined
                            : seriesColor(bar.series)}
                          opacity={isDimmed(bar) ? 0.15 : 1}
                          x={horizontal
                            ? position === 'outside'
                              ? bar.end +
                                Math.sign(bar.value) * layout.outsideValueGap
                              : position === 'left'
                                ? visibleStart + layout.horizontalLabelInset
                                : position === 'right'
                                  ? visibleStart +
                                    visibleLength -
                                    layout.horizontalLabelInset
                                  : (bar.start + bar.end) / 2
                            : center}
                          y={horizontal
                            ? center
                            : position === 'outside'
                              ? bar.end +
                                (bar.value < 0
                                  ? layout.negativeValueOffset
                                  : -layout.outsideValueGap)
                              : position === 'right'
                                ? visibleStart +
                                  themeFontSize / 2 +
                                  layout.verticalLabelInset
                                : position === 'left'
                                  ? visibleStart +
                                    visibleLength -
                                    themeFontSize / 2 -
                                    layout.verticalLabelInset
                                  : (bar.start + bar.end) / 2}
                          text-anchor={horizontal && position === 'left'
                            ? 'start'
                            : horizontal && position === 'right'
                              ? 'end'
                              : horizontal && position === 'outside'
                                ? bar.value < 0
                                  ? 'end'
                                  : 'start'
                                : 'middle'}
                          dominant-baseline={!horizontal &&
                          position === 'outside'
                            ? undefined
                            : 'middle'}>{valueLabel.text}</text
                        >
                      {/if}
                    {/each}
                  {/each}
                {/each}
              </g>
            </g>
          </svg>
        {/if}
      </div>
    </div>
    {#if showTooltip && hovered}
      <TooltipOverlay
        x={hovered.x}
        y={hovered.y}
        title={hovered.labels.replace(/\r\n|\r|\n/g, '')}
      >
        <TooltipRows
          removeLineBreaks
          entries={hovered.rows.map((item) => ({
            tooltip: item.tooltip,
            tooltipRows: item.tooltipRows,
            color: seriesColor(item.series),
            fallbackRows: [
              {
                label: [item.label, item.series].filter(Boolean).join(' · '),
                value: formatValue(item.value),
                color: seriesColor(item.series),
              },
            ],
          }))}
        />
      </TooltipOverlay>
    {/if}
    {#if axisLabel && horizontal && showXAxis}
      <p class="axis-label bottom">{axisLabel}</p>
    {/if}
  </div>
{/if}

<style>
  .group-separator {
    stroke: var(--neutral-gray-300);
    stroke-width: 1px;
    vector-effect: non-scaling-stroke;
    pointer-events: none;
  }
  .chart {
    display: flex;
    flex-direction: column;
    height: var(--bar-chart-height, 100%);
    min-height: 0;
    box-sizing: border-box;
    min-width: 0;
    padding: 12px 8px 8px;
    background: var(--neutral-gray-50);
    color: var(--text-color);
    font-size: var(--text-xs);
    gap: 7px;
  }
  .chart.plain {
    padding: 0;
    background: transparent;
  }
  .axis-label {
    margin: 0 0 0 4px;
    color: var(--neutral-gray-700);
    letter-spacing: 0.025em;
  }
  .axis-label.bottom {
    margin: 0;
    text-align: center;
  }
  .plot-body {
    display: flex;
    align-items: center;
    flex: 1 1 auto;
    min-height: 0;
    min-width: 0;
  }
  .y-label {
    flex-shrink: 0;
    writing-mode: vertical-rl;
    text-orientation: upright;
    white-space: nowrap;
    letter-spacing: 0.05em;
  }
  .plot {
    position: relative;
    flex: 1 1 auto;
    align-self: stretch;
    width: 100%;
    min-width: 0;
    min-height: 0;
    aspect-ratio: var(--bar-chart-aspect-ratio, 4 / 3);
  }
  svg {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }
  text {
    fill: currentColor;
  }
  rect,
  .value {
    transition: opacity 150ms ease;
  }
  @media (prefers-reduced-motion: reduce) {
    rect,
    .value {
      transition: none;
    }
  }
  .grid {
    stroke: var(--neutral-gray-300);
  }
  .baseline {
    stroke: var(--neutral-gray-500);
    pointer-events: none;
  }
  .axis-focused:not(.axis-focus-disabled) {
    font-weight: 700;
    fill: var(--text-color);
  }
  .category {
    line-height: 100%;
  }
  .category.emphasized {
    font-weight: 700;
  }
  .tick,
  .category {
    transition: opacity 150ms ease;
  }
  .axis-hovered .tick:not(.axis-focused):not(.axis-focus-disabled),
  .axis-hovered .category:not(.axis-focused):not(.axis-focus-disabled) {
    opacity: 0.25;
  }
  .tick,
  .category {
    fill: var(--neutral-gray-700);
  }
  .bar-label {
    font-size: 0.9em;
  }
  .value {
    paint-order: stroke;
    stroke: var(--neutral-gray-50);
    stroke-width: 4px;
    stroke-opacity: 0.8;
    stroke-linejoin: round;
    font-weight: 400;
  }
  .plain .value {
    stroke: var(--background, var(--neutral-white, #fff));
  }
  @media (max-width: 580px) {
    .container {
      height: 100%;
    }
  }
</style>
