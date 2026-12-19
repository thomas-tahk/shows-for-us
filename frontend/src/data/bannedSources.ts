// Domains that are link-only (data-sources.md): never cite them as a source for curated text.
export const BANNED_SOURCE_DOMAINS = ['ibdb.com', 'playbill.com', 'broadwayworld.com'] as const

/** Fails closed: a URL that does not parse counts as banned. */
export function isBannedSource(url: string): boolean {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase().replace(/\.$/, '')
  } catch {
    return true
  }
  return BANNED_SOURCE_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))
}
