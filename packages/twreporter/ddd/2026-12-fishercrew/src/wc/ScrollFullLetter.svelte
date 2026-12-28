<script lang="ts">
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import { createGraphic } from '@lab-reporter/ddd-shared/utils/graphic/graphic-data.svelte.ts'
  import Editor from '../lib/components/scroll-full-letter/Editor.svelte'
  import FullLetter from '../lib/components/scroll-full-letter/FullLetter.svelte'
  import {
    scrollFullLetterConfigSchema,
    type ScrollFullLetterConfig,
  } from '../lib/components/scroll-full-letter/types.ts'

  const {
    config,
  }: Pick<ComponentProps<ScrollFullLetterConfig>, 'config'> = $props()
  const graphic = createGraphic(
    'twreporter-2026-12-fishercrew-scroll-full-letter',
    scrollFullLetterConfigSchema,
    () => ({ config }),
  )
</script>

{#if graphic.config}
  {#if graphic.editable}
    <Editor config={graphic.config} />
  {:else}
    <FullLetter config={graphic.config} />
  {/if}
{:else if graphic.error}
  <p role="alert">{graphic.error}</p>
{/if}
