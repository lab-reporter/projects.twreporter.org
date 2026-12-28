<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import Papa from 'papaparse'
  import type { ComponentProps } from 'svelte'
  import EmbedCode from '../../components/editor/EmbedCode.svelte'
  import JitterChartElement from './JitterChart.wc.svelte'
  import { proceeds, sentences } from './examples.ts'

  const { Story } = defineMeta({
    title: 'Components/JitterChart',
    component: JitterChartElement,
    render: template,
    args: {
      src: Papa.unparse(sentences),
      config: {
        title: '台外籍同案與純外籍案件：運輸毒品有罪被告刑期',
        subtitle: '每個點代表1名被告，灰色虛線標示各類別的刑期中位數。',
        wide: true,
        categoryColumn: '台外籍',
        groupColumn: '毒品級別',
        valueColumn: '一審刑期（月）',
        yLabel: '一審刑期（月）',
        valueSuffix: '月',
        showLegend: false,
        annotations: [
          {
            type: 'median',
            label: '中位{{value}}月',
          },
        ],
        yMax: 250,
      },
    },
    argTypes: {
      src: { control: 'text' },
      config: { control: 'object' },
      ratio: { control: 'number' },
    },
  })
</script>

{#snippet template(args: ComponentProps<typeof JitterChartElement>)}
  <JitterChartElement {...args} />
  <EmbedCode
    version={1}
    componentName="jitter-chart"
    tagName="twreporter-jitter-chart"
    {...args}
  />
{/snippet}

<Story name="Default" />
<Story
  name="Proceeds"
  args={{
    src: Papa.unparse(proceeds),
    config: {
      title: '台外籍被告的犯罪所得',
      subtitle: '虛線標示各類別的中位數，計算時包含實得和僅允諾的金額。',
      wide: true,
      categoryColumn: '台外籍',
      valueColumn: '犯罪所得（新台幣元）',
      seriesColumn: '台外籍',
      seriesColors: [
        {
          series: '台籍',
          color: '#A6A0A0',
        },
        {
          series: '外籍',
          color: '#E60026',
        },
      ],
      valueScale: 'log',
      yMin: 1000,
      yMax: 100000000,
      yLabel: '犯罪所得（新台幣元，對數刻度）',
      valueSuffix: '元',
      annotations: [
        {
          type: 'median',
          label: '{{value}}元',
        },
      ],
      legendStyleColumn: '實得／允諾',
      seriesStyles: [
        {
          series: '僅允諾',
          type: 'hollow-circle',
        },
        {
          series: '實得',
          type: 'solid-circle',
        },
      ],
      tooltipTemplate:
        '{{台外籍}}被告（{{實得／允諾}}）\n犯罪所得 {{犯罪所得（新台幣元）}} 元',
    },
  }}
/>
