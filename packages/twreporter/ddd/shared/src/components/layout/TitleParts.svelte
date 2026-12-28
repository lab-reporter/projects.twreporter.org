<script lang="ts">
  import EditableText from '../editor/EditableText.svelte'

  let {
    title = $bindable(''),
    editable = false,
    placeholder = '',
  }: {
    title?: string
    editable?: boolean
    placeholder?: string
  } = $props()

  const parts = $derived(
    title
      .split(/\r?\n/)
      .map((part) => part.trim())
      .filter(Boolean),
  )
</script>

{#if editable}
  <EditableText bind:value={title} {editable} {placeholder} />
{:else}
  {#each parts as part}
    <span>{part}</span>
  {/each}
{/if}

<style>
  span {
    display: inline-block;
    max-width: 100%;
    white-space: normal;
  }
</style>
