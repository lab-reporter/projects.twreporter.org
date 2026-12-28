<svelte:options customElement={{ tag: 'twreporter-table' }} />

<script lang="ts">
  import Layout from '../../components/layout/Layout.svelte'
  import Table from '../../components/table/Table.svelte'
  import type { TableConfig } from '../../components/table/types.ts'
  import type { ComponentProps } from '../../components/types.ts'

  let { src, config, ratio }: ComponentProps<TableConfig> = $props()
</script>

<Layout>
  <Table {src} {config} {ratio} />
</Layout>
