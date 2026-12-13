const FALLBACK = 'Unknown author'
const URL_TOKEN = /(?:https?:\/\/|www\.)\S*/gi
const EMAIL = /\S+@\S+\.\S+/g
const EMPTY_BRACKETS = /\(\s*\)/g
const DANGLING_END = /(?:[\s,:;&(\-–—]+|\sat)$/i
const LONE_DOMAIN = /^[\w-]+(\.[\w-]+)+$/

/**
 * Commons' Artist field sometimes holds a URL, a domain or an email. Never show those as a name:
 * strip them and the connectors they leave behind; if nothing is left, "Unknown author"
 * (the source link stays on the credit). The pull's stored "unknown" maps to the same label.
 */
export function displayAuthor(author: string): string {
  let name = author.replace(URL_TOKEN, ' ').replace(EMAIL, ' ').replace(EMPTY_BRACKETS, ' ').replace(/\s+/g, ' ').trim()
  while (DANGLING_END.test(name)) name = name.replace(DANGLING_END, '').trim()
  if (!name || name.toLowerCase() === 'unknown' || LONE_DOMAIN.test(name)) return FALLBACK
  return name
}
