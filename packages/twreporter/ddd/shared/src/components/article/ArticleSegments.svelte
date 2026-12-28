<!--
  Takes over the article blocks between its custom element and the next
  `.ddd-anchor[data-type="end"]`, split into segments at each
  `.ddd-anchor[data-step="ID"]`. Render it inside the element's shadow root.
-->
<script lang="ts">
  import type { Snippet } from 'svelte'
  import { innerHeight, scrollY } from 'svelte/reactivity/window'
  import { takeArticleBlocks } from './article-blocks.ts'

  let {
    host,
    firstStep,
    step = $bindable(),
    active = $bindable(false),
    before,
  }: {
    /** The custom element that renders this component. */
    host: HTMLElement
    /** Step of the blocks before the first step anchor. */
    firstStep: string
    /** Step of the segment that crosses the middle of the viewport. */
    step?: string
    /** Whether the segments cover the whole viewport. */
    active?: boolean
    /** Content above each segment's article blocks. */
    before?: Snippet<[step: string]>
  } = $props()

  let steps: string[] = $state([])
  $effect(() => {
    const taken = takeArticleBlocks(host, firstStep)
    steps = taken?.steps ?? []
    return taken?.restore
  })

  let root: HTMLElement | undefined = $state()
  const segments: HTMLElement[] = $state([])
  $effect.pre(() => {
    void scrollY.current
    const viewport = innerHeight.current ?? 0
    const passed = segments.filter(
      (segment) => segment.getBoundingClientRect().top < viewport / 2,
    )
    step = steps[Math.max(passed.length - 1, 0)]
    const rect = root?.getBoundingClientRect()
    active = !!rect && rect.top <= 0 && rect.bottom >= viewport
  })
</script>

<div class="segments" bind:this={root}>
  {#each steps as id, i}
    <div bind:this={segments[i]}>
      {@render before?.(id)}
      <svelte:element this={'slot'} name={String(i)} />
    </div>
  {/each}
</div>

<style>
  .segments {
    /* Slotted blocks inherit from the CMS embed wrapper, which centers text. */
    text-align: start;
  }
</style>
