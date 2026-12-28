import type { Snippet } from 'svelte'

export type ComponentProps<Config = never> = {
  src: string
  config: string | Config
  ratio?: number | string
}

export type ComponentExtraProps = Record<string, string | number | boolean>

export type ComponentAttributes = Pick<ComponentProps, 'config'> &
  ComponentExtraProps

export type ComponentPropsWithChildren<Config> = ComponentProps<Config> & {
  children: Snippet
}
