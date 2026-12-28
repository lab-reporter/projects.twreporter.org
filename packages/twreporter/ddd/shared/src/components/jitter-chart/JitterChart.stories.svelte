<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import type { ComponentProps } from 'svelte'
  import JitterChart from './JitterChart.svelte'
  import Layout from '../layout/Layout.svelte'

  const { Story } = defineMeta({
    title: 'Core/JitterChart',
    component: JitterChart,
    render: template,
    args: {
      label: '各分館借閱冊數',
      data: [
        { category: '甲館', value: 12 },
        { category: '甲館', value: 7 },
        { category: '甲館', value: 7 },
        { category: '甲館', value: 4 },
        { category: '乙館', value: 3 },
        { category: '乙館', value: 6 },
        { category: '乙館', value: 14 },
        { category: '乙館', value: 11 },
      ],
      annotations: [{ type: 'median' }, { value: 10, label: '借閱上限' }],
    },
  })
</script>

{#snippet template(args: ComponentProps<typeof JitterChart>)}
  <Layout><div style="max-width: 730px"><JitterChart {...args} /></div></Layout>
{/snippet}

<Story name="Categories" />
<Story name="Rows" args={{ stackVertically: true }} />
