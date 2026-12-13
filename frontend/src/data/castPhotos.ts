// Headshots for the cast list. The write-up names actors without a Wikidata id, so match by exact name
// (case-insensitive) against the people index; any failure or miss means no photo (initials show instead).
import { PEOPLE_INDEX_URL, fetchPerson, type PeopleIndex } from './person'

export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter(w => /^\p{L}/u.test(w) && !/^(jr|sr)\.?$/i.test(w))
  const letters = [words[0], words.length > 1 ? words[words.length - 1] : undefined].filter(Boolean) as string[]
  return letters.map(w => Array.from(w)[0].toUpperCase()).join('')
}

export function qidByName(index: PeopleIndex, name: string): string | undefined {
  const wanted = name.trim().toLowerCase()
  return Object.entries(index.people).find(([, p]) => p.name.trim().toLowerCase() === wanted)?.[0]
}

/** name -> headshot URL, for the names that have one. Never rejects. */
export async function loadCastPhotos(names: string[], signal?: AbortSignal): Promise<Record<string, string>> {
  try {
    const res = await fetch(PEOPLE_INDEX_URL, { signal })
    if (!res.ok || res.headers.get('content-type')?.includes('text/html')) return {}
    const index = (await res.json()) as PeopleIndex
    const out: Record<string, string> = {}
    await Promise.all(
      names.map(async name => {
        const qid = qidByName(index, name)
        const person = qid ? await fetchPerson(qid, signal).catch(() => null) : null
        if (person?.image) out[name] = person.image.url
      }),
    )
    return out
  } catch {
    return {}
  }
}
