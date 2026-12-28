<svelte:options
  customElement="twreporter-2026-12-fishercrew-scroll-full-letter"
/>

<script lang="ts">
  import Layout from '@lab-reporter/ddd-shared/components/layout/Layout.svelte'
  import type { ComponentProps } from 'svelte'
  import ScrollFullLetter from './ScrollFullLetter.svelte'

  const { config }: ComponentProps<typeof ScrollFullLetter> = $props()
</script>

<Layout hideInEditor>
  <ScrollFullLetter {config} />
</Layout>
