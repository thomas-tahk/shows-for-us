/** "Lin-Manuel Miranda" -> "lin-manuel-miranda". Cosmetic: the Q-id alone identifies a person. */
export function personSlug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function personPath(qid: string, name: string): string {
  const slug = personSlug(name)
  return slug ? `/person/${qid}/${slug}` : `/person/${qid}`
}

const THUMB_WIDTH = 400
const RASTER = /\.(jpe?g|png|gif|webp)$/i

/**
 * A ~400px Commons thumbnail URL for an original upload.wikimedia.org file URL, so the page
 * never downloads a multi-megabyte original. Null when the URL isn't a plain original.
 */
export function commonsThumbUrl(originalUrl: string): string | null {
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/([^/?#]+)/.exec(originalUrl)
  if (!m) return null
  const [, base, hash, file] = m
  const suffix = RASTER.test(file) ? '' : /\.svg$/i.test(file) ? '.png' : null
  if (suffix === null) return null
  return `${base}/thumb/${hash}/${file}/${THUMB_WIDTH}px-${file}${suffix}`
}
