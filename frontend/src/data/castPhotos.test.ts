import { afterEach, describe, expect, it, vi } from 'vitest'
import { initialsOf, loadCastPhotos, thumbUrl } from './castPhotos'

afterEach(() => vi.unstubAllGlobals())

describe('initialsOf', () => {
  it('uses first and last name', () => expect(initialsOf('Renée Elise Goldsberry')).toBe('RG'))
  it('skips Jr.', () => expect(initialsOf('Leslie Odom Jr.')).toBe('LO'))
  it('handles one name', () => expect(initialsOf('Cher')).toBe('C'))
})

describe('thumbUrl', () => {
  it('builds the standard /thumb/ path and drops the query', () =>
    expect(thumbUrl('https://upload.wikimedia.org/wikipedia/commons/a/a7/Foo_%28x%29.jpg?utm_source=c')).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/Foo_%28x%29.jpg/120px-Foo_%28x%29.jpg',
    ))
  it('renders svg as png', () =>
    expect(thumbUrl('https://upload.wikimedia.org/wikipedia/commons/a/a7/F.svg', 400)).toMatch(/\/500px-F\.svg\.png$/))
  it('snaps every width up to a size Wikimedia serves (others 400)', () =>
    expect([112, 120, 160, 251, 2000].map(w => /\/(\d+)px-/.exec(thumbUrl('https://upload.wikimedia.org/wikipedia/commons/a/a7/F.jpg', w))?.[1])).toEqual(['120', '120', '250', '330', '1920']))
  it('resizes an existing thumbnail URL', () =>
    expect(thumbUrl('https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/F.jpg/1920px-F.jpg?utm_source=c', 960)).toBe(
      'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a7/F.jpg/960px-F.jpg',
    ))
  it('leaves other URLs alone', () => expect(thumbUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg'))
})

describe('loadCastPhotos', () => {
  it('returns {} when the fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    expect(await loadCastPhotos('hamilton', ['Daveed Diggs'])).toEqual({})
  })
  it('returns {} for a name with no resolved Q-id, without fetching', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    expect(await loadCastPhotos('hamilton', ['Nobody Atall'])).toEqual({})
    expect(f).not.toHaveBeenCalled()
  })
})
