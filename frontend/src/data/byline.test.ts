import { describe, expect, it } from 'vitest'
import { creatorsByline } from './byline'

describe('creatorsByline', () => {
  it('merges same-role credits into "by A and B"', () => {
    const creators = [
      { name: 'Claude-Michel Schönberg', role: 'music' },
      { name: 'Alain Boublil', role: 'original French lyrics' },
      { name: 'Jean-Marc Natel', role: 'original French lyrics' },
      { name: 'Herbert Kretzmer', role: 'English lyrics' },
    ]
    expect(creatorsByline(creators)).toBe(
      'Music by Claude-Michel Schönberg · Original French lyrics by Alain Boublil and Jean-Marc Natel · English lyrics by Herbert Kretzmer',
    )
  })
  it('uses commas then "and" for three, and returns undefined for none', () => {
    const three = ['A', 'B', 'C'].map(name => ({ name, role: 'book' }))
    expect(creatorsByline(three)).toBe('Book by A, B and C')
    expect(creatorsByline([])).toBeUndefined()
  })
  it('drops a fourth role', () => {
    const four = ['music', 'lyrics', 'book', 'additional material'].map((role, i) => ({ name: `P${i}`, role }))
    expect(creatorsByline(four)).toBe('Music by P0 · Lyrics by P1 · Book by P2')
  })
})
