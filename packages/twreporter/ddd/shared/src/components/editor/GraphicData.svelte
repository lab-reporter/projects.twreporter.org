<script lang="ts" generics="Config, Input">
  import { setContext, untrack, type Snippet } from 'svelte'
  import type { ZodType } from 'zod'
  import {
    createGraphic,
    type GraphicDataProps,
    type GraphicQueryOptions,
  } from '../../utils/graphic/graphic-data.svelte.ts'

  const {
    name,
    schema,
    context,
    config,
    src,
    sources,
    queryOptions,
    children,
  }: GraphicDataProps<Input> & {
    name: string
    schema: ZodType<Config, Input>
    context: symbol
    queryOptions?: GraphicQueryOptions
    children: Snippet<[ReturnType<typeof createGraphic<Config>>]>
  } = $props()
  const graphic = untrack(() =>
    setContext(
      context,
      createGraphic(
        name,
        schema,
        () => ({ config, src, sources }),
        queryOptions,
      ),
    ),
  )
</script>

{@render children(graphic)}
