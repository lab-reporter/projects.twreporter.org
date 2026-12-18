<script module lang="ts">
  import { getCmsPreviewMode } from '@lab-reporter/ddd-shared/utils/graphic/graphic-sync.svelte.ts'
  import EmbedCode from '@lab-reporter/ddd-shared/components/editor/EmbedCode.svelte'
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import { components } from '../../components.config.ts'
  import defaultConfig from '../../public/photo-wall.json' with { type: 'json' }
  import { photoWallConfigSchema } from '../lib/components/photo-wall/types.ts'
  import PhotoWall from './PhotoWall.wc.svelte'

  const { Story } = defineMeta({
    title: 'Components/PhotoWall',
    component: PhotoWall,
    args: { config: photoWallConfigSchema.parse(defaultConfig) },
    argTypes: { config: { control: 'object' } },
  })

  const preview = getCmsPreviewMode()
</script>

<Story name="Default">
  {#snippet template(args)}
    <twreporter-2026-12-fishercrew-photo-wall config={args.config}
    ></twreporter-2026-12-fishercrew-photo-wall>
    {#if !preview}
      <EmbedCode
        componentName="photo-wall"
        version={components['photo-wall'].version}
        tagName="twreporter-2026-12-fishercrew-photo-wall"
        {...args}
      />
    {/if}
  {/snippet}
</Story>
