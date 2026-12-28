<script lang="ts">
  import ArticleSegments from '@lab-reporter/ddd-shared/components/article/ArticleSegments.svelte'
  import { breakpoints } from '@lab-reporter/ddd-shared/utils/browser/media-query.ts'
  import { tick, untrack } from 'svelte'
  import { cubicInOut } from 'svelte/easing'
  import { MediaQuery } from 'svelte/reactivity'
  import { fly } from 'svelte/transition'
  import Magnifier from './Magnifier.svelte'
  import Stage from './Stage.svelte'
  import type { Letter, ScrollLettersConfig } from './types.ts'

  const { config, host }: { config: ScrollLettersConfig; host: HTMLElement } =
    $props()

  const desktop = new MediaQuery(`width >= ${breakpoints.desktop}px`)
  const reducedMotion = new MediaQuery('prefers-reduced-motion: reduce')
  const letterById = (id: string | undefined) =>
    config.letters.find((letter) => letter.id === id)

  function indexOf(id: string | undefined) {
    const index = config.steps.findIndex((step) => step.id === id)
    if (id && index < 0) console.warn(`[scroll-letters] Unknown step "${id}"`)
    return Math.max(index, 0)
  }

  let stepId: string | undefined = $state()
  let active = $state(false)
  const stepIndex = $derived(indexOf(stepId))
  const step = $derived(config.steps[stepIndex])

  let stage: HTMLElement | undefined = $state()
  let dialog: HTMLDialogElement | undefined = $state()
  let flight: HTMLElement | undefined = $state()
  let focus:
    | { letter: Letter; step: number; origin?: HTMLElement | null }
    | undefined = $state()
  const flightOptions = {
    duration: 600,
    easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
  }

  /** Viewport center, width, and rotation of a letter on a stage. */
  function measure(element: HTMLElement) {
    const rect = element.getBoundingClientRect()
    const artboard = element.parentElement!
    const scale = artboard.getBoundingClientRect().width / artboard.offsetWidth
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      width: element.offsetWidth * scale,
      rotate: Number.parseFloat(getComputedStyle(element).rotate) || 0,
    }
  }

  // Flies the opened letter from its place on the stage to the center.
  async function open(letter: Letter, from?: HTMLElement | null) {
    const start = from && !reducedMotion.current ? measure(from) : undefined
    focus = { letter, step: stepIndex, origin: from }
    if (desktop.current) dialog?.show()
    else dialog?.showModal()
    if (!start) return
    await tick()
    await flight
      ?.querySelector('img')
      ?.decode()
      .catch(() => {})
    if (!flight || !dialog) return
    const end = flight.getBoundingClientRect()
    const dx = start.x - (end.left + end.width / 2)
    const dy = start.y - (end.top + end.height / 2)
    flight.animate(
      [
        {
          transform: `translate(${dx}px, ${dy}px) rotate(${start.rotate}deg) scale(${start.width / end.width})`,
        },
        { transform: 'none' },
      ],
      flightOptions,
    )
    dialog.animate(
      [
        { backgroundColor: 'transparent' },
        { backgroundColor: getComputedStyle(dialog).backgroundColor },
      ],
      flightOptions,
    )
  }

  // Hands the letter back to the stage, which animates it from the opened
  // pose to wherever the current step places it.
  function close() {
    const origin = focus?.origin
    const rect = flight?.getBoundingClientRect()
    focus = undefined
    dialog?.close()
    if (!origin || !rect || reducedMotion.current) return
    const artboard = origin.parentElement!
    const box = artboard.getBoundingClientRect()
    const scale = box.width / artboard.offsetWidth
    const x = (rect.left + rect.width / 2 - box.left) / scale
    const y = (rect.top + rect.height / 2 - box.top) / scale
    // A running CSS transition would override this animation.
    origin.style.transition = 'none'
    const animation = origin.animate(
      [
        {
          translate: `calc(${x}px - 50%) calc(${y}px - 50%)`,
          transform: 'none',
          rotate: '0deg',
          width: `${rect.width / scale}px`,
          zIndex: 100,
          offset: 0,
        },
      ],
      { ...flightOptions, duration: 800 },
    )
    animation.finished
      .catch(() => {})
      .then(() => origin.style.removeProperty('transition'))
  }

  // On desktop, a focused letter belongs to its step. Entering a step opens
  // its expanded letter; leaving the step or the section closes the focus.
  $effect(() => {
    if (!desktop.current) return
    const index = stepIndex
    const expanded = active ? letterById(config.steps[index].expand) : undefined
    untrack(() => {
      if (focus && (focus.step !== index || !active)) close()
      if (expanded)
        open(expanded, stage?.querySelector(`[data-letter="${expanded.id}"]`))
    })
  })
