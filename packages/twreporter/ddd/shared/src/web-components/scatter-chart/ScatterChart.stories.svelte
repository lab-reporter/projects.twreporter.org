<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import Papa from 'papaparse'
  import type { ComponentProps } from 'svelte'
  import EmbedCode from '../../components/editor/EmbedCode.svelte'
  import ScatterChartElement from './ScatterChart.wc.svelte'

  const { Story } = defineMeta({
    title: 'Components/ScatterChart',
    component: ScatterChartElement,
    render: template,
    args: {
      src: Papa.unparse([
        { series: '甲候選人', label: '甲里', x: 20, y: 35 },
        { series: '甲候選人', label: '乙里', x: 30, y: 45 },
        { series: '乙候選人', label: '甲里', x: 20, y: 55 },
        { series: '乙候選人', label: '乙里', x: 30, y: 40 },
      ]),
      config: {
        title: '村里得票率比較',
        seriesColumn: 'series',
        xLabel: '上次得票率（%）',
        yLabel: '本次得票率（%）',
        valueSuffix: '%',
        labelColumn: 'label',
        showTrendLine: true,
        xSuffix: '%',
        xMax: 40,
        yMax: 60,
      },
    },
    argTypes: {
      src: { control: 'text' },
      config: { control: 'object' },
      ratio: { control: 'number' },
    },
  })
</script>

{#snippet template(args: ComponentProps<typeof ScatterChartElement>)}
  <ScatterChartElement {...args} />
  <EmbedCode
    version={1}
    componentName="scatter-chart"
    tagName="twreporter-scatter-chart"
    {...args}
  />
{/snippet}

<Story name="Default" />
