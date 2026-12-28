<script lang="ts" generics="Config extends ChartConfig, Input, Row">
  import { untrack, type Snippet } from 'svelte'
  import type { z } from 'zod'
  import type { CSVData } from '../../utils/graphic/fetchers.ts'
  import { createGraphic } from '../../utils/graphic/graphic-data.svelte.ts'
  import { resolveShellRatio } from '../../utils/graphic/shell-ratio.ts'
  import type { ComponentProps } from '../types.ts'
  import Shell from '../layout/Shell.svelte'
  import type { ChartConfig } from './config.ts'

  const {
    name,
    schema,
    parse,
    children,
    ...props
  }: ComponentProps<Input> & {
    name: string
    schema: z.ZodType<Config, Input>
    parse: (csv: CSVData, config: Config) => Row[]
    children: Snippet<[Config, Row[], Record<string, string>]>
  } = $props()
  const graphic = untrack(() => createGraphic(name, schema, () => props))
  const config = $derived(graphic.config)
  const csv = $derived(graphic.csv)
  const data = $derived.by(() => {
    if (!csv || !config) return { rows: [] }
    try {
      return { rows: parse(csv, config) }
    } catch (error) {
      return {
        rows: [],
        error: error instanceof Error ? error.message : '資料格式錯誤。',
      }
    }
  })
  const colors = $derived(
    Object.fromEntries(
      config?.seriesColors.map(({ series, color }) => [series, color]) ?? [],
    ),
  )
</script>

{#if config}
  <Shell
    bind:title={config.title}
    bind:subtitle={config.subtitle}
    bind:footnotes={config.footnotes}
    wide={config.wide}
    backdrop={config.backdrop}
    border={config.border}
    ratio={resolveShellRatio(props.ratio, config.ratio)}
    theme={config.theme}
    editable={graphic.editable}
    error={graphic.error ?? data.error}
    loading={graphic.loading && !csv}
    empty={!data.rows.length}
  >
    {@render children(config, data.rows, colors)}
  </Shell>
{:else}
  <Shell error={graphic.error} loading={graphic.loading} empty />
{/if}
