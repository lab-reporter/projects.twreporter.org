<script lang="ts">
  import type { PointStyle } from './config.ts'

  const { color, symbol }: { color: string; symbol?: PointStyle } = $props()
</script>

<span
  aria-hidden="true"
  class:dot={!!symbol}
  class:hollow={symbol === 'hollow-circle'}
  style:color
></span>

<style>
  span {
    flex-shrink: 0;
    width: 1em;
    height: 1em;
    border-radius: 2px;
    background-color: currentColor;
  }
  .dot {
    width: 0.75em;
    height: 0.75em;
    border-radius: 50%;
  }
  .hollow {
    box-sizing: border-box;
    background-color: transparent;
    border: 1.5px solid currentColor;
  }
</style>
