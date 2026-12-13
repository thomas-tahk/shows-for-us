import { describe, expect, it } from 'vitest'
import { commonsThumbUrl, personPath } from './personPath'

describe('personPath', () => {
  it('builds /person/<qid>/<slug>', () => {
    expect(personPath('Q1', 'Lin-Manuel Miranda')).toBe('/person/Q1/lin-manuel-miranda')
    expect(personPath('Q1', 'Zoë Wanamaker')).toBe('/person/Q1/zoe-wanamaker')
    expect(personPath('Q1', '!!!')).toBe('/person/Q1')
  })
})

describe('commonsThumbUrl', () => {
  const orig = 'https://upload.wikimedia.org/wikipedia/commons/a/a7/Foo_%28x%29.jpg?utm_source=c'
  it('asks for a 400px thumbnail', () => {
    expect(commonsThumbUrl(orig)).toBe('https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Foo_%28x%29.jpg/400px-Foo_%28x%29.jpg')
  })
  it('renders svg as png and refuses unknown URLs', () => {
    expect(commonsThumbUrl('https://upload.wikimedia.org/wikipedia/commons/a/a7/F.svg')).toMatch(/400px-F\.svg\.png$/)
    expect(commonsThumbUrl('https://example.com/a.jpg')).toBeNull()
  })
})
