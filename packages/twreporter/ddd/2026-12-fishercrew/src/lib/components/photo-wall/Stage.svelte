<script lang="ts">
  import {
    sampleImage,
    type ImageMask,
  } from '@lab-reporter/ddd-shared/utils/text/image-wrap.ts'
  import { breakpoints } from '@lab-reporter/ddd-shared/utils/browser/media-query.ts'
  import { SvelteMap } from 'svelte/reactivity'
  import Controls from './Controls.svelte'
  import StageText from './StageText.svelte'
  import type { PhotoWallConfig, Layer } from './types.ts'

  const {
    config,
    editable,
    onheightchange,
  }: {
    config: PhotoWallConfig
    editable: boolean
    onheightchange: (
      field: 'desktopHeight' | 'mobileHeight',
      value: number,
    ) => void
  } = $props()

  let stageWidth = $state(0)
  let selected = $state(0)
  const mobile = $derived(stageWidth < breakpoints.tablet)
  const stageHeight = $derived(
    mobile
      ? (config.mobileHeight ?? config.desktopHeight)
      : config.desktopHeight,
  )
  // Configs without reference widths use the original fixed-height layout with text wrapping.
  const referenceWidth = $derived(
    mobile ? config.mobileWidth : config.desktopWidth,
  )
  const designWidth = $derived(referenceWidth ?? stageWidth)
  const scale = $derived(
    referenceWidth
      ? Math.min(
          stageWidth,
          mobile ? breakpoints.largeMobile : referenceWidth,
        ) / referenceWidth
      : 1,
  )
  const canvasWidth = $derived(designWidth * scale)
  const offset = $derived((stageWidth - canvasWidth) / 2)
  const photos = new SvelteMap<
    string,
    { mask?: ImageMask; aspectRatio: number }
  >()
  const tablet = $derived(
    !mobile && referenceWidth && stageWidth < breakpoints.desktop,
  )
  const items: Layer[] = $derived([...config.images, ...config.texts])

  const layers = $derived(
    items.map((item) => {
      const tabletPosition =
        tablet && 'content' in item ? item.tablet : undefined
      const position = mobile
        ? (item.mobile ?? item.desktop)
        : (tabletPosition ?? item.desktop)
      const photo = 'src' in item ? photos.get(item.src) : undefined
      const box = {
        x: offset + (position.x * canvasWidth) / 100,
        y: position.y * scale,
        width:
          'height' in position
            ? position.height * scale * (photo?.aspectRatio ?? 0)
            : (position.width * canvasWidth) / 100,
      }
      if (referenceWidth && 'content' in item) {
        const align = mobile ? (item.mobileAlign ?? item.align) : item.align
        const size =
          (mobile
            ? (item.mobileFontSize ?? item.desktopFontSize)
            : item.desktopFontSize) * scale
        const leading = mobile
          ? (item.mobileLineHeight ?? 1.8)
          : (item.lineHeight ?? 2.1)
        const fontSize = Math.max(
          mobile ? Math.min(16, Math.max(14, canvasWidth / 24)) : 16,
          size,
        )
        const lineHeight = Math.max(fontSize * 1.35, size * leading)
        // Expand the box around its alignment anchor when the font hits its minimum.
        const widthScale = fontSize / size
        const extra = box.width * (widthScale - 1)
        if (align === 'right') box.x -= extra
        if (align === 'center') box.x -= extra / 2
        box.width += extra
        return { item, position, box, fontSize, lineHeight, align, widthScale }
      }
      return { item, position, box, mask: photo?.mask }
    }),
  )
  const obstacles = $derived(
    layers.flatMap(({ box, mask }) => (mask ? [{ ...box, mask }] : [])),
  )

  const elements: HTMLElement[] = []
</script>

