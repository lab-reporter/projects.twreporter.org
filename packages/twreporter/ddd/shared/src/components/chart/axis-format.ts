import { useMobileTicks } from '../../utils/graphic/scales.ts'
import { createNumberFormatter } from '../../utils/text/format.ts'
import type { ChineseNumberMode } from './config.ts'

const formatChineseNumber = createNumberFormatter({
  notation: 'compact',
  useGrouping: false,
  maximumSignificantDigits: 15,
}).format

export function axisFormat(
  format: (value: number) => string,
  {
    useChineseNumber,
    width,
    suffix = '',
  }: { useChineseNumber: ChineseNumberMode; width: number; suffix?: string },
) {
  const enabled =
    useChineseNumber === 'always' ||
    (useChineseNumber === 'mobile' && useMobileTicks(width))
  return (value: number) => {
    const size = Math.abs(value)
    if (!enabled || size < 1_000) return format(value)
    // Intl has no 千 unit for zh-TW.
    return size < 10_000
      ? `${formatChineseNumber(value / 1_000)}千${suffix}`
      : formatChineseNumber(value) + suffix
  }
}
