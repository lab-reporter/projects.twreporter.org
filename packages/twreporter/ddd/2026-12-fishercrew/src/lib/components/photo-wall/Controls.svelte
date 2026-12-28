<script lang="ts">
  import { createMultiHotkeyChordHandler } from '@tanstack/hotkeys'
  import type { Position } from './types.ts'

  const {
    position,
    stageWidth,
    scale,
    widthScale = 1,
    handleInset,
    label,
    active,
    onselect,
    onchange,
  }: {
    position: Position
    stageWidth: number
    scale: number
    widthScale?: number
    handleInset: number
    label: string
    active: boolean
    onselect: () => void
    onchange: (position: Position) => void
  } = $props()

  const photo = $derived('height' in position)
  let drag:
    { x: number; y: number; start: Position; resize: boolean } | undefined

  function adjust(start: Position, dx: number, dy: number, resize: boolean) {
    if (!resize) {
      if (start === position && !dx && !dy) return
      onchange({
        ...start,
        x: Number((start.x + (dx / stageWidth) * 100).toFixed(3)),
        y: Math.max(0, Math.round(start.y + dy)),
      })
    } else if ('height' in start) {
      if (start === position && !dy) return
      onchange({ ...start, height: Math.max(1, Math.round(start.height + dy)) })
    } else {
      if (start === position && !dx) return
      const width = start.width + (dx / widthScale / stageWidth) * 100
      onchange({ ...start, width: Math.max(1, Number(width.toFixed(3))) })
    }
  }

  function nudge(dx: number, dy: number, resize = false) {
    onselect()
    adjust(position, dx, dy, resize)
  }

  const handleKeydown = createMultiHotkeyChordHandler(
    {
      ArrowLeft: () => nudge(-1, 0),
      ArrowRight: () => nudge(1, 0),
      ArrowUp: () => nudge(0, -1),
      ArrowDown: () => nudge(0, 1),
      'Shift+ArrowLeft': () => nudge(-1, 0, !photo),
      'Shift+ArrowRight': () => nudge(1, 0, !photo),
      'Shift+ArrowUp': () => nudge(0, -1, photo),
      'Shift+ArrowDown': () => nudge(0, 1, photo),
    },
    { stopPropagation: false },
  )
</script>

<button
  type="button"
  aria-label={label}
  aria-pressed={active}
  onclick={onselect}
  onpointerdown={(event) => {
    if (!event.isPrimary || event.button !== 0) return
    onselect()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag = {
      start: position,
      x: event.clientX,
      y: event.clientY,
      resize: event.shiftKey || event.target !== event.currentTarget,
    }
  }}
  onpointermove={(event) => {
    if (!drag || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    adjust(
      drag.start,
      (event.clientX - drag.x) / scale,
      (event.clientY - drag.y) / scale,
      drag.resize,
    )
  }}
  onlostpointercapture={() => (drag = undefined)}
  onkeydown={handleKeydown}
>
  {#if active}
    <span class:photo style:right="{handleInset}px"></span>
  {/if}
</button>

<style>
  button {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    background: transparent;
    border: 0;
    cursor: move;
    touch-action: none;
    user-select: none;
    outline: 1px dashed var(--photography-pastel);
    outline-offset: -1px;

    &[aria-pressed='true'],
    &:hover,
    &:focus-visible {
      outline: 2px solid var(--brand-main);
    }
  }

  span {
    position: absolute;
    bottom: 0;
    width: 20px;
    height: 20px;
    border: 2px solid white;
    background: var(--brand-main);
    cursor: ew-resize;

    &.photo {
      cursor: ns-resize;
    }
  }
</style>
