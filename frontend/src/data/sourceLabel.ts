/** A readable name for a source URL: "Wikipedia: Hamilton (musical)", else the host without "www.". */
export function sourceLabel(url: string): string {
  let u: URL
  try {
    u = new URL(url)
  } catch {
    return url
  }
  const host = u.hostname.replace(/^www\./, '')
  const wiki = /^en\.wikipedia\.org$/.test(host) && /^\/wiki\/([^/]+)$/.exec(u.pathname)
  if (!wiki) return host
  try {
    return `Wikipedia: ${decodeURIComponent(wiki[1]).replace(/_/g, ' ')}`
  } catch {
    return host
  }
}
