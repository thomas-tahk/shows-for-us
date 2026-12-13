import type { CreditRole, PersonCredit } from './person'

export const ROLE_ORDER: CreditRole[] = ['composer', 'lyricist', 'librettist', 'cast']
const ROLE_LABEL: Record<CreditRole, string> = { composer: 'Composer', lyricist: 'Lyricist', librettist: 'Librettist', cast: 'Performer' }

/** "Composer · Lyricist · Performer": the distinct roles across all credits, in a fixed order. */
export function rolesLine(credits: PersonCredit[]): string | undefined {
  const present = ROLE_ORDER.filter(r => credits.some(c => c.role === r))
  return present.length > 0 ? present.map(r => ROLE_LABEL[r]).join(' · ') : undefined
}
