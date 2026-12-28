<svelte:options customElement="twreporter-2026-12-fishercrew-photo-wall" />

<script lang="ts">
  import Layout from '@lab-reporter/ddd-shared/components/layout/Layout.svelte'
  import { fontUrl } from '@lab-reporter/ddd-shared/utils/text/fonts.ts'
  import type { ComponentProps } from 'svelte'
  import PhotoWall from './PhotoWall.svelte'

  const { config }: ComponentProps<typeof PhotoWall> = $props()
</script>

<Layout hideInEditor fontUrls={[fontUrl.chenYuluoyanThin]}>
  <PhotoWall {config} />
</Layout>
