function originalUrl(href: string) {
  const prefix = `${window.location.origin}/preview-proxy/`
  if (!href.startsWith(prefix)) return

  const target = href.slice(prefix.length)
  if (/^(?:[\w-]+\.)+twreporter\.org\//.test(target)) return `https://${target}`
}

// Stories can pass relative paths or URLs already resolved against the CMS iframe.
export function publicUrl(value: string, base = document.baseURI) {
  const resolved = new URL(value, base).href
  const original = originalUrl(resolved)
  if (original) return original

  const publicBase = originalUrl(base)
  return publicBase ? new URL(value, publicBase).href : resolved
}
