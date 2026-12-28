export function isInlineCsv(src: string) {
  return /[\r\n]/.test(src) || (src.includes(',') && !/^[^,]*[:/?#]/.test(src))
}

export function isInlineJson(config: string) {
  return /^\s*(?:\{|\[)/.test(config)
}
