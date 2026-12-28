<script lang="ts">
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import { createGraphic } from '@lab-reporter/ddd-shared/utils/graphic/graphic-data.svelte.ts'
  import Stage from '../lib/components/photo-wall/Stage.svelte'
  import {
    photoWallConfigSchema,
    type PhotoWallConfig,
  } from '../lib/components/photo-wall/types.ts'

  const { config }: Pick<ComponentProps<PhotoWallConfig>, 'config'> = $props()
  const graphic = createGraphic(
    'twreporter-2026-12-fishercrew-photo-wall',
    photoWallConfigSchema,
    () => ({ config }),
  )
</script>

{#if graphic.config}
  <Stage
    config={graphic.config}
    editable={graphic.editable}
    onheightchange={(field, value) => {
      if (graphic.config) graphic.config[field] = value
    }}
  />
{:else if graphic.error}
  <p role="alert">{graphic.error}</p>
{/if}
