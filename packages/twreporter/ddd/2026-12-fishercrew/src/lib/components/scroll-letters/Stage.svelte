<script lang="ts">
  import type { Attachment } from 'svelte/attachments'
  import { cubicOut } from 'svelte/easing'
  import { on } from 'svelte/events'
  import { Tween } from 'svelte/motion'
  import { MediaQuery } from 'svelte/reactivity'
  import { ARTBOARD, type Letter, type Placement, type Step } from './types.ts'

  const EDGE_GAP = 24
  const DRIFT_SPEED = 42

  const {
    letters,
    steps,
    index,
    fit = 'cover',
    background = false,
    editable = false,
    focused,
    onopen,
  }: {
    letters: Letter[]
    steps: Step[]
    index: number
    fit?: 'cover' | 'bottom'
    background?: boolean
    editable?: boolean
    /** A letter opened elsewhere, hidden here meanwhile. */
    focused?: string
    onopen?: (letter: Letter, element: HTMLElement) => void
  } = $props()

  let width = $state(0)
  let height = $state(0)
  let hovered = $state<string>()
  const highlighted = $derived(!focused && !editable ? hovered : undefined)
  let keyboardFocus = $state(false)
  const reducedMotion = new MediaQuery('prefers-reduced-motion: reduce')
  const waving = $derived(
    steps[index].wave && !editable && !reducedMotion.current,
  )
  const speed = Tween.of(
    () => (!focused && (hovered || keyboardFocus) ? 0 : DRIFT_SPEED),
    { duration: 450, easing: cubicOut },
  )
  let distance = $state(0)
  const moving = $derived(speed.current > 0)
  $effect(() => {
    if (!waving) {
      distance = 0
      return
    }
    if (!moving) return
    let last = performance.now()
    function advance(now: number) {
      distance += (Math.min(64, now - last) * speed.current) / 1000
      last = now
      frame = requestAnimationFrame(advance)
    }
    let frame = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(frame)
  })

  // A shared loop keeps the overlap constant, including across the seam.
  const margin = $derived(
    Math.max(...steps[index].letters.map((p) => p.width)) / 2 + EDGE_GAP,
  )
  function drift({ x }: Placement) {
    const span = ARTBOARD.width + 2 * margin
    const start = x + margin
    const dx = ((start + distance) % span) - start
    const phase = distance / (DRIFT_SPEED * 6) - x / ARTBOARD.width
    const dy = 18 * Math.sin(phase * 2 * Math.PI)
    return `translate(${dx}px, ${dy}px)`
  }
  const scale = $derived(
    fit === 'cover'
      ? Math.max(width / ARTBOARD.width, height / ARTBOARD.height)
      : width / ARTBOARD.width,
  )

  // Top and bottom of the visible artboard, in artboard units.
  const view = $derived.by(() => {
    if (fit === 'bottom') return { top: 0, bottom: ARTBOARD.height }
    const top = (ARTBOARD.height - height / scale) / 2
    return { top, bottom: top + height / scale }
  })

  // Letter height / width, known after each image loads.
  const ratios: Record<string, number> = $state({})

  // Moves a placement just past the top or bottom visible edge. A bottom-fit
  // stage lets letters rise above it, so its letters always use the bottom.
  function offstage(
    placement: Placement,
    ratio: number,
    side: 'top' | 'bottom',
  ): Placement {
    const angle = (placement.rotate * Math.PI) / 180
    const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))]
    const half = (placement.width * sin + placement.width * ratio * cos) / 2
    return {
      ...placement,
      y:
        side === 'top' && fit === 'cover'
          ? view.top - half - EDGE_GAP
          : view.bottom + half + EDGE_GAP,
    }
  }

  const placementIn = (step: Step | undefined, id: string) =>
    step?.letters.find((p) => p.letter === id)

  // A letter missing from this step waits off stage, like content scrolling
  // past: above the stage once it has left, below it until it enters.
  const placed = $derived(
    letters.flatMap((letter) => {
      const order = steps[index].letters.findIndex(
        (p) => p.letter === letter.id,
      )
      if (order >= 0) {
        return [{ letter, placement: steps[index].letters[order], order }]
      }
      const has = (step: Step) => !!placementIn(step, letter.id)
      const left = steps.slice(0, index).reverse().find(has)
      const next = steps.slice(index + 1).find(has)
      const nearest = placementIn(left ?? next, letter.id)
      return nearest
        ? [
            {
              letter,
              placement: offstage(
                nearest,
                ratios[letter.id] ?? 1.4,
                left ? 'top' : 'bottom',
              ),
              order,
            },
          ]
        : []
    }),
  )

  function drag(placement: Placement): Attachment<HTMLElement> {
    return (element) =>
      on(element, 'pointerdown', (down) => {
        down.preventDefault()
        const start = { ...placement }
        const stop = on(window, 'pointermove', (move) => {
          const dx = (move.clientX - down.clientX) / scale
          const dy = (move.clientY - down.clientY) / scale
          if (down.shiftKey) {
            placement.width = Math.max(50, Math.round(start.width + dx))
          } else if (down.altKey) {
            placement.rotate = Math.round((start.rotate + dx / 4) * 10) / 10
          } else {
            placement.x = Math.round(start.x + dx)
            placement.y = Math.round(start.y + dy)
          }
        })
        on(window, 'pointerup', stop, { once: true })
      })
  }
