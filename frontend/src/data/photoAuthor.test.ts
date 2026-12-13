import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { displayAuthor } from './photoAuthor'

describe('displayAuthor', () => {
  it('keeps a plain name', () => expect(displayAuthor('Philafrenzy')).toBe('Philafrenzy'))
  it('never returns a bare URL', () => {
    expect(displayAuthor('http://auditionresource.wordpress.com/2012/09/03/x/')).toBe('Unknown author')
    expect(displayAuthor('https://www.flickr.com/photos/greg2600/')).toBe('Unknown author')
    expect(displayAuthor('www.example.org/a')).toBe('Unknown author')
  })
  it('drops the URL but keeps the name beside it', () => {
    expect(displayAuthor('https://www.flickr.com/people/51458030@N08 digboston, Nina Corcoran')).toBe('digboston, Nina Corcoran')
  })

  it('no author in the shipped data renders as, or with, a URL', () => {
    const root = join(__dirname, '../..')
    const files = [join(root, 'data/shows.json'), ...readdirSync(join(root, 'public/people')).map(f => join(root, 'public/people', f))]
    const authors = files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/"author": "((?:[^"\\]|\\.)*)"/g)].map(m => m[1]))
    expect(authors.length).toBeGreaterThan(0)
    expect(authors.filter(a => /https?:\/\/|www\./i.test(displayAuthor(a)))).toEqual([])
  })
})
