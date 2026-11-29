<script lang="ts">
  import ScatterChart from '@lab-reporter/ddd-shared/components/shared/ScatterChart.svelte'
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import { createQuery } from '@tanstack/svelte-query'
  import { secondBatch } from '../../batches/second.ts'
  import { historicalElectionTabs } from '../../election-historical-data.ts'
  import ElectionGraphic from '../../ElectionGraphic.svelte'

  const { config, ratio }: Pick<ComponentProps, 'config' | 'ratio'> = $props()
  const query = createQuery(
    () => historicalElectionTabs.taipeiMayorCouncilScatter.options,
  )
  const panels = [
    {
      party: '國民黨',
      candidate: '蔣萬安',
      x: '蔣萬安催票率差異',
      y: '國民黨議員催票率差異',
      color: 'var(--elec-kmt)',
      xLabel: '2026蔣萬安與2022蔣萬安各地催票率差異（百分點）',
    },
    {
      party: '民進黨',
      candidate: '沈伯洋',
      x: '沈伯洋2026與陳時中2022催票率差異',
      y: '民進黨議員催票率差異',
      color: 'var(--elec-dpp)',
      xLabel: '2026沈伯洋與2022陳時中各地催票率差異（百分點）',
    },
  ] as const
  const charts = $derived(
    panels.map((panel) => ({
      ...panel,
      data: (query.data ?? []).map((row) => ({
        series: panel.party,
        label: `${row.鄉鎮市區} ${row.村里} · ${panel.candidate}`,
        x: row[panel.x],
        y: row[panel.y],
      })),
    })),
  )
</script>

<ElectionGraphic
  batch={secondBatch}
  {config}
  {ratio}
  graphicKey="14-taipei-mayor-council-scatter"
  error={query.error?.message}
  loading={query.isPending}
  empty={!query.data?.length}
>
  {#snippet children(entry)}
    <div class="panels">
      {#each charts as chart}
        <section aria-label={chart.party}>
          <ScatterChart
            label={`${entry.title}：${chart.party}`}
            data={chart.data}
            colors={{ [chart.party]: chart.color }}
            showLegend={false}
            chartBackdrop={entry.chartBackdrop}
            showTooltip={entry.showTooltip}
            tooltipSwatch={false}
            pointRadius={entry.pointRadius}
            pointOpacity={entry.pointOpacity}
            showTrendLine={entry.showTrendLine}
            showXAxis={entry.showXAxis}
            showYAxis={entry.showYAxis}
            showXGrid={entry.showXGrid}
            showYGrid={entry.showYGrid}
            xTickCount={entry.xTickCount}
            yTickCount={entry.yTickCount}
            xDomain={[entry.xMin ?? -12, entry.xMax ?? 22]}
            yDomain={[-15, entry.yMax ?? 25]}
            xLabel={chart.xLabel}
            yLabel={`${chart.party}議員催票率差異（百分點）`}
            tooltipXLabel={`${chart.candidate}催票率差（百分點）`}
            tooltipYLabel={`${chart.party}議員催票率差（百分點）`}
            formatX={(value) => String(Number(value.toFixed(2)))}
            formatY={(value) => String(Number(value.toFixed(2)))}
          />
        </section>
      {/each}
    </div>
  {/snippet}
</ElectionGraphic>

<style>
  .panels {
    display: flex;
    flex-direction: column;
    gap: 24px;
    min-height: 0;
    flex: 1;
  }
  section {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: 1;
  }
</style>
