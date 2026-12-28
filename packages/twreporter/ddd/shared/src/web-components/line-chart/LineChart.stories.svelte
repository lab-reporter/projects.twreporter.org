<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import Papa from 'papaparse'
  import type { ComponentProps } from 'svelte'
  import EmbedCode from '../../components/editor/EmbedCode.svelte'
  import LineChartElement from './LineChart.wc.svelte'

  const { Story } = defineMeta({
    title: 'Components/LineChart',
    component: LineChartElement,
    render: template,
    args: {
      src: Papa.unparse([
        { series: '甲市', x: 2014, value: 67 },
        { series: '甲市', x: 2018, value: 72 },
        { series: '甲市', x: 2022, value: 65 },
        { series: '乙市', x: 2014, value: 60 },
        { series: '乙市', x: 2018, value: 68 },
        { series: '乙市', x: 2022, value: 63 },
      ]),
      config: {
        title: '歷年投票率',
        seriesColumn: 'series',
        yLabel: '投票率（%）',
        valueSuffix: '%',
        yMax: 80,
      },
    },
    argTypes: {
      src: { control: 'text' },
      config: { control: 'object' },
      ratio: { control: 'number' },
    },
  })
</script>

{#snippet template(args: ComponentProps<typeof LineChartElement>)}
  <LineChartElement {...args} />
  <EmbedCode
    version={1}
    componentName="line-chart"
    tagName="twreporter-line-chart"
    {...args}
  />
{/snippet}

<Story name="Default" />
