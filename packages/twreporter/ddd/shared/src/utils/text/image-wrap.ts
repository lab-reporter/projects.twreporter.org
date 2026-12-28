export type Interval = [number, number]

const ALPHA_THRESHOLD = 32
const rgbaChannels = 4
const alphaIndex = rgbaChannels - 1

export function sampleImage(image: HTMLImageElement) {
  const canvas = document.createElement('canvas')
  const sampleWidth = 480
  const sampleHeight = Math.max(
    1,
    Math.round((image.naturalHeight / image.naturalWidth) * sampleWidth),
  )
  canvas.width = sampleWidth
  canvas.height = sampleHeight
  const context = canvas.getContext('2d', { willReadFrequently: true })
  let pixels: Uint8ClampedArray | undefined
  if (context) {
    try {
      context.drawImage(image, 0, 0, sampleWidth, sampleHeight)
      const { data } = context.getImageData(0, 0, sampleWidth, sampleHeight)
      // Opaque photos only need their dimensions.
      for (let i = alphaIndex; i < data.length; i += rgbaChannels) {
        if (data[i] <= ALPHA_THRESHOLD) {
          pixels = data
          break
        }
      }
    } catch {
      // Cross-origin images without pixel access still occupy their rectangle.
    }
  }
  return { pixels, sampleWidth, sampleHeight }
}

export type ImageMask = ReturnType<typeof sampleImage>

export function imageIntervals(
  { pixels, sampleWidth, sampleHeight }: ImageMask,
  { x, top, width }: { x: number; top: number; width: number },
  y: number,
  padding: number,
  lineHeight = 0,
): Interval[] {
  const scale = width / sampleWidth
  const first = Math.max(0, Math.floor((y - top) / scale))
  const last = Math.min(
    sampleHeight - 1,
    Math.floor((y + lineHeight - top) / scale),
  )
  if (first > last) return []
  if (!pixels) return [[x - padding, x + width + padding]]

  const intervals: Interval[] = []
  let start: number | undefined
  for (let column = 0; column < sampleWidth; column++) {
    let opaque = false
    for (let row = first; row <= last; row++) {
      const pixelStart = (row * sampleWidth + column) * rgbaChannels
      if (pixels[pixelStart + alphaIndex] > ALPHA_THRESHOLD) {
        opaque = true
        break
      }
    }
    if (opaque) start ??= column
    else if (start !== undefined) {
      intervals.push([
        x + start * scale - padding,
        x + column * scale + padding,
      ])
      start = undefined
    }
  }
  if (start !== undefined)
    intervals.push([x + start * scale - padding, x + width + padding])
  return intervals
}

export function subtractIntervals(
  width: number,
  intervals: Interval[],
  gap = 6,
): Interval[] {
  const merged = intervals
    .map(([start, end]): Interval => [Math.max(0, start), Math.min(width, end)])
    .filter(([start, end]) => end > start)
    .sort(([a], [b]) => a - b)
    .reduce<Interval[]>((result, interval) => {
      const previous = result.at(-1)
      if (previous && interval[0] <= previous[1] + gap) {
        previous[1] = Math.max(previous[1], interval[1])
      } else {
        result.push(interval)
      }
      return result
    }, [])

  const available: Interval[] = []
  let cursor = 0
  for (const [start, end] of merged) {
    if (start > cursor) available.push([cursor, start])
    cursor = Math.max(cursor, end)
  }
  if (cursor < width) available.push([cursor, width])
  return available
}
