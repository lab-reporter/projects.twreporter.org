<script lang="ts">
  import ScatterChart from '@lab-reporter/ddd-shared/components/scatter-chart/ScatterChart.svelte'
  import type { ComponentProps } from '@lab-reporter/ddd-shared/components/types.ts'
  import { createQuery } from '@tanstack/svelte-query'
  import { secondBatch } from '../../batches/second.ts'
  import { historicalElectionTabs } from '../../election-historical-data.ts'
  import ElectionGraphic from '../../ElectionGraphic.svelte'

  const { config, ratio }: Pick<ComponentProps, 'config' | 'ratio'> = $props()
  const history = createQuery(
    () => historicalElectionTabs.taipeiMayorCouncilScatter.options,
  )
  const panels = [
    {
      id: 'kmt',
      party: '國民黨',
      color: 'var(--elec-kmt)',
      xColumn: '蔣萬安催票率差異',
      yColumn: '國民黨議員催票率差異',
      xLabel: '蔣萬安2022與2026各里催票率差異（百分點）',
      yLabel: '國民黨市議員催票率差異',
    },
    {
      id: 'dpp',
      party: '民進黨',
      color: 'var(--elec-dpp)',
      xColumn: '沈伯洋2026與陳時中2022催票率差異',
      yColumn: '民進黨議員催票率差異',
      xLabel: '陳時中2022與沈伯洋2026各里催票率差異（百分點）',
      yLabel: '民進黨市議員催票率差異',
    },
  ] as const

  const charts = $derived(
    panels.map((panel) => ({
      ...panel,
      data: (history.data ?? []).map((row) => ({
        series: panel.party,
        label: `${row.鄉鎮市區}${row.村里}`,
        x: row[panel.xColumn],
        y: row[panel.yColumn],
      })),
    })),
  )
  const points = $derived(charts.flatMap((chart) => chart.data))
  const xMinimum = $derived(
    Math.floor(Math.min(0, ...points.map((point) => point.x)) / 5) * 5,
  )
  const yMinimum = $derived(
    Math.floor(Math.min(0, ...points.map((point) => point.y)) / 5) * 5,
  )
</script>

<ElectionGraphic
  batch={secondBatch}
  {config}
  {ratio}
  graphicKey="14-taipei-mayor-council-scatter"
  error={history.error?.message}
  loading={history.isPending}
  empty={!points.length}
>
  {#snippet children(entry, editable)}
    {@const titles = entry.scatterTitles}
    {#if titles}<div class="panels">
        {#each charts as chart (chart.id)}
          <section>
            <ScatterChart
              label={titles[chart.id].trim() || chart.party}
              bind:title={titles[chart.id]}
              {editable}
              data={chart.data}
              colors={{ [chart.party]: chart.color }}
              showLegend={false}
              chartBackdrop={entry.chartBackdrop}
              showTooltip={entry.showTooltip}
              tooltipSwatch={false}
              showXAxis={entry.showXAxis}
              showYAxis={entry.showYAxis}
              showXGrid={entry.showXGrid}
              showYGrid={entry.showYGrid}
              hoverFocusXAxis={entry.hoverFocusXAxis}
              hoverFocusYAxis={entry.hoverFocusYAxis}
              pointRadius={entry.pointRadius}
              pointOpacity={entry.pointOpacity}
              xTickCount={entry.xTickCount}
              yTickCount={entry.yTickCount}
              yLabelHorizontalTexts={entry.yLabelHorizontalTexts}
              xDomain={[entry.xMin ?? xMinimum, entry.xMax ?? 22]}
              yDomain={[yMinimum, entry.yMax ?? 25]}
              showTrendLine={entry.showTrendLine}
              xLabel={chart.xLabel}
              yLabel={chart.yLabel}
              tooltipXLabel="市長催票率差異（百分點）"
            />
          </section>
        {/each}
      </div>{/if}
  {/snippet}
</ElectionGraphic>

<style>
  .panels {
    --scatter-chart-aspect-ratio: 2 / 1;

    display: flex;
    flex-direction: column;
    gap: 15px;
    min-height: 0;
  }

  section {
    padding: 6px;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  section :global(h2.title) {
    padding: 6px;
    background: var(--neutral-gray-200);
    text-align: center;
    font-size: var(--text-s);
    font-weight: 500;
    line-height: 1.5;
  }
  section :global(h2.title > span) {
    display: block;
  }
  section :global(h2.title > span:not(:first-child)) {
    color: var(--neutral-gray-600);
    font-size: var(--text-xs);
    font-weight: 400;
  }
</style>
