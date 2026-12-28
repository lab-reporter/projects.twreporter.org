<script lang="ts">
  import {
    layoutNextLine,
    prepareWithSegments,
    type LayoutCursor,
  } from '@chenglou/pretext'
  import { fontFamily } from '@lab-reporter/ddd-shared/utils/text/fonts.ts'
  import {
    imageIntervals,
    subtractIntervals,
    type ImageMask,
  } from '@lab-reporter/ddd-shared/utils/text/image-wrap.ts'
  import { trackFontLoads } from '@lab-reporter/ddd-shared/utils/text/text-layout.ts'
  import type { Box, TextBlock } from './types.ts'

  const {
    block,
    mobile,
    box,
    obstacles,
    stageWidth,
    stageHeight,
    editable,
  }: {
    block: TextBlock
    mobile: boolean
    box: Box
    obstacles: (Box & { mask: ImageMask })[]
    stageWidth: number
    stageHeight: number
    editable: boolean
  } = $props()

  const size = $derived(
    mobile
      ? (block.mobileFontSize ?? block.desktopFontSize)
      : block.desktopFontSize,
  )
  const font = $derived(`${size}px ${fontFamily('chenYuluoyanThin')}`)
  const lineHeight = $derived(size * 1.15)
  const prepared = $derived.by(() => {
    trackFontLoads()
    return prepareWithSegments(block.content, font, { whiteSpace: 'pre-wrap' })
  })

  const lines = $derived.by(() => {
    const lines: { x: number; y: number; width: number; text: string }[] = []
    let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 }
    let y = 0
    const gap = Math.max(6, stageWidth / 96)
    while (cursor.segmentIndex < prepared.segments.length) {
      const blocked = obstacles.flatMap(({ mask, x, y: top, width }) =>
        imageIntervals(
          mask,
          { x: x - box.x, top, width },
          box.y + y,
          gap,
          lineHeight,
        ),
      )
      for (const [left, right] of subtractIntervals(box.width, blocked)) {
        const width = right - left
        const line = layoutNextLine(prepared, cursor, width)
        if (!line) return lines
        if (line.width > width && width < box.width) continue
        lines.push({ x: left, y, width, text: line.text })
        cursor = line.end
        if (
          cursor.graphemeIndex === 0 &&
          prepared.kinds[cursor.segmentIndex - 1] === 'hard-break'
        ) {
          y += gap
          break
        }
      }
      y += lineHeight
    }
    return lines
  })
  const textHeight = $derived((lines.at(-1)?.y ?? 0) + lineHeight)
</script>

<p
  style:font
  style:line-height="{lineHeight}px"
  style:text-align={block.align ?? 'left'}
  style:height="{textHeight}px"
>
  {#each lines as line, i (i)}
    <span
      style:left="{line.x}px"
      style:top="{line.y}px"
      style:width="{line.width}px">{line.text}</span
    >
  {/each}
</p>
{#if editable && box.y + textHeight > stageHeight}
  <small>文字超出版面</small>
{/if}

<style>
  p {
    margin: 0;
    color: #eee;
    letter-spacing: normal;
    white-space: pre;
  }
  span {
    position: absolute;
  }
  small {
    position: absolute;
    top: 0;
    background: var(--brand-heavy);
    color: white;
  }
</style>
