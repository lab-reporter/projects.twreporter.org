import { createQuery, type CreateQueryOptions } from '@tanstack/svelte-query'
import Papa from 'papaparse'
import type { ZodType } from 'zod'
import type { ComponentProps } from '../../components/types.ts'
import { fetchJson, fetchText, parseCsv, type CSVData } from './fetchers.ts'
import { isInlineCsv, isInlineJson } from './inputs.ts'
import {
  getCmsPreviewMode,
  syncGraphic,
  type GraphicSources,
} from './graphic-sync.svelte.ts'

export type GraphicDataProps<Input> = Pick<ComponentProps<Input>, 'config'> & {
  src?: ComponentProps['src']
  sources?: Record<string, string>
}
export type GraphicQueryOptions = {
  refetchOnWindowFocus?: Extract<
    CreateQueryOptions['refetchOnWindowFocus'],
    boolean
  >
}
type GraphicSource = CSVData & Pick<GraphicSources[number], 'id'>

export function createGraphic<Config, Input = Config>(
  name: string,
  configSchema: ZodType<Config, Input>,
  props: () => GraphicDataProps<Input>,
  queryOptions?: GraphicQueryOptions,
) {
  const preview = !!getCmsPreviewMode()
  let config: Config | undefined = $state()
  let sources: GraphicSource[] | undefined = $state()
  let inputError: string | undefined = $state()

  const sync = syncGraphic(configSchema, {
    config: {
      get: () => config,
      set: (value) => {
        config = value
      },
    },
    sources: {
      get: () =>
        sources?.map(({ id, headers, rows }) => ({
          id,
          data: Papa.unparse({ fields: headers, data: rows }),
        })),
      set: (value) => {
        try {
          sources = value.map(({ id, data }) => ({ id, ...parseCsv(data) }))
          inputError = undefined
        } catch (error) {
          sources = undefined
          inputError =
            error instanceof Error ? error.message : 'Unable to read CSV data'
        }
      },
    },
  })

  const input = $derived(props())
  const configUrl = $derived(
    typeof input.config === 'string' && !isInlineJson(input.config)
      ? input.config
      : undefined,
  )
  const csv = $derived(
    !input.sources && input.src && isInlineCsv(input.src)
      ? input.src
      : undefined,
  )
  const sourceUrls = $derived(
    input.sources ?? (input.src && !csv ? { source: input.src } : {}),
  )

  const query = createQuery(() => ({
    ...queryOptions,
    queryKey: [name, configUrl, sourceUrls] as const,
    enabled:
      !preview &&
      !sync.connected &&
      Boolean(input.config && (configUrl || Object.keys(sourceUrls).length)),
    queryFn: async ({ signal, queryKey: [, url, urls] }) => {
      const [sources, config] = await Promise.all([
        Promise.all(
          Object.entries(urls).map(async ([id, url]) => ({
            id,
            ...parseCsv(
              await fetchText(new URL(url, document.baseURI).href, signal),
            ),
          })),
        ),
        url
          ? fetchJson(new URL(url, document.baseURI).href, configSchema, signal)
          : undefined,
      ])
      return { sources, config }
    },
  }))

  $effect(() => {
    if (preview || sync.connected) return
    const data = query.data
    const raw = input.config
    try {
      config =
        !raw || configUrl
          ? structuredClone(data?.config)
          : configSchema.parse(typeof raw === 'string' ? JSON.parse(raw) : raw)
      sources = csv
        ? [{ id: 'source', ...parseCsv(csv) }]
        : structuredClone(data?.sources)
      inputError = undefined
    } catch (error) {
      config = undefined
      sources = undefined
      inputError = error instanceof Error ? error.message : String(error)
    }
  })

  return {
    preview,
    get config() {
      return config
    },
    get csv() {
      return sources?.[0]
    },
    get sources() {
      return sources
    },
    get editable() {
      return sync.editable
    },
    get loading() {
      return !sync.connected && (preview || query.isLoading)
    },
    get error() {
      return (
        inputError ??
        (!sync.connected && query.isLoadingError
          ? query.error.message
          : undefined)
      )
    },
  }
}
