<script lang="ts">
  import {
    cmsPreview,
    embedCodes,
  } from '../../utils/graphic/graphic-sync.svelte.ts'
  import { generateAssetUrls } from './asset-urls.ts'
  import { publicUrl } from './public-url.ts'
  import type {
    ComponentAttributes,
    ComponentExtraProps,
    ComponentProps,
  } from '../types.ts'
  import TextAreaCopy from './TextAreaCopy.svelte'

  const {
    componentName,
    version,
    tagName,
    previewStoryId,
    src,
    config,
    ratio,
    sources,
    extraProps = {},
  }: Pick<ComponentProps<object>, 'config' | 'ratio'> &
    Partial<Pick<ComponentProps, 'src'>> & {
      componentName: string
      version?: number
      tagName?: string
      previewStoryId?: string
      sources?: Record<string, string>
      extraProps?: ComponentExtraProps
    } = $props()
  const attributes = $derived.by(() => {
    const props: ComponentAttributes = {
      ...extraProps,
      config: typeof config === 'string' ? config : JSON.stringify(config),
    }
    if (ratio !== undefined) props.ratio = ratio
    if (src !== undefined) props.src = src
    if (sources) {
      props.sources = JSON.stringify(
        Object.fromEntries(
          Object.entries(sources).map(([id, url]) => [id, publicUrl(url)]),
        ),
      )
    }
    return props
  })
  const { embedCode, schemaUrl, storybookIFrameUrl } = $derived(
    generateAssetUrls(
      componentName,
      attributes,
      tagName,
      previewStoryId,
      version,
    ),
  )
  const id = Symbol()
  $effect(() => {
    embedCodes.set(id, embedCode)
    return () => {
      embedCodes.delete(id)
    }
  })
</script>

{#if !cmsPreview.connected}
  <div class="embed-code-container">
    <TextAreaCopy code={embedCode} label="Embed Code" />
    <TextAreaCopy code={schemaUrl} label="Schema URL" />
    <TextAreaCopy code={storybookIFrameUrl} label="Preview iFrame URL" />
  </div>
{/if}

<style>
  .embed-code-container {
    margin-top: 5px;
    padding: 30px 0;
    border-top: 1px #888 solid;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    gap: 5px;
    flex-wrap: wrap;
  }
</style>
