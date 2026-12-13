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
