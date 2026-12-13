const sentenceCase = (s: string) => `${s.charAt(0).toUpperCase()}${s.slice(1)}`

function joinNames(names: string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** "Music by A · Original French lyrics by B and C": credits sharing a role merge, in first-seen order. */
export function creatorsByline(creators: { name: string; role: string }[]): string | undefined {
  const byRole = new Map<string, string[]>()
  for (const { name, role } of creators) byRole.set(role, [...(byRole.get(role) ?? []), name])
  const parts = [...byRole].slice(0, 3).map(([role, names]) => `${sentenceCase(role)} by ${joinNames(names)}`)
  return parts.length > 0 ? parts.join(' · ') : undefined
}
