// Headshots for the cast list. data/cast-qids.json maps show slug -> actor name -> Wikidata Q-id
// (names in cast-unresolved.json are absent, so they get initials, never a namesake's photo).
import castQids from '../../data/cast-qids.json'
import { fetchPerson } from './person'
import { displayAuthor } from './photoAuthor'
import type { ShowImage } from './show'

const QIDS = castQids as Record<string, Record<string, string>>

export interface CastPhoto {
  /** ~112px thumbnail for the 56px circle. */
  thumbUrl: string
  /** Credit line parts from Commons. */
  author: string
  license: string
  licenseUrl: string | null
  sourceUrl: string
}

export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter(w => /^\p{L}/u.test(w) && !/^(jr|sr)\.?$/i.test(w))
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : undefined].filter(Boolean) as string[]
  return letters.map(w => Array.from(w)[0].toUpperCase()).join('')
}

/** Thumbnail widths upload.wikimedia.org serves; any other width gets HTTP 400 and the image never paints. */
const WIKIMEDIA_WIDTHS = [20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920]

/** upload.wikimedia.org/wikipedia/commons/a/ab/F.jpg (or an existing .../thumb/a/ab/F.jpg/NNNpx-F.jpg) -> .../commons/thumb/a/ab/F.jpg/120px-F.jpg (svg: .../F.svg/120px-F.svg.png), width snapped up to a served size; anything else is kept as is. */
export function thumbUrl(url: string, width = 112): string {
  const m = /^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/(?:thumb\/)?([0-9a-f]\/[0-9a-f]{2}\/([^/?]+))(?:\/\d+px-[^/?]+)?(?:\?.*)?$/.exec(url)
  if (!m) return url
  const served = WIKIMEDIA_WIDTHS.find(w => w >= width) ?? WIKIMEDIA_WIDTHS[WIKIMEDIA_WIDTHS.length - 1]
  return `${m[1]}/thumb/${m[2]}/${served}px-${m[3]}${/\.svg$/i.test(m[3]) ? '.png' : ''}`
}

/** The Wikidata Q-id resolved for a cast member of a show, if any. */
export const castQid = (slug: string, name: string): string | undefined => QIDS[slug]?.[name]

export const toCastPhoto = (image: ShowImage): CastPhoto => ({
  thumbUrl: thumbUrl(image.url),
  author: displayAuthor(image.author),
  license: image.license,
  licenseUrl: image.license_url,
  sourceUrl: image.source_url,
})

/** name -> photo for the cast of `slug` who have a resolved Q-id and a Commons image. Never rejects. */
export async function loadCastPhotos(slug: string, names: string[], signal?: AbortSignal): Promise<Record<string, CastPhoto>> {
  const out: Record<string, CastPhoto> = {}
  await Promise.all(
    names.map(async name => {
      const qid = castQid(slug, name)
      if (!qid) return
      try {
        const person = await fetchPerson(qid, signal)
        if (person?.image) out[name] = toCastPhoto(person.image)
      } catch {
        // no photo: initials show
      }
    }),
  )
  return out
}
