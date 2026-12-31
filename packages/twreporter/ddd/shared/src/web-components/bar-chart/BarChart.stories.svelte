<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import type { ComponentProps } from 'svelte'
  import { components } from '../../../components.config.ts'
  import EmbedCode from '../../components/editor/EmbedCode.svelte'
  import BarChartElement from './BarChart.wc.svelte'
  import {
    verticalExample,
    horizontalExample,
    stackedHorizontal,
    stackedVertical,
    groupedStacked,
  } from './examples.ts'

  const { Story } = defineMeta({
    title: 'Components/BarChart',
    component: BarChartElement,
    render: template,
    args: verticalExample,
    argTypes: {
      src: { control: 'text' },
      config: { control: 'object' },
      ratio: { control: 'number' },
    },
  })
</script>

{#snippet template(args: ComponentProps<typeof BarChartElement>)}
  <BarChartElement {...args} />
  <EmbedCode
    componentName="bar-chart"
    version={components['bar-chart'].version}
    tagName="twreporter-bar-chart"
    {...args}
  />
{/snippet}

<Story exportName="Default" name="Vertical" />
<Story name="Stacked Horizontal" args={stackedHorizontal} />
<Story name="Stacked Vertical" args={stackedVertical} />
<Story name="Grouped Stacked" args={groupedStacked} />
<Story name="Horizontal" args={horizontalExample} />
