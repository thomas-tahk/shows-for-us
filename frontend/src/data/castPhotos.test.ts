import { describe, expect, it } from 'vitest'
import { initialsOf, qidByName } from './castPhotos'
import type { PeopleIndex } from './person'

describe('initialsOf', () => {
  it('uses first and last name', () => expect(initialsOf('Renée Elise Goldsberry')).toBe('RG'))
  it('skips Jr.', () => expect(initialsOf('Leslie Odom Jr.')).toBe('LO'))
  it('handles one name', () => expect(initialsOf('Cher')).toBe('C'))
})

describe('qidByName', () => {
  const index = { meta: {}, people: { Q1: { name: 'Lin-Manuel Miranda' } } } as unknown as PeopleIndex
  it('matches case-insensitively', () => expect(qidByName(index, ' lin-manuel miranda ')).toBe('Q1'))
  it('returns undefined on a miss', () => expect(qidByName(index, 'Nobody')).toBeUndefined())
})
