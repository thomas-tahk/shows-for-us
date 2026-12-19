import { describe, expect, it } from 'vitest'
import { rolesLine } from './personRoles'

describe('rolesLine', () => {
  it('lists distinct roles in a fixed order', () => {
    const c = (role: 'cast' | 'composer' | 'lyricist') => ({ slug: 'x', role })
    expect(rolesLine([c('cast'), c('lyricist'), c('composer'), c('cast')])).toBe('Composer · Lyricist · Performer')
    expect(rolesLine([])).toBeUndefined()
  })
})
