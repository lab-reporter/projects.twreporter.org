<svelte:options customElement="twreporter-2026-12-fishercrew-scroll-letters" />

<script lang="ts">
  import Layout from '@lab-reporter/ddd-shared/components/layout/Layout.svelte'
  import type { ComponentProps } from 'svelte'
  import ScrollLetters from './ScrollLetters.svelte'

  const {
    config,
  }: Pick<ComponentProps<typeof ScrollLetters>, 'config'> = $props()
</script>

<Layout hideInEditor>
  <ScrollLetters {config} host={$host()} />
</Layout>
