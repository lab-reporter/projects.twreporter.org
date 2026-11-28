<svelte:options
  customElement="twreporter-2026-11-election-vote-council-historical-results"
/>

<script lang="ts">
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import CouncilHistoricalResults from '../lib/components/line-chart/CouncilHistoricalResults.svelte'
  import ElectionLayout from '../lib/ElectionLayout.svelte'

  const { config, ratio }: Pick<ComponentProps, 'config' | 'ratio'> = $props()
</script>

<ElectionLayout>
  <CouncilHistoricalResults {config} {ratio} />
</ElectionLayout>
