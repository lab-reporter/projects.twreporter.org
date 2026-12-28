<script lang="ts">
  import ChipSelector from '@lab-reporter/ddd-shared/components/controls/ChipSelector.svelte'
  import { createMultiHotkeyChordHandler } from '@tanstack/hotkeys'
  import {
    DEFAULT_HIGHLIGHT_HEIGHT,
    getLetterStack,
    type ScrollFullLetterConfig,
  } from './types.ts'

  const MIN_HEIGHT = 0.1
  const { config }: { config: ScrollFullLetterConfig } = $props()
  const { pages, steps } = $derived(getLetterStack(config))
  const options = $derived(
    steps.map((_, i) => ({ value: String(i), label: String(i + 1) })),
  )
  let selected = $state(0)
  const index = $derived(Math.min(selected, steps.length - 1))
  const { pageIndex, letter, translation } = $derived(steps[index])

  const top = $derived(Math.min(translation?.y ?? 0, 100 - MIN_HEIGHT))
  const height = $derived(
    Math.min(
      100 - top,
      Math.max(MIN_HEIGHT, translation?.height ?? DEFAULT_HIGHLIGHT_HEIGHT),
    ),
  )
  const bottom = $derived(top + height)
  const handles = $derived([
    { part: 'move', label: '移動標記', value: top, min: 0, max: 100 - height },
    {
      part: 'top',
      label: '標記上緣',
      value: top,
      min: 0,
      max: bottom - MIN_HEIGHT,
    },
    {
      part: 'bottom',
      label: '標記下緣',
      value: bottom,
      min: top + MIN_HEIGHT,
      max: 100,
    },
  ] as const)

  let pageHeight = $state(0)
  let grabOffset = 0

  function adjust(handle: (typeof handles)[number], value: number) {
    if (!translation) return
    const position = Math.min(
      handle.max,
      Math.max(handle.min, Number(value.toFixed(2))),
    )
    const y = handle.part === 'bottom' ? top : position
    const end = handle.part === 'bottom' ? position : bottom
    const size = handle.part === 'move' ? height : end - y
    translation.y = Number(y.toFixed(2))
    translation.height = Number(size.toFixed(2))
  }
</script>

<div class="editor">
  <ChipSelector
    label="翻譯段落"
    variant="selector"
    {options}
    value={String(index)}
    onchange={(value) => (selected = Number(value))}
  />
  <div class="workspace">
    <div class="page" bind:clientHeight={pageHeight}>
      <img src={pages[pageIndex].src} alt={letter.title} draggable="false" />
      {#if translation}
        <div class="highlight" style:top="{top}%" style:height="{height}%">
          {#each handles as handle (handle.part)}
            <div
              class={handle.part}
              role="slider"
              tabindex="0"
              aria-label={handle.label}
              aria-orientation="vertical"
              aria-valuemin={handle.min}
              aria-valuemax={handle.max}
              aria-valuenow={handle.value}
              aria-valuetext="{handle.value.toFixed(2)}%"
              onpointerdown={(event) => {
                if (!event.isPrimary || event.button !== 0 || !pageHeight)
                  return
                event.currentTarget.setPointerCapture(event.pointerId)
                grabOffset = event.clientY - (handle.value / 100) * pageHeight
              }}
              onpointermove={(event) => {
                if (
                  !event.isPrimary ||
                  !event.currentTarget.hasPointerCapture(event.pointerId)
                )
                  return
                adjust(
                  handle,
                  ((event.clientY - grabOffset) / pageHeight) * 100,
                )
              }}
              onkeydown={createMultiHotkeyChordHandler(
                {
                  ArrowUp: () => adjust(handle, handle.value - 0.1),
                  ArrowDown: () => adjust(handle, handle.value + 0.1),
                  'Shift+ArrowUp': () => adjust(handle, handle.value - 1),
                  'Shift+ArrowDown': () => adjust(handle, handle.value + 1),
                  Home: () => adjust(handle, handle.min),
                  End: () => adjust(handle, handle.max),
                  'Shift+Home': () => adjust(handle, handle.min),
                  'Shift+End': () => adjust(handle, handle.max),
                },
                { stopPropagation: false },
              )}
            ></div>
          {/each}
        </div>
      {/if}
    </div>
    <aside>
      <strong>{letter.title}</strong>
      {#if translation}
        <p>{translation.content}</p>
        <small>
          起點 {top.toFixed(2)}%　高度 {height.toFixed(2)}%<br />
          拖曳標記移動位置，拖曳上下緣調整高度。
        </small>
      {:else}
        <p>這一頁沒有翻譯。</p>
      {/if}
    </aside>
  </div>
</div>

<style>
  .editor {
    display: grid;
    gap: 12px;
    text-align: start;
    font-family: 'Noto Sans TC', sans-serif;
  }

  .workspace {
    display: grid;
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    align-items: center;
    gap: 24px;
    padding: 24px;
    background: #08192d;
    color: var(--neutral-gray-300);
    line-height: 1.8;
    overflow-wrap: anywhere;
  }

  .page {
    position: relative;
    justify-self: center;
    max-width: 100%;
    user-select: none;
  }

  img {
    display: block;
    max-width: 100%;
    max-height: 78svh;
  }

  .highlight {
    position: absolute;
    inset-inline: 0;
    background: color-mix(in srgb, var(--photography-faded) 50%, transparent);
    outline: 1px solid var(--photography-main);
  }

  [role='slider'] {
    position: absolute;
    inset-inline: 0;
    touch-action: none;

    &:focus-visible {
      outline: 2px solid var(--brand-main);
    }
  }

  .move {
    inset-block: 0;
    cursor: grab;

    &::after {
      content: '';
      position: absolute;
      inset: 50% 40% auto;
      height: 20px;
      translate: 0 -50%;
      z-index: 1;
    }

    &:active {
      cursor: grabbing;
    }
  }

  .top,
  .bottom {
    height: 20px;
    cursor: ns-resize;

    &::after {
      content: '';
      position: absolute;
      translate: -50% -50%;
      width: 36px;
      height: 6px;
      border-radius: 3px;
      background: var(--photography-main);
      outline: 1px solid white;
    }
  }

  .top {
    bottom: 100%;

    &::after {
      top: 100%;
      left: 25%;
    }
  }

  .bottom {
    top: 100%;

    &::after {
      top: 0;
      left: 75%;
    }
  }

  p {
    margin-block: 16px;
    white-space: pre-line;
  }

  small {
    color: var(--photography-faded);
    font-variant-numeric: tabular-nums;
  }

  @media (width < 600px) {
    .workspace {
      grid-template-columns: minmax(0, 1fr);
    }

    img {
      max-height: 55svh;
    }
  }
</style>
