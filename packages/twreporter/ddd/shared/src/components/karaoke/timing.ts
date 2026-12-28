import type { Captions } from './types.ts'

export function cueProgress({ start, end }: Captions[number], time: number) {
  if (time <= start) return 0
  if (time >= end) return 1
  return (time - start) / (end - start)
}
