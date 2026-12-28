<script lang="ts">
  import { verticalLabelParts } from '../../utils/text/vertical-label.ts'

  const {
    text,
    vertical = false,
    horizontalTexts,
  }: {
    text: string
    vertical?: boolean
    horizontalTexts?: readonly string[]
  } = $props()
</script>

{#if vertical}
  <div class="vertical">
    {#each verticalLabelParts(text, horizontalTexts) as part}
      {#if part.horizontal}<span>{part.text}</span>{:else}{part.text}{/if}
    {/each}
  </div>
{:else}
  <div class="horizontal">{text}</div>
{/if}

<style>
  div {
    flex-shrink: 0;
    color: var(--neutral-gray-700);
  }
  .horizontal {
    text-align: center;
    letter-spacing: 0.025em;
  }
  .vertical {
    display: flex;
    align-items: center;
    margin-right: 4px;
    writing-mode: vertical-rl;
    text-orientation: upright;
    white-space: nowrap;
    letter-spacing: 0.05em;
  }
  span {
    transform: translateX(1px);
    text-orientation: sideways;
    letter-spacing: 0;
  }
</style>
