<script lang="ts">
  import { createGraphic } from '../../utils/graphic/graphic-data.svelte.ts'
  import Shell from '../../components/layout/Shell.svelte'
  import type { ComponentProps } from '../../components/types.ts'
  import Karaoke from '../../components/karaoke/Karaoke.svelte'
  import {
    karaokeConfig,
    type KaraokeConfig,
  } from '../../components/karaoke/types.ts'

  const { config }: Pick<ComponentProps<KaraokeConfig>, 'config'> = $props()
  const graphic = createGraphic(
    'twreporter-karaoke',
    karaokeConfig.configSchema,
    () => ({ config }),
  )
  const data = $derived(graphic.config)
</script>

{#if data}
  <Karaoke config={data} />
{:else}
  <Shell
    backdrop={false}
    error={graphic.error}
    loading={graphic.loading}
    empty
  />
{/if}
