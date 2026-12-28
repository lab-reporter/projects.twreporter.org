<script module lang="ts">
  import { defineMeta, type StoryContext } from '@storybook/addon-svelte-csf'
  import type { ComponentProps } from 'svelte'
  import EmbedCode from '../../components/editor/EmbedCode.svelte'
  import { layeredPhotosConfig } from '../../components/layered-photos/types.ts'
  import LayeredPhotosElement from './LayeredPhotos.wc.svelte'
  import { inner, outer, stacked } from './examples.ts'

  type Args = ComponentProps<typeof LayeredPhotosElement>

  const { Story } = defineMeta({
    title: 'Components/LayeredPhotos',
    component: LayeredPhotosElement,
    render: template,
    args: { config: outer },
    argTypes: {
      config: { control: 'object' },
      ratio: { control: 'number' },
    },
  })
</script>

{#snippet template(args: Args, context: StoryContext<Args>)}
  <LayeredPhotosElement {...args} />
  <EmbedCode
    componentName="layered-photos"
    version={layeredPhotosConfig.version}
    previewStoryId={context.id}
    {...args}
  />
{/snippet}

<Story name="Outer" exportName="Default" />
<Story name="Inner" args={{ config: inner }} />
<Story name="Stacked and focus image" args={{ config: stacked }} />
