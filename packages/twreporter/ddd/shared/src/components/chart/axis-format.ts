import { useMobileTicks } from '../../utils/graphic/scales.ts'
import { createNumberFormatter } from '../../utils/text/format.ts'
import type { ChineseNumberMode } from './config.ts'

const chineseNumberThreshold = 10_000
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
  return (value: number) =>
    enabled && Math.abs(value) >= chineseNumberThreshold
      ? formatChineseNumber(value) + suffix
      : format(value)
}
