import { onMount } from 'svelte'
import { z, type ZodType } from 'zod'
import { configJsonSchema } from './config-schema.ts'
import { listenForMessages } from '../browser/post-message.ts'

export const GraphicSyncMessage = {
  Set: 'graphic:set',
  Ready: 'graphic:ready',
  Update: 'graphic:update',
} as const

export function getCmsPreviewMode() {
  if (window.parent === window) return
  const query = new URLSearchParams(window.location.search)
  if (query.has('edit')) return 'edit'
  if (query.has('cmsPreview')) return 'story'
}

const sourcesSchema = z.array(z.object({ id: z.string(), data: z.string() }))
export type GraphicSources = z.infer<typeof sourcesSchema>

type SyncedValue<Value> = {
  get: () => Value | undefined
  set: (value: Value) => void
}

export function syncGraphic<Config>(
  configSchema: ZodType<Config>,
  values: {
    config: SyncedValue<Config>
    sources: SyncedValue<GraphicSources>
  },
) {
  const messageSchema = z.object({
    type: z.literal(GraphicSyncMessage.Set),
    state: z.object({ config: configSchema, sources: sourcesSchema }),
  })
  const mode = getCmsPreviewMode()
  let editorOrigin: string | undefined = $state()
  // Wire values suppress echoes; local values account for codec normalization,
  // such as CSV line endings changing during parsing and serialization.
  const lastWire = { config: '', sources: '' }
  const lastLocal = { config: '', sources: '' }

  onMount(() => {
    if (window.parent === window) return

    const unsubscribe = listenForMessages({
      schema: messageSchema,
      accepts: (event) => event.source === window.parent,
      onMessage: (message, event) => {
        try {
          const { config, sources } = message.state
          const configJson = JSON.stringify(config)
          const sourcesJson = JSON.stringify(sources)
          if (sourcesJson !== lastWire.sources) {
            values.sources.set(sources)
            lastWire.sources = sourcesJson
            lastLocal.sources = JSON.stringify(values.sources.get())
          }
          if (configJson !== lastWire.config) {
            values.config.set(config)
            lastWire.config = configJson
            lastLocal.config = JSON.stringify(values.config.get())
          }
          editorOrigin = event.origin
        } catch (error) {
          console.error(error)
        }
      },
    })

    window.parent.postMessage(
      {
        type: GraphicSyncMessage.Ready,
        schema: configJsonSchema(configSchema),
      },
      '*',
    )
    return unsubscribe
  })

  for (const field of ['config', 'sources'] as const) {
    $effect(() => {
      if (mode !== 'edit' || editorOrigin === undefined) return
      const value = $state.snapshot(values[field].get())
      if (value === undefined) return
      const json = JSON.stringify(value)
      if (json === lastLocal[field]) return
      lastLocal[field] = json
      lastWire[field] = json
      window.parent.postMessage(
        { type: GraphicSyncMessage.Update, field, value },
        editorOrigin,
      )
    })
  }

  return {
    preview: mode !== undefined,
    get connected() {
      return editorOrigin !== undefined
    },
    get editable() {
      return mode === 'edit' && editorOrigin !== undefined
    },
  }
}
