<svelte:options
  customElement="twreporter-2026-11-election-vote-taipei-mayor-council-scatter"
/>

<script lang="ts">
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import TaipeiMayorCouncilScatter from '../lib/components/scatter-chart/TaipeiMayorCouncilScatter.svelte'
  import ElectionLayout from '../lib/ElectionLayout.svelte'

  const { config, ratio }: Pick<ComponentProps, 'config' | 'ratio'> = $props()
</script>

<ElectionLayout>
  <TaipeiMayorCouncilScatter {config} {ratio} />
</ElectionLayout>
