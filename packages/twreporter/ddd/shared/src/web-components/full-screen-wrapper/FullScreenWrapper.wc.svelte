<svelte:options customElement="twreporter-full-screen-wrapper" />

<script lang="ts">
  import { onMount } from 'svelte'
  import Layout from '../../components/layout/Layout.svelte'
  import type { FullScreenWrapperConfig } from '../../components/full-screen-wrapper/types.ts'
  import type { ComponentPropsWithChildren } from '../../components/types.ts'
  import FullScreenWrapper from '../../components/full-screen-wrapper/FullScreenWrapper.svelte'
  import { createWrapperController } from '../../components/full-screen-wrapper/controller.svelte.ts'
  import { WrapperConnection } from './connection.ts'

  const {
    src,
    config,
    children,
  }: ComponentPropsWithChildren<FullScreenWrapperConfig> = $props()
  const controller = createWrapperController()
  const connection = new WrapperConnection($host(), controller)
  onMount(() => connection.mount())
</script>

<Layout hideInEditor>
  <FullScreenWrapper {src} {config} {controller}>
    {#snippet children()}
      <slot onslotchange={connection.ready} />
    {/snippet}
  </FullScreenWrapper>
</Layout>
