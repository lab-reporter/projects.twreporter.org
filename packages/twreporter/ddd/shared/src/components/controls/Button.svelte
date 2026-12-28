<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements'

  const {
    type = 'button',
    dim = false,
    children,
    ...props
  }: HTMLButtonAttributes & { dim?: boolean } = $props()
</script>

<button {type} {...props} class:dim>
  {@render children?.()}
</button>

<style>
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: clamp(3px, 1cqi, 6px);
    border: 0;
    border-radius: 3px;
    background: var(--ddd-background);
    font: inherit;
    font-weight: 500;
    line-height: 1.4;
    color: var(--ddd-text-primary);
    padding: 6px 4px;
    cursor: pointer;
    overflow-wrap: anywhere;
  }
  button.dim,
  button:disabled {
    opacity: 0.5;
  }
  button:disabled {
    cursor: not-allowed;
  }
  button:enabled:hover {
    background: var(--ddd-background-hover);
  }
</style>
