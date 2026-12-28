// Chart measurements are in pixels unless a different unit is specified.
export const chartLayout = {
  plotTopPadding: 10,
  xAxisHeight: 26,
  tickLabelGap: 8,
  estimatedCharWidth: 8,
  estimatedWideCharWidth: 14,
  baseFontSize: 14,
  labelLineHeightEm: 1.2,
  mobileTicksMaxWidth: 580,
} as const

export function estimateLabelWidth(label: string) {
  const wide = label.match(/[^\x00-\x7f]/g)?.length ?? 0
  return (
    (label.length - wide) * chartLayout.estimatedCharWidth +
    wide * chartLayout.estimatedWideCharWidth
  )
}