</script>

<div
  class="stage"
  class:background
  class:bottom={fit === 'bottom'}
  bind:clientWidth={width}
  bind:clientHeight={height}
>
  <div
    class="artboard"
    style:width="{ARTBOARD.width}px"
    style:height="{ARTBOARD.height}px"
    style:scale
  >
    <!-- Wait for the stage size so letters start at their final positions. -->
    {#each scale ? placed : [] as { letter, placement, order } (letter.id)}
      <button
        type="button"
        class="letter"
        class:editable
        class:focused={letter.id === focused}
        class:dimmed={highlighted
          ? highlighted !== letter.id
          : steps[index].id === 's0' &&
            order >= 0 &&
            order < steps[index].letters.length - 2}
        class:waving={waving && order >= 0}
        style:transform={waving && order >= 0 ? drift(placement) : undefined}
        data-letter={letter.id}
        inert={order < 0}
        style:width="{placement.width}px"
        style:translate="calc({placement.x}px - 50%) calc({placement.y}px - 50%)"
        style:rotate="{placement.rotate}deg"
        style:z-index={highlighted === letter.id
          ? letters.length + 1
          : order + 1}
        onpointerenter={(event) => {
          if (event.pointerType === 'mouse') hovered = letter.id
        }}
        onpointerleave={() => (hovered = undefined)}
        onfocus={(event) =>
          (keyboardFocus = event.currentTarget.matches(':focus-visible'))}
        onblur={() => (keyboardFocus = false)}
        onclick={(event) => !editable && onopen?.(letter, event.currentTarget)}
        {@attach editable ? drag(placement) : undefined}
      >
        <img
          src={letter.src}
          alt=""
          draggable="false"
          onload={(event) => {
            const image = event.currentTarget as HTMLImageElement
            ratios[letter.id] = image.naturalHeight / image.naturalWidth
          }}
        />
      </button>
    {/each}
  </div>
</div>

<style>
  .stage {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: hidden;

    &.bottom {
      overflow: clip visible;
    }
  }

  .background {
    background: #061220;

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--texture) center / cover;
      mix-blend-mode: overlay;
    }
  }

  .artboard {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;

    .bottom & {
      top: auto;
      bottom: 0;
      translate: -50% 0;
      transform-origin: bottom center;
    }
  }

  .letter {
    position: absolute;
    left: 0;
    top: 0;
    padding: 0;
    border: 0;
    background: none;
    cursor: zoom-in;
    transition:
      translate 0.9s ease-in-out,
      rotate 0.9s ease-in-out,
      width 0.9s ease-in-out,
      filter 0.25s ease;

    &.dimmed {
      filter: brightness(0.5);
    }

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 3px;
      box-shadow: inset -2px -2px 4px rgb(8 25 45 / 0.15);
    }

    &.focused {
      visibility: hidden;
    }

    &:not(.waving) {
      transition-property: translate, rotate, width, filter, transform;
    }

    &.editable {
      cursor: move;
      transition: none;

      &:hover {
        outline: 2px dashed var(--brand-main);
      }
    }
  }

  img {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 3px;
    box-shadow: -4px 4px 20px rgb(0 0 0 / 0.15);
  }

  @media (prefers-reduced-motion: reduce) {
    .letter {
      transition: none;
    }
  }
</style>
