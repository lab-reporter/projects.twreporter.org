<script lang="ts">
  import { MediaQuery } from 'svelte/reactivity'
  import type { Letter } from './types.ts'

  const ZOOM = 2

  const { letter }: { letter: Letter } = $props()

  const hover = new MediaQuery('hover: hover')
  let paper: HTMLElement | undefined = $state()
  let width = $state(0)
  let height = $state(0)
  let pointer: { x: number; y: number } | undefined = $state()
  // A mouse moves the lens by hovering; touch drags the lens itself, so the
  // rest of the letter still scrolls the page.
  const lens = $derived(
    pointer ??
      (hover.current ? undefined : { x: width * 0.6, y: height * 0.3 }),
  )
  const size = $derived(width * 0.36)

  function at(event: PointerEvent) {
    const rect = paper!.getBoundingClientRect()
    return {
      x: Math.min(Math.max(event.clientX - rect.left, 0), width),
      y: Math.min(Math.max(event.clientY - rect.top, 0), height),
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="paper"
  bind:this={paper}
  onpointermove={(event) => {
    if (event.pointerType === 'mouse') pointer = at(event)
  }}
  onpointerleave={(event) => {
    if (event.pointerType === 'mouse') pointer = undefined
  }}
>
  <img
    src={letter.src}
    alt=""
    draggable="false"
    bind:clientWidth={width}
    bind:clientHeight={height}
  />
  {#if lens}
    <div
      class="lens"
      style:--size="{size}px"
      style:left="{lens.x}px"
      style:top="{lens.y}px"
      style:background-image="url({letter.translation ?? letter.src})"
      style:background-size="{width * ZOOM}px {height * ZOOM}px"
      style:background-position="{size / 2 - lens.x * ZOOM}px {size / 2 -
        lens.y * ZOOM}px"
      onpointerdown={(event) =>
        event.currentTarget.setPointerCapture(event.pointerId)}
      onpointermove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          pointer = at(event)
      }}
    ></div>
  {/if}
</div>

<style>
  .paper {
    position: relative;
  }

  @media (hover: hover) {
    .paper {
      cursor: none;
    }
  }

  img {
    display: block;
    max-width: 100%;
    max-height: var(--max-height, none);
    border-radius: 2px;
    box-shadow: -4px 4px 20px rgb(0 0 0 / 0.15);
  }

  .lens {
    --ring: calc(var(--size) * 0.022);

    position: absolute;
    width: var(--size);
    aspect-ratio: 1;
    translate: -50% -50%;
    border: 1px solid #c6d0d4;
    border-radius: 50%;
    background-color: var(--neutral-white);
    background-repeat: no-repeat;
    filter: drop-shadow(0 2px 3px rgb(20 32 42 / 0.25));
    touch-action: none;

    &::before {
      content: '';
      position: absolute;
      inset: calc(-1px - var(--ring));
      border-radius: 50%;
      background: conic-gradient(
        from 210deg,
        #d8dfe0,
        #263743 12%,
        #eff5f5 22%,
        #6e7d85 34%,
        #182833 45%,
        #e6eded 58%,
        #85949b 70%,
        #172733 78%,
        #f2f5ef 88%,
        #d8dfe0
      );
      mask: radial-gradient(
        closest-side,
        transparent calc(100% - var(--ring) - 1px),
        #000 calc(100% - var(--ring))
      );
    }

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background:
        radial-gradient(
          ellipse at 30% 24%,
          rgb(255 255 255 / 0.5),
          transparent 42%
        ),
        radial-gradient(
          ellipse at 76% 78%,
          transparent 45%,
          rgb(255 255 255 / 0.3) 65%,
          transparent 75%
        ),
        radial-gradient(closest-side, transparent 78%, rgb(68 88 103 / 0.2));
      box-shadow:
        inset 3px 4px 6px rgb(42 59 72 / 0.2),
        inset -2px -3px 5px rgb(255 255 255 / 0.65);
    }
  }
</style>
