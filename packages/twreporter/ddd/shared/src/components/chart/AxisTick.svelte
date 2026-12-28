<script lang="ts">
  import type { SVGAttributes } from 'svelte/elements'

  const {
    focused,
    emphasized = false,
    vertical = false,
    children,
    ...attributes
  }: SVGAttributes<SVGTextElement> & {
    /** True bolds the label, false fades it. Leave undefined when nothing is hovered. */
    focused?: boolean
    emphasized?: boolean
    vertical?: boolean
  } = $props()
</script>

<text
  {...attributes}
  class:strong={focused || emphasized}
  class:dimmed={focused === false}
  class:vertical>{@render children?.()}</text
>

<style>
  text {
    fill: var(--neutral-gray-700);
    transition: opacity 150ms ease;
  }
  .strong {
    fill: var(--text-color);
    font-weight: 700;
  }
  .dimmed {
    opacity: 0.25;
  }
  .vertical {
    writing-mode: vertical-rl;
    text-orientation: upright;
    dominant-baseline: central;
  }
  @media (prefers-reduced-motion: reduce) {
    text {
      transition: none;
    }
  }
</style>
