<script module lang="ts">
  const fontSize = 40
  const lineHeight = 1.25
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
</script>

<script lang="ts">
  import {
    layoutNextLineRange,
    prepareWithSegments,
    type LayoutCursor,
  } from '@chenglou/pretext'
  import {
    getPathBBox,
    getTotalLength,
    pathToString,
    transformPath,
  } from 'svg-path-commander/util'
  import { trackFontLoads } from '../../utils/text/text-layout.ts'
  import { cueProgress } from './timing.ts'
  import type { Captions, KaraokeConfig } from './types.ts'

  const {
    cues,
    paths,
    textAlign = 'left',
    fontFamily,
    currentTime,
  }: {
    cues: Captions
    paths: string[]
    textAlign?: KaraokeConfig['textAlign']
    fontFamily: string
    currentTime: number
  } = $props()

  const alignment = {
    left: { anchor: 'start', offset: '0%' },
    center: { anchor: 'middle', offset: '50%' },
    right: { anchor: 'end', offset: '100%' },
  } as const

  const id = $props.id()
  let width = $state(0)
  const spans: SVGTSpanElement[] = $state([])

  const text = $derived(cues.map((cue) => cue.text).join(''))
  const cueRanges = $derived.by(() => {
    let to = 0
    return cues
      .filter((cue) => cue.text.length > 0)
      .map(({ start, end, text }) => {
        const from = to
        to += text.length
        return { start, end, from, to }
      })
  })
  const prepared = $derived.by(() => {
    trackFontLoads()
    return prepareWithSegments(text, `${fontSize}px ${fontFamily}`, {
      whiteSpace: 'pre-wrap',
    })
  })
  const sources = $derived(
    paths.map((d) => ({ d, box: getPathBBox(d), length: getTotalLength(d) })),
  )

  // Scale each path to the width, fill it with the next line, and stack it under the last one.
  const layout = $derived.by(() => {
    if (!width) return { lines: [], height: 0 }

    let segmentEnd = 0
    const segmentStarts = prepared.segments.map((segment) => {
      const start = segmentEnd
      segmentEnd += segment.length
      return start
    })
    const offsetOf = ({ segmentIndex, graphemeIndex }: LayoutCursor) =>
      (segmentStarts[segmentIndex] ?? text.length) +
      Array.from(graphemes.segment(prepared.segments[segmentIndex] ?? ''))
        .slice(0, graphemeIndex)
        .reduce((length, { segment }) => length + segment.length, 0)

    const lines = []
    let cursor: LayoutCursor = { segmentIndex: 0, graphemeIndex: 0 }
    let top = fontSize
    let bottom = 0
    for (const [index, { d, box, length }] of sources.entries()) {
      const scale = width / box.width
      const range = layoutNextLineRange(prepared, cursor, length * scale)
      if (!range) break
      const from = offsetOf(range.start)
      const to = offsetOf(range.end)
      lines.push({
        id: `${id}-${index}`,
        d: pathToString(transformPath(d, { scale }), 2),
        x: -box.x * scale,
        y: top - box.y * scale,
        pieces: cueRanges
          .filter((cue) => cue.from < to && cue.to > from)
          .map((cue) => {
            const left = Math.max(cue.from, from)
            const right = Math.min(cue.to, to)
            // A wrapped cue continues on the next path at the same pace.
            const timePerUnit = (cue.end - cue.start) / (cue.to - cue.from)
            return {
              from: left,
              gradientId: `${id}-cue-${left}`,
              start: cue.start + (left - cue.from) * timePerUnit,
              end: cue.end - (cue.to - right) * timePerUnit,
              text: text.slice(left, right).replaceAll('\n', ''),
            }
          }),
      })
      bottom = top + box.height * scale
      top = bottom + fontSize * lineHeight
      cursor = range.end
    }
    return { lines, height: bottom + fontSize / 2 }
  })
</script>

<div bind:clientWidth={width}>
  <svg
    {width}
    height={layout.height}
    style:font-family={fontFamily}
    style:font-size="{fontSize}px"
  >
    {#each layout.lines as line (line.id)}
      <g transform="translate({line.x} {line.y})">
        <path id={line.id} d={line.d} />
        <text text-anchor={alignment[textAlign].anchor}
          ><textPath href="#{line.id}" startOffset={alignment[textAlign].offset}
            >{#each line.pieces as piece (piece.from)}<tspan
                bind:this={spans[piece.from]}
                fill={currentTime > piece.start && currentTime < piece.end
                  ? `url(#${piece.gradientId}) currentColor`
                  : 'currentColor'}
                class:pending={currentTime <= piece.start}>{piece.text}</tspan
              >{/each}</textPath
          ></text
        >
        {#each line.pieces as piece}
          {#if currentTime > piece.start && currentTime < piece.end}
            {@const box = spans[piece.from]?.getBBox()}
            {@const progress = cueProgress(piece, currentTime)}
            {#if box}
              <linearGradient
                id={piece.gradientId}
                gradientUnits="userSpaceOnUse"
                x1={box.x}
                x2={box.x + box.width}
              >
                <stop offset={progress} stop-color="currentColor" />
                <stop
                  offset={progress}
                  stop-color="currentColor"
                  stop-opacity="0.3"
                />
              </linearGradient>
            {/if}
          {/if}
        {/each}
      </g>
    {/each}
  </svg>
</div>

<style>
  svg {
    display: block;
    overflow: visible;
  }

  path {
    fill: none;
  }

  text {
    fill: currentColor;
    white-space: pre;
    mix-blend-mode: plus-lighter;
  }

  .pending {
    fill-opacity: 0.3;
  }
</style>
