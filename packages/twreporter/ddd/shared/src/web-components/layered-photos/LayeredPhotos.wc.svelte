<svelte:options customElement="twreporter-layered-photos" />

<script lang="ts">
  import Layout from '../../components/layout/Layout.svelte'
  import LayeredPhotos from '../../components/layered-photos/LayeredPhotos.svelte'
  import type { ComponentProps } from 'svelte'

  const { config, ratio }: ComponentProps<typeof LayeredPhotos> = $props()
</script>

<Layout>
  <LayeredPhotos {config} {ratio} />
</Layout>

<style>
  :host {
    display: block;
  }
</style>
