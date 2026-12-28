<script lang="ts">
  const labelOffset = { horizontal: 8, vertical: 6, endInset: 2 } as const

  const {
    label,
    x1,
    x2,
    y1,
    y2 = y1,
    alignEnd = false,
    centered = false,
    trend = false,
  }: {
    label?: string
    x1: number
    x2: number
    y1: number
    y2?: number
    alignEnd?: boolean
    centered?: boolean
    trend?: boolean
  } = $props()
</script>

<g pointer-events="none" class:trend>
  <line {x1} {x2} {y1} {y2} />
  {#if label}
    {#if x1 === x2}
      <circle cx={x1} cy={y1} r="2" />
      <text
        x={x1 + (alignEnd ? -labelOffset.horizontal : labelOffset.horizontal)}
        y={y1}
        text-anchor={alignEnd ? 'end' : 'start'}
        dominant-baseline="middle">{label}</text
      >
    {:else}
      <text
        x={centered ? (x1 + x2) / 2 : x2 - labelOffset.endInset}
        y={y1 - labelOffset.vertical}
        text-anchor={centered ? 'middle' : 'end'}>{label}</text
      >
    {/if}
  {/if}
</g>

<style>
  g {
    color: var(--neutral-gray-800);
    fill: currentColor;
  }
  line {
    stroke: currentColor;
    stroke-dasharray: 3 3;
    stroke-width: 2px;
  }
  text {
    paint-order: stroke;
    stroke: var(--neutral-gray-50);
    stroke-linejoin: round;
    font-weight: 500;
  }
  .trend {
    color: var(--neutral-gray-700);
  }
  .trend line {
    stroke-dasharray: 2 2;
    stroke-width: 2.5;
  }
  .trend text {
    stroke-width: 4px;
  }
</style>
