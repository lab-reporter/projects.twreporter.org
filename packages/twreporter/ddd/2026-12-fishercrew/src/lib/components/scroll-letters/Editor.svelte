<script lang="ts">
  import Stage from './Stage.svelte'
  import { ARTBOARD, type ScrollLettersConfig } from './types.ts'

  const {
    config,
    editable,
  }: { config: ScrollLettersConfig; editable: boolean } = $props()

  let index = $state(0)
</script>

<div class="editor" style:--texture="url({config.background})">
  <div class="steps">
    {#each config.steps as step, i (i)}
      <button
        type="button"
        aria-pressed={i === index}
        onclick={() => (index = i)}
      >
        {step.id}
      </button>
    {/each}
  </div>
  {#if editable}
    <p>拖曳移動；Shift + 拖曳調整寬度；Option/Alt + 拖曳旋轉</p>
  {/if}
  <div
    class="canvas"
    inert={!editable}
    style:aspect-ratio="{ARTBOARD.width} / {ARTBOARD.height}"
  >
    {#if config.steps[index]}
      <Stage
        letters={config.letters}
        steps={config.steps}
        {index}
        background
        {editable}
      />
    {/if}
  </div>
</div>

<style>
  .editor {
    display: grid;
    gap: 8px;
  }

  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }

  button {
    padding: 4px 12px;
    border: 1px solid var(--neutral-gray-400);
    border-radius: 4px;
    background: var(--neutral-white);
    cursor: pointer;

    &[aria-pressed='true'] {
      border-color: var(--brand-main);
      color: var(--brand-main);
    }
  }

  p {
    margin: 0;
    color: var(--neutral-gray-600);
    font-size: var(--text-xs);
  }
</style>
