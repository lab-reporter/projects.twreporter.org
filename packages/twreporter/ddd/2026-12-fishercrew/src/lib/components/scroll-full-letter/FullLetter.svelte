<script lang="ts">
  import { breakpoints } from '@lab-reporter/ddd-shared/utils/browser/media-query.ts'
  import { MediaQuery } from 'svelte/reactivity'
  import { scrollY } from 'svelte/reactivity/window'
  import {
    DEFAULT_HIGHLIGHT_HEIGHT,
    getLetterStack,
    type ScrollFullLetterConfig,
  } from './types.ts'

  const STACK_ROTATIONS = [0, -2.96, -4.82]
  const GONE_ROTATION = -8
  const STEP_DISTANCE = 200

  const { config }: { config: ScrollFullLetterConfig } = $props()
  const desktop = new MediaQuery(`width >= ${breakpoints.desktop}px`)

  const { pages, steps } = $derived(getLetterStack(config))

  let root: HTMLElement | undefined = $state()
  const stepPosition = $derived.by(() => {
    void scrollY.current
    const offset = -(root?.getBoundingClientRect().top ?? 0)
    return Math.min(steps.length, Math.max(0, offset / STEP_DISTANCE))
  })
  const stepIndex = $derived(
    Math.min(Math.floor(stepPosition), steps.length - 1),
  )
  const step = $derived(steps[stepIndex])
  const progress = $derived(stepPosition / steps.length)

  const pageHeights: number[] = $state([])
</script>

<section
  class="full-letter"
  bind:this={root}
  style:height="calc(100svh + {steps.length * STEP_DISTANCE}px)"
>
  <div
    class="stage"
    class:desktop={desktop.current}
    style:--texture={desktop.current ? `url(${config.background})` : undefined}
    style:--page-height="{pageHeights[step.pageIndex]}px"
  >
    <div class="media">
      <div
        class="pages"
        style:--highlight-top="{step.translation?.y ?? 0}%"
        style:--highlight-height="{step.translation?.height ??
          DEFAULT_HIGHLIGHT_HEIGHT}%"
      >
        {#each pages as page, i (i)}
          {@const depth = i - step.pageIndex}
          <div
            class="page"
            bind:clientHeight={pageHeights[i]}
            class:gone={depth < 0}
            class:current-letter={page.letter === step.letter}
            class:highlighted={depth === 0 && step.translation}
            style:--page-image={`url(${JSON.stringify(page.src)})`}
            style:rotate="{depth < 0
              ? GONE_ROTATION
              : STACK_ROTATIONS[Math.min(depth, 2)]}deg"
            style:z-index={pages.length - i}
          >
            <img src={page.src} alt="" />
          </div>
        {/each}
      </div>
    </div>
    <aside>
      <div class="caption">
        {step.letter.title}<br />{step.letter.description}
        <div class="progress" style:--progress={progress}></div>
      </div>
      <ol class="ticks" aria-label="翻譯進度">
        {#each steps as item, i (i)}
          <li aria-current={item === step ? 'step' : undefined}></li>
        {/each}
      </ol>
      {#key stepIndex}
        {#if step.translation}
          <p class="translation">{step.translation.content}</p>
        {/if}
      {/key}
    </aside>
  </div>
</section>

<style>
  .full-letter {
    width: 100vw;
    margin-inline: calc(50% - 50vw);
    text-align: start;
    background: #08192d;
    color: var(--neutral-gray-300);
    font-family: 'Noto Sans TC', sans-serif;
    letter-spacing: 0.006em;
  }

  .stage {
    position: sticky;
    top: 0;
    display: grid;
    grid-template-rows: minmax(0, 1fr) minmax(min-content, 1fr);
    height: 100svh;
    overflow: hidden;
  }

  .media {
    position: relative;
    display: grid;
    place-items: center;
    overflow: hidden;
    background: #061220;

    &::before {
      content: '';
      position: absolute;
      inset: 0;
      background: var(--texture) center / cover;
      scale: 1 -1;
      mix-blend-mode: overlay;
    }
  }

  .pages {
    position: relative;
    width: 87.6%;
    height: 90%;
    container-type: size;
    display: grid;
    place-items: center;
  }

  .page {
    grid-area: 1 / 1;
    position: relative;
    box-shadow: -4px 4px 20px rgb(0 0 0 / 0.15);
    transition:
      translate 0.8s ease-in-out,
      rotate 0.8s ease-in-out;

    &.gone {
      translate: 0 -120svh;
    }

    img {
      display: block;
      max-width: 100cqw;
      max-height: 100cqh;
    }

    &.current-letter::after {
      content: '';
      position: absolute;
      inset: 0;
      clip-path: inset(
        var(--highlight-top) 0
          max(0%, 100% - var(--highlight-top) - var(--highlight-height))
      );
      background: var(--photography-faded);
      mix-blend-mode: plus-darker;
      opacity: 0;
      pointer-events: none;
      transition:
        clip-path 0.5s ease-in-out,
        opacity 0.3s;

      @supports not (mix-blend-mode: plus-darker) {
        /* Linear Burn = max(image, inverse fill) - inverse fill. */
        --inverse: rgb(
          from var(--photography-faded) calc(255 - r) calc(255 - g)
            calc(255 - b)
        );
        background:
          linear-gradient(var(--inverse), var(--inverse)),
          var(--page-image) center / 100% 100% no-repeat var(--inverse);
        background-blend-mode: difference, lighten;
      }
    }

    &.highlighted::after {
      opacity: 0.35;
    }
  }

  aside {
    position: relative;
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 24px;
    padding-block: 24px;
    line-height: 1.8;
  }

  .caption,
  .translation {
    width: min(560px, 100% - 48px);
    overflow-wrap: anywhere;
  }

  .caption {
    font-size: var(--text-m);
    font-weight: 700;
  }

  .progress {
    height: 2px;
    margin-top: 16px;
    background: rgb(255 255 255 / 0.25);

    &::after {
      content: '';
      display: block;
      height: 100%;
      background: var(--photography-pastel);
      transform-origin: left;
      scale: var(--progress) 1;
    }
  }

  .ticks {
    display: none;
  }

  .translation {
    margin: 0;
    font-size: 18px;
    white-space: pre-line;
    animation: appear 0.3s ease-out;
  }

  @keyframes appear {
    from {
      opacity: 0;
    }
  }

  @media (768px <= width < 1024px) and (orientation: portrait) {
    .stage {
      grid-template-rows: minmax(0, 1fr) auto;
    }

    .pages {
      width: 92%;
    }

    aside {
      padding-block: 48px;
    }

    .translation {
      min-height: 3lh;
      margin-bottom: 2lh;
    }
  }

  .desktop {
    grid-template-columns: 1fr 1fr;
    grid-template-rows: 100%;

    aside {
      align-self: center;
      align-content: space-between;
      height: var(--page-height);
      min-height: min-content;
      padding-block: 0;
      line-height: 2.1;
    }

    .caption,
    .translation {
      width: min(560px, 100% - 80px);
    }

    .progress {
      margin-top: 24px;
    }

    .translation {
      font-size: 20px;
    }

    .ticks {
      position: absolute;
      inset: 0 auto 0 0;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      margin: 0;
      padding: 0;
      list-style: none;

      li {
        width: 20px;
        height: 2px;
        background: rgb(255 255 255 / 0.25);
        transition:
          width 0.3s,
          background 0.3s;

        &[aria-current] {
          width: 40px;
          background: var(--photography-pastel);
        }
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .page,
    .page.current-letter::after,
    .desktop .ticks li {
      transition: none;
    }

    .translation {
      animation: none;
    }
  }
</style>
