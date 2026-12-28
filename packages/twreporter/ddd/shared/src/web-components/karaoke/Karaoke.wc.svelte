<svelte:options customElement="twreporter-karaoke" />

<script lang="ts">
  import { fontUrl } from '../../utils/text/fonts.ts'
  import Layout from '../../components/layout/Layout.svelte'
  import type { KaraokeConfig } from '../../components/karaoke/types.ts'
  import type { ComponentProps } from '../../components/types.ts'
  import KaraokeGraphic from './KaraokeGraphic.svelte'

  const { config }: Pick<ComponentProps<KaraokeConfig>, 'config'> = $props()
</script>

<Layout fontUrls={Object.values(fontUrl)}>
  <KaraokeGraphic {config} />
</Layout>

<style>
  :host {
    display: block;
  }
</style>
