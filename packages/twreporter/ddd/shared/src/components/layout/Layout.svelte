<script module lang="ts">
  import { QueryCache, QueryClient } from '@tanstack/svelte-query'
  import {
    colorPresets,
    theme as defaultTheme,
    themeToStyle,
    type ThemeOverrides,
  } from '../../../config/theme.ts'

  const presetStyle = colorPresets
    .flatMap(({ colors }) =>
      colors.map(([name, color]) => `--${name}:${color}`),
    )
    .join(';')
  const defaultThemeStyle = themeToStyle(defaultTheme)

  export function createLayoutQueryClient() {
    const refresh =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('refresh')

    return new QueryClient({
      defaultOptions: {
        queries: { refetchInterval: refresh ? 10_000 : false },
      },
      queryCache: new QueryCache({
        onError: (error) => console.error(error),
      }),
    })
  }
</script>

<script lang="ts">
  import { QueryClientProvider } from '@tanstack/svelte-query'
  import type { Snippet } from 'svelte'
  import { fontLinks } from '../../utils/text/fonts.ts'
  import { keystoneEditorDomains } from './domains.ts'

  const {
    children,
    fontUrls = [],
    hideInEditor = false,
    queryClient = createLayoutQueryClient(),
    theme,
  }: {
    children: Snippet
    fontUrls?: string[]
    hideInEditor?: boolean
    queryClient?: QueryClient
    theme?: ThemeOverrides
  } = $props()

  const themeStyle = $derived(
    theme ? themeToStyle({ ...defaultTheme, ...theme }) : defaultThemeStyle,
  )

  // Share the font links across bundles before child charts measure text.
  if (typeof document !== 'undefined') {
    // svelte-ignore state_referenced_locally
    for (const fontLink of fontLinks(fontUrls)) {
      if (
        document.head.querySelector(
          `link[rel="${fontLink.kind}"][href="${fontLink.href}"]`,
        )
      ) {
        continue
      }
      const link = document.createElement('link')
      link.rel = fontLink.kind
      link.href = fontLink.href
      if (fontLink.crossOrigin) link.crossOrigin = fontLink.crossOrigin
      document.head.append(link)
    }
  }
</script>

<link
  rel="stylesheet"
  href="https://cdn.jsdelivr.net/npm/tailwindcss-preflight@1.0.1/preflight.min.css"
  crossorigin="anonymous"
/>

<QueryClientProvider client={queryClient}>
  <div class="theme" style="{presetStyle};{themeStyle}">
    {#if hideInEditor && keystoneEditorDomains.includes(window.location.hostname)}
      <div class="hide-in-editor-banner">編輯器中不顯示互動</div>
    {:else}
      {@render children()}
    {/if}
  </div>
</QueryClientProvider>

<style>
  .theme {
    display: contents;

    --text-xs: 14px;
    --text-s: 16px;
    --text-m: 18px;
    --text-l: 24px;
    --text-xl: 28px;
    --compact-text-s: 14px;
    --compact-text-m: 16px;
    --compact-text-l: 18px;
    --compact-text-xl: 24px;
    --text-xl-leading: 1.3;
    --text-color: var(--neutral-gray-800);
  }

  @media (max-width: 767px) {
    .theme {
      --text-s: var(--compact-text-s);
      --text-m: var(--compact-text-m);
      --text-l: var(--compact-text-l);
      --text-xl: var(--compact-text-xl);
    }
  }

  .hide-in-editor-banner {
    width: 100%;
    padding: 10px;
    text-align: center;
    background-color: var(--neutral-gray-800);
    color: var(--neutral-white);
  }
</style>
