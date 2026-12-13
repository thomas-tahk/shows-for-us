import { describe, expect, it } from 'vitest'
import { sourceLabel } from './sourceLabel'

describe('sourceLabel', () => {
  it('names Wikipedia articles by title', () => {
    expect(sourceLabel('https://en.wikipedia.org/wiki/Hamilton_(musical)')).toBe('Wikipedia: Hamilton (musical)')
    expect(sourceLabel('https://en.wikipedia.org/wiki/Zo%C3%AB_Wanamaker')).toBe('Wikipedia: Zoë Wanamaker')
  })
  it('falls back to the host', () => {
    expect(sourceLabel('https://www.nytimes.com/2015/a/b.html')).toBe('nytimes.com')
    expect(sourceLabel('nonsense')).toBe('nonsense')
  })
})
