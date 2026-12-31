<script module lang="ts">
  import { verticalExample } from '../../web-components/bar-chart/examples.ts'
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import type { ComponentProps } from 'svelte'
  import { components } from '../../../components.config.ts'
  import EmbedCode from './EmbedCode.svelte'
  import Layout from '../layout/Layout.svelte'

  const { Story } = defineMeta({
    title: 'Editor/EmbedCode',
    component: EmbedCode,
    parameters: { layout: 'padded' },
    render: template,
    args: {
      componentName: 'bar-chart',
      version: components['bar-chart'].version,
      ...verticalExample,
    },
    argTypes: { src: { control: 'text' }, config: { control: 'object' } },
  })
</script>

{#snippet template(args: ComponentProps<typeof EmbedCode>)}
  <Layout>
    <EmbedCode {...args} />
  </Layout>
{/snippet}

<Story name="Bar chart embed" />
