<script lang="ts">
  import type { TooltipPosition } from '../tooltip/TooltipOverlay.svelte'
  import type { PointStyle } from './config.ts'

  const {
    label,
    x,
    y,
    radius,
    opacity,
    color,
    symbol,
    hovered,
    dimmed,
    onhover,
  }: {
    label: string
    x: number
    y: number
    radius: number
    opacity: number
    color?: string
    symbol?: PointStyle
    hovered: boolean
    dimmed: boolean
    onhover: (position?: TooltipPosition) => void
  } = $props()

  const minHitRadius = 8
  const hoverGrowth = 1
  const hollowStroke = 1.5
  const hollow = $derived(symbol === 'hollow-circle')

  function track(e: PointerEvent) {
    if (e.pointerType !== 'touch') onhover({ x: e.clientX, y: e.clientY })
  }
</script>

<g
  role="button"
  tabindex="0"
  aria-label={label}
  class:dimmed
  onpointerenter={track}
  onpointermove={track}
  onpointerleave={(e) => {
    if (e.pointerType !== 'touch') onhover()
  }}
  onclick={(e) => onhover({ anchor: e.currentTarget })}
  onfocus={(e) => onhover({ anchor: e.currentTarget })}
  onblur={() => onhover()}
  onkeydown={(e) => {
    if (e.key === 'Escape') onhover()
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onhover({ anchor: e.currentTarget })
    }
  }}
>
  <circle cx={x} cy={y} r={Math.max(minHitRadius, radius)} fill="transparent" />
  <circle
    cx={x}
    cy={y}
    r={hovered ? radius + hoverGrowth : radius}
    fill={hollow ? 'none' : color}
    opacity={hovered ? 1 : opacity}
    stroke={hollow ? color : hovered ? 'var(--neutral-gray-100)' : 'none'}
    stroke-width={hovered ? 2 : hollow ? hollowStroke : 0}
    paint-order="stroke fill"
  />
</g>

<style>
  g {
    cursor: pointer;
    transition: opacity 150ms ease;
  }
  .dimmed {
    opacity: 0.25;
  }
  g:focus-visible {
    outline: none;
  }
  g:focus-visible circle:last-child {
    stroke: var(--text-color);
    stroke-width: 2;
  }
  @media (prefers-reduced-motion: reduce) {
    g {
      transition: none;
    }
  }
</style>
