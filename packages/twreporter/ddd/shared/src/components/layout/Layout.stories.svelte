<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf'
  import { fontUrl } from '../../utils/text/fonts.ts'
  import Layout from './Layout.svelte'
  import Legend from '../chart/Legend.svelte'
  import Shell from './Shell.svelte'

  const { Story } = defineMeta({
    title: 'Layout/Layout',
    component: Layout,
    parameters: {
      layout: 'padded',
      controls: { exclude: ['children', 'fontUrls', 'hideInEditor'] },
    },
  })
</script>

<Story name="Typography and colors">
  {#snippet template()}
    <Layout>
      <Shell title="Library visits" subtitle="August 2026">
        <p>790 visits across two branches.</p>
        <Legend
          items={[
            { label: 'Central', color: 'var(--chart-blue-3)' },
            { label: 'East', color: 'var(--chart-mint-3)' },
          ]}
        />
      </Shell>
    </Layout>
  {/snippet}
</Story>

<Story name="Additional font">
  {#snippet template()}
    <Layout fontUrls={[fontUrl.chenYuluoyanThin]}>
      <p
        style:font-family="'ChenYuluoyan-2.0-Thin', 'Noto Sans TC', sans-serif"
      >
        辰宇落雁
      </p>
    </Layout>
  {/snippet}
</Story>
