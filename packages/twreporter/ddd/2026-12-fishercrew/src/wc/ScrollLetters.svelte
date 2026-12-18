<script lang="ts">
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import { createGraphic } from '@lab-reporter/ddd-shared/utils/graphic/graphic-data.svelte.ts'
  import Article from '../lib/components/scroll-letters/Article.svelte'
  import Editor from '../lib/components/scroll-letters/Editor.svelte'
  import {
    scrollLettersConfigSchema,
    type ScrollLettersConfig,
  } from '../lib/components/scroll-letters/types.ts'

  const {
    host,
    config,
  }: Pick<ComponentProps<ScrollLettersConfig>, 'config'> & {
    host: HTMLElement
  } = $props()
  const graphic = createGraphic(
    'twreporter-2026-12-fishercrew-scroll-letters',
    scrollLettersConfigSchema,
    () => ({ config }),
  )
</script>

{#if graphic.config}
  {#if graphic.preview}
    <Editor config={graphic.config} editable={graphic.editable} />
  {:else}
    <Article config={graphic.config} {host} />
  {/if}
{:else if graphic.error}
  <p role="alert">{graphic.error}</p>
{/if}
