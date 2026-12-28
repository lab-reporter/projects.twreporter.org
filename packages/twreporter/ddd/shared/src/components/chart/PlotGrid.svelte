<script lang="ts">
  const {
    left = 0,
    right,
    top,
    bottom,
    x,
    y,
    showXAxis,
    showYAxis,
  }: {
    left?: number
    right: number
    top: number
    bottom: number
    x: number[]
    y: number[]
    showXAxis: boolean
    showYAxis: boolean
  } = $props()
</script>

<g pointer-events="none" stroke="var(--neutral-gray-300)">
  {#each x as value}
    <line x1={value} x2={value} y1={top} y2={bottom} />
  {/each}
  {#each y as value}
    <line x1={left} x2={right} y1={value} y2={value} />
  {/each}
  <g stroke="var(--neutral-gray-500)">
    {#if showXAxis}<line x1={left} x2={right} y1={bottom} y2={bottom} />{/if}
    {#if showYAxis}<line x1={left} x2={left} y1={top} y2={bottom} />{/if}
  </g>
</g>
