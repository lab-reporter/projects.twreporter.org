import { configSchema, type GraphicConfig, type IllustrationSpec } from './config'
import { createElement } from './lib/dom'
import {
  imageIntervals,
  sampleImage,
  type ImageMask,
} from '@lab-reporter/ddd-shared/utils/text/image-wrap.ts'
import {
  getBreakpoint,
  resolveResponsiveValue,
} from '@lab-reporter/ddd-shared/utils/browser/media-query.ts'

const IMAGE_PADDING = 20
const EDITOR_Z_INDEX = '2147483647'
const WEBM_TYPE = 'video/webm; codecs="vp9"'
export const EDITOR_MODE =
  location.hash === '#editor' ||
  new URLSearchParams(location.search).has('edit')
export const INITIAL_BREAKPOINT = getBreakpoint(window.innerWidth)
const IOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const USE_WEBM =
  !IOS && createElement('video').canPlayType(WEBM_TYPE) !== ''

export type IndexedSpec = Pick<IllustrationSpec, 'src' | 'anchor'> &
  IllustrationSpec['desktop'] & {
    index: number
  }

export type IllustrationMask = IndexedSpec &
  ImageMask & {
    video: boolean
  }

export let config = configSchema.parse({})
export const configChanges = new EventTarget()

export function getIllustrations(): IndexedSpec[] {
  return config.illustrations.map((spec, index) => {
    const source = resolveResponsiveValue(spec, INITIAL_BREAKPOINT)
    return {
      src: spec.src,
      anchor: spec.anchor,
      ...source,
      index,
    }
  })
}

export function setConfig(value: GraphicConfig): void {
  config = value
}

function loadImage(src: string, cors = true): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    if (cors) image.crossOrigin = 'anonymous'
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

function staticImageSrc(src: string): string {
  return src.replace('/vid/', '/img/').replace(/\.webm$/, '.png')
}

export async function createMask(spec: IndexedSpec): Promise<IllustrationMask> {
  const animated = spec.src.endsWith('.webm')
  const maskSrc = animated ? staticImageSrc(spec.src) : spec.src
  const source = await loadImage(maskSrc).catch(() => loadImage(maskSrc, false))
  return {
    ...spec,
    ...sampleImage(source),
    src: animated && !USE_WEBM ? maskSrc : spec.src,
    video: animated && USE_WEBM,
  }
}

export function blockedIntervals(
  mask: IllustrationMask,
  y: number,
  scale: number,
  top = mask.top * scale,
): [number, number][] {
  const width = mask.width * scale
  const padding = resolveResponsiveValue(
    { mobile: IMAGE_PADDING, desktop: IMAGE_PADDING * scale },
    INITIAL_BREAKPOINT,
  )
  return imageIntervals(mask, { x: mask.x * scale, top, width }, y, padding)
}

async function copyConfigToClipboard(): Promise<void> {
  try {
    await navigator.clipboard.writeText(JSON.stringify(config, null, 2))
    console.info(
      `[kodokushi editor] Updated layout for ${INITIAL_BREAKPOINT} copied to clipboard.`,
      config,
    )
  } catch (error) {
    console.error(
      '[kodokushi editor] Could not copy layout to clipboard.',
      error,
    )
  }
}

function enableEditor(
  element: HTMLElement,
  mask: IllustrationMask,
  scale: number,
  repaint: () => void,
): void {
  element.title = 'Drag to move; Shift-drag to resize'
  Object.assign(element.style, {
    pointerEvents: 'auto',
    cursor: 'move',
    outline: '1px dashed #e60000',
    zIndex: EDITOR_Z_INDEX,
  })
  element.addEventListener('pointerdown', (event) => {
    event.preventDefault()
    const start = {
      clientX: event.clientX,
      clientY: event.clientY,
      x: mask.x,
      top: mask.top,
      width: mask.width,
    }
    const resize = event.shiftKey
    const move = (next: PointerEvent) => {
      const dx = (next.clientX - start.clientX) / scale
      const dy = (next.clientY - start.clientY) / scale
      if (resize) mask.width = Math.max(50, Math.round(start.width + dx))
      else {
        mask.x = Math.round(start.x + dx)
        mask.top = Math.round(start.top + dy)
      }
      config.illustrations[mask.index][INITIAL_BREAKPOINT] = {
        x: mask.x,
        top: mask.top,
        width: mask.width,
      }
      repaint()
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      configChanges.dispatchEvent(new Event('change'))
      if (location.hash === '#editor') void copyConfigToClipboard()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
  })
}

export function createMediaElement(
  mask: IllustrationMask,
  scale: number,
  repaint: () => void,
  top = mask.top * scale,
): HTMLElement {
  const style = {
    position: 'absolute',
    left: `${mask.x * scale}px`,
    top: `${top}px`,
    width: `${mask.width * scale}px`,
    height: 'auto',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>
  const element = mask.video
    ? createElement('video', {
        src: mask.src,
        poster: staticImageSrc(mask.src),
        autoplay: true,
        loop: true,
        muted: true,
        playsInline: true,
        style,
      })
    : createElement('img', { src: mask.src, style })

  if (EDITOR_MODE) enableEditor(element, mask, scale, repaint)
  return element
}