{#if editable}
  <div class="toolbar">
    <label>
      {mobile ? '手機' : '桌機'}高度
      <input
        type="number"
        min="1"
        value={stageHeight}
        onchange={(event) => {
          const input = event.currentTarget
          if (input.valueAsNumber > 0)
            onheightchange(
              mobile ? 'mobileHeight' : 'desktopHeight',
              input.valueAsNumber,
            )
          else input.value = String(stageHeight)
        }}
      /> px
    </label>
    <select
      aria-label="選取圖片或文字"
      value={selected}
      onchange={(event) => {
        selected = event.currentTarget.selectedIndex
        elements[selected]?.scrollIntoView({ block: 'center' })
      }}
    >
      {#each items as item, i (i)}
        <option value={i}>
          {'src' in item
            ? `圖片 ${i + 1}　${item.alt || item.src.split('/').at(-1)}`
            : `文字 ${i - config.images.length + 1}　${item.content.slice(0, 16)}`}
        </option>
      {/each}
    </select>
    {#if mobile && !referenceWidth}
      <button
        type="button"
        disabled={!items[selected]?.mobile}
        onclick={() => delete items[selected].mobile}
      >
        沿用桌機位置
      </button>
    {/if}
    <small
      >拖曳右下角或按住 Shift 拖曳。上下調整圖片高度，左右調整文字寬度。</small
    >
  </div>
{/if}

<div
  class="stage"
  class:editable
  class:composed={!!referenceWidth}
  bind:clientWidth={stageWidth}
  style:height="{stageHeight * scale}px"
  style:--tile="{canvasWidth}px"
  style:--fade="{(mobile ? 135 : 372) * scale}px"
  style:--top={config.topFade ? `url("${config.topFade}")` : undefined}
  style:--bottom={config.bottomFade ? `url("${config.bottomFade}")` : undefined}
  style:--texture={config.background
    ? `url("${config.background}")`
    : undefined}
>
  {#if stageWidth}
    {#if referenceWidth}
      <div class="water" aria-hidden="true">
        {#each Array(Math.ceil(stageHeight / designWidth)) as _, index (index)}
          <div class="tile"></div>
        {/each}
      </div>
    {/if}
    {#each layers as { item, position, box, fontSize, lineHeight, align, widthScale }, i (item)}
      <div
        class="layer"
        class:photo={'src' in item}
        class:active={editable && i === selected}
        bind:this={elements[i]}
        style:left="{box.x}px"
        style:top="{box.y}px"
        style:width="{box.width}px"
        style:--wave-x={position.x / 100}
        style:--amplitude={'height' in position && position.amplitude != null
          ? `${position.amplitude}px`
          : undefined}
      >
        {#if 'src' in item}
          <img
            crossorigin={referenceWidth ? undefined : 'anonymous'}
            src={item.src}
            alt={item.alt ?? ''}
            draggable="false"
            onload={(event) => {
              const image = event.currentTarget
              if (image instanceof HTMLImageElement)
                photos.set(item.src, {
                  mask: referenceWidth ? undefined : sampleImage(image),
                  aspectRatio: image.naturalWidth / image.naturalHeight,
                })
            }}
            onerror={(event) => {
              const image = event.currentTarget
              if (image instanceof HTMLImageElement && image.crossOrigin) {
                image.removeAttribute('crossorigin')
                image.src = image.src
              }
            }}
          />
        {:else if referenceWidth}
          <p
            style:font-size="{fontSize}px"
            style:line-height="{lineHeight}px"
            style:text-align={align ?? 'left'}
          >
            {item.content}
          </p>
        {:else}
          <StageText
            block={item}
            {mobile}
            {box}
            {obstacles}
            {stageWidth}
            {stageHeight}
            {editable}
          />
        {/if}
        {#if editable}
          <Controls
            {position}
            stageWidth={designWidth}
            {scale}
            {widthScale}
            handleInset={Math.max(0, box.x + box.width - stageWidth)}
            label={'src' in item ? item.alt || `圖片 ${i + 1}` : item.content}
            active={selected === i}
            onselect={() => (selected = i)}
            onchange={(next) => {
              if (mobile) item.mobile = next
              else if (
                tablet &&
                'content' in item &&
                item.tablet &&
                'width' in next
              )
                item.tablet = next
              else item.desktop = next
            }}
          />
        {/if}
      </div>
    {/each}
  {/if}
</div>

<style>
  .stage {
    position: relative;
    width: 100vw;
    margin-inline: calc(50% - 50vw);
    overflow: clip;
    clip-path: inset(0);

    &.editable {
      width: 100%;
      margin-inline: 0;
    }

    &:not(.composed)::before {
      content: '';
      position: fixed;
      z-index: -1;
      pointer-events: none;
      width: 100vh;
      height: 100vw;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%) rotate(-90deg);
      background:
        var(--texture, none) center / cover,
        linear-gradient(to left, #08192d, #000812);
      background-blend-mode: overlay;
    }
  }

  .composed {
    background: linear-gradient(#08192d, #000812);
    isolation: isolate;

    &::after {
      content: '';
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        var(--top, none) center top / 100% var(--fade) no-repeat,
        var(--bottom, none) center bottom / 100% var(--fade) no-repeat;
      z-index: -1;
    }
  }

  .water {
    position: absolute;
    inset: 0;
    z-index: -2;
    mix-blend-mode: overlay;
  }

  .tile {
    height: var(--tile);
    background: var(--texture, none) center / cover no-repeat;

    &:nth-child(even) {
      transform: scaleY(-1);
    }
  }

  p {
    margin: 0;
    color: #cdcdcd;
    font-family: 'Noto Sans TC', sans-serif;
    font-weight: 400;
    letter-spacing: 0.05em;
    white-space: pre-wrap;
    width: calc(100% + 0.1em);
  }

  .layer {
    position: absolute;

    &.active {
      z-index: 1;
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .stage:not(.editable) .layer {
      --period: 6s;
      --amplitude: clamp(1.5px, 0.2vw, 3px);
      animation: wave var(--period) ease-in-out infinite;
      animation-delay: calc((var(--wave-x) - 1) * var(--period));

      &.photo {
        --amplitude: clamp(3px, 0.45vw, 8px);
      }
    }
  }

  @keyframes wave {
    0%,
    100% {
      translate: 0 calc(-1 * var(--amplitude));
    }

    50% {
      translate: 0 var(--amplitude);
    }
  }

  img {
    display: block;
    width: 100%;
    height: auto;
  }

  .toolbar {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
    padding: 8px;
    background: white;
    color: var(--neutral-gray-800);
    font-size: 14px;
  }

  input,
  button,
  select {
    padding: 4px 8px;
    border: 1px solid var(--neutral-gray-300);
    border-radius: 4px;
    font: inherit;
  }

  button,
  select {
    cursor: pointer;
    background: white;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }

  input {
    width: 80px;
  }

  select {
    max-width: min(260px, 100%);
    text-overflow: ellipsis;
  }
</style>