</script>

<div
  class="article"
  class:desktop={desktop.current}
  style:--texture="url({config.background})"
>
  {#if desktop.current}
    <div class="stage" bind:this={stage}>
      <Stage
        letters={config.letters}
        steps={config.steps}
        index={stepIndex}
        background
        focused={focus?.letter.id}
        onopen={open}
      />
      {#if step.hint}<p class="hint">{step.hint}</p>{/if}
    </div>
  {/if}
  <div class="text">
    <ArticleSegments
      {host}
      firstStep={config.steps[0].id}
      bind:step={stepId}
      bind:active
    >
      {#snippet before(id)}
        {@const index = indexOf(id)}
        {@const { mobile, expand } = config.steps[index]}
        {@const expanded = letterById(expand)}
        {#if !desktop.current && mobile === 'inline'}
          {#if expanded}
            <div class="inline expanded"><Magnifier letter={expanded} /></div>
          {:else}
            <div class="inline">
              <Stage
                letters={config.letters}
                steps={config.steps}
                {index}
                focused={focus?.letter.id}
                onopen={open}
              />
            </div>
          {/if}
        {/if}
      {/snippet}
    </ArticleSegments>
  </div>
  {#if !desktop.current && step.mobile === 'dock'}
    <div class="dock">
      <div
        class="band"
        transition:fly={{
          y: '100%',
          opacity: 1,
          duration: reducedMotion.current ? 0 : 600,
          easing: cubicInOut,
        }}
      >
        <Stage
          letters={config.letters}
          steps={[step]}
          index={0}
          fit="bottom"
          focused={focus?.letter.id}
          onopen={open}
        />
      </div>
    </div>
  {/if}
  <dialog
    bind:this={dialog}
    class:side={desktop.current}
    onclick={(event) => {
      if (event.target === event.currentTarget) close()
    }}
    onclose={() => {
      if (!dialog?.open) focus = undefined
    }}
  >
    {#if focus}
      <button type="button" class="close" aria-label="關閉" onclick={close}>
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="19" />
          <path d="M14 14l12 12M26 14 14 26" />
        </svg>
      </button>
      <div bind:this={flight}><Magnifier letter={focus.letter} /></div>
    {/if}
  </dialog>
</div>

<style>
  .article {
    width: 100vw;
    margin-inline: calc(50% - 50vw);

    &.desktop {
      display: grid;
      grid-template-columns: 1fr 1fr;
    }
  }

  .stage {
    position: sticky;
    top: 0;
    height: 100svh;
  }

  .hint {
    position: absolute;
    top: 24px;
    inset-inline: 0;
    margin: 0;
    color: var(--neutral-gray-300);
    font-size: 18px;
    line-height: 2.1;
    letter-spacing: 0.6px;
    text-align: center;
    opacity: 0.25;
  }

  .text {
    min-width: 0;
  }

  .inline {
    aspect-ratio: 960 / 1080;

    &.expanded {
      display: grid;
      place-items: center;
      aspect-ratio: auto;
      padding: 32px 24px;
    }
  }

  .dock {
    position: sticky;
    bottom: 0;
    z-index: 1;
    height: 0;
  }

  .band {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    aspect-ratio: 960 / 540;
  }

  dialog {
    --max-height: calc(100svh - 124px);

    width: 100vw;
    max-width: none;
    height: 100svh;
    max-height: none;
    margin: 0;
    padding: 76px 24px 48px;
    border: 0;
    outline: none;
    background: rgb(6 18 32 / 0.85);
    overflow: hidden;
    overscroll-behavior: contain;

    &[open] {
      display: grid;
      place-items: center;
    }

    &.side {
      position: fixed;
      inset: 0 auto 0 0;
      width: 50vw;
      z-index: 2;
      background: rgb(6 18 32 / 0.65);
      overscroll-behavior: auto;
    }

    &::backdrop {
      background: none;
    }
  }

  .close {
    position: absolute;
    top: 20px;
    left: 50%;
    translate: -50% 0;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;

    .side & {
      left: 24px;
      translate: none;
    }

    svg {
      display: block;
      fill: none;
      stroke: var(--neutral-gray-300);
      stroke-width: 1.5;
    }
  }
</style>
