<script lang="ts">
  import type { Snippet } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import { createGraphic } from '../../utils/graphic/graphic-data.svelte.ts'
  import { resolveShellRatio } from '../../utils/graphic/shell-ratio.ts'
  import Button from '../controls/Button.svelte'
  import Shell from '../layout/Shell.svelte'
  import type { ComponentProps } from '../types.ts'
  import { layeredPhotosConfig, type LayeredPhotosConfig } from './types.ts'

  const props: Pick<
    ComponentProps<LayeredPhotosConfig>,
    'config' | 'ratio'
  > = $props()
  const graphic = createGraphic(
    'twreporter-layered-photos',
    layeredPhotosConfig.configSchema,
    () => props,
  )
  const config = $derived(graphic.config)
  const ratio = $derived(resolveShellRatio(props.ratio, config?.ratio))
  const failed = new SvelteSet<string>()
  let groupIndex = $state(0)
  let selected = $state<number | 'all'>()
  const group = $derived(config?.groups[groupIndex] ?? config?.groups[0])
  const focused = $derived(
    typeof selected === 'number' ? group?.layers[selected] : undefined,
  )
  const stacked = $derived(
    group?.stacked && !failed.has(group.stacked) ? group.stacked : undefined,
  )
</script>

{#if config && group}
  {#snippet photos(frame?: Snippet)}
    <div class="photos" class:fixed={ratio !== undefined} class:inner={!!frame}>
      {#if config.showAllLabel}
        <Button
          aria-pressed={selected === 'all'}
          onclick={() => (selected = selected === 'all' ? undefined : 'all')}
        >
          {config.showAllLabel}
        </Button>
      {/if}
      <div class="controls" role="group" aria-label="圖層">
        {#each group.layers as layer, index}
          <Button
            aria-pressed={focused === layer}
            dim={focused && focused !== layer}
            disabled={failed.has(layer.src) &&
              !(layer.onFocus && !failed.has(layer.onFocus))}
            onclick={() => (selected = focused === layer ? undefined : index)}
            onpointerenter={(event) => {
              if (
                focused &&
                event.pointerType === 'mouse' &&
                !event.currentTarget.disabled
              )
                selected = index
            }}
          >
            {#if layer.legend && !failed.has(layer.legend)}
              {@const legend = layer.legend}
              <img
                class="swatch"
                src={legend}
                alt=""
                onerror={() => failed.add(legend)}
              />
            {:else if layer.color}
              <span class="swatch" style:background={layer.color}></span>
            {/if}
            <span>{layer.name}</span>
          </Button>
        {/each}
      </div>
      <div class="image">
        {#each group.bases as base}
          {#if !failed.has(base.src)}
            <img
              src={base.src}
              alt=""
              style:opacity={selected === 'all' ? 1 : base.opacity}
              onerror={() => failed.add(base.src)}
            />
          {/if}
        {/each}
        {#if stacked}
          <img
            src={stacked}
            alt={group.name ?? ''}
            style:opacity={focused ? 0.3 : 1}
            onerror={() => failed.add(stacked)}
          />
        {/if}
        {#each [...group.layers].reverse() as layer}
          {@const active = focused === layer}
          {@const src =
            active && layer.onFocus && !failed.has(layer.onFocus)
              ? layer.onFocus
              : layer.src}
          {#if (!stacked || active) && !failed.has(src)}
            <img
              {src}
              alt={layer.name}
              style:visibility={focused && !active ? 'hidden' : undefined}
              onerror={() => {
                if (active && src === layer.src) selected = undefined
                failed.add(src)
              }}
            />
          {/if}
        {/each}
        {#if group.legends.length}
          <div class="legends">
            {#each group.legends as legend}
              <div><img src={legend.src} alt="" />{legend.name}</div>
            {/each}
          </div>
        {/if}
        {#if frame}
          <div class="overlay">{@render frame()}</div>
        {/if}
      </div>
      {#if config.groups.length > 1}
        <div class="controls groups" role="group" aria-label="圖片群組">
          {#each config.groups as item, index}
            <Button
              aria-pressed={group === item}
              dim={group !== item}
              onclick={() => {
                groupIndex = index
                selected = undefined
              }}
            >
              {item.name || `第 ${index + 1} 組`}
            </Button>
          {/each}
        </div>
      {/if}
    </div>
  {/snippet}
  {@const inner = config.variant === 'inner'}
  <Shell
    bind:title={config.title}
    bind:subtitle={config.subtitle}
    bind:footnotes={config.footnotes}
    wide={config.wide}
    backdrop={config.backdrop}
    border={config.border}
    theme={config.theme}
    {ratio}
    editable={graphic.editable}
    wrapFrame={inner ? photos : undefined}
    children={inner ? undefined : photos}
  />
{:else}
  <Shell error={graphic.error} loading={graphic.loading} empty />
{/if}

<style>
  .photos {
    display: flex;
    flex-direction: column;
    gap: 5px;
    font-size: clamp(12px, 3.2cqi, var(--text-xs));
  }
  .controls {
    display: flex;
    gap: 5px;
  }
  .controls > :global(button) {
    flex: 1 1 0;
    min-width: 0;
  }
  .groups > :global(button[aria-pressed='true']) {
    font-weight: 600;
  }
  .photos > :global(button[aria-pressed='true']) {
    box-shadow: inset 0 -2px currentColor;
  }
  .swatch,
  .legends img {
    width: 1em;
    height: 1em;
    flex: none;
    object-fit: contain;
    border-radius: 2px;
  }
  .image {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .image > img {
    /* Keep translucent bases in DOM order with opaque layers. */
    position: relative;
    grid-area: 1 / 1;
    width: 100%;
    min-height: 0;
    object-fit: contain;
  }
  .overlay {
    position: absolute;
    inset: 0;
  }
  .fixed {
    height: 100%;
    justify-content: center;
  }
  .fixed .image {
    align-self: center;
    max-width: 100%;
    min-height: 0;
    grid-template-rows: minmax(0, 1fr);
  }
  .fixed .image > img {
    width: auto;
    max-width: 100%;
    max-height: 100%;
  }
  .legends {
    position: absolute;
    bottom: 15px;
    right: 15px;
    display: grid;
    gap: 5px;
    padding: 10px;
    border-radius: 5px;
    background: var(--ddd-background);
    color: var(--ddd-text-primary);
  }
  .inner .legends {
    bottom: 50%;
    transform: translateY(50%);
  }
  .legends div {
    display: flex;
    align-items: center;
    gap: 5px;
  }
</style>
