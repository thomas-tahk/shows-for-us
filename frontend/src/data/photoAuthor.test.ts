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

  it('cleans the junk the URL strip leaves behind', () => {
    expect(displayAuthor('Dani Charles Silverscreen Media Inc. (https://silverscreen.in)')).toBe('Dani Charles Silverscreen Media Inc.')
    expect(displayAuthor('Nick Stepowyj at https://www.flickr.com/people/1@N00')).toBe('Nick Stepowyj')
    expect(displayAuthor('John Mathew Smith & www.celebrity-photos.com')).toBe('John Mathew Smith')
    expect(displayAuthor('Photo courtesy of Bill Lanphier, https://x.org/a')).toBe('Photo courtesy of Bill Lanphier')
    expect(displayAuthor('Foo Archived source: https://x.org/a')).toBe('Foo Archived source')
    expect(displayAuthor('PHOTO BY MATTHEW BECKER - - matt@example.com')).toBe('PHOTO BY MATTHEW BECKER')
    expect(displayAuthor('Name ( )')).toBe('Name')
  })
  it('treats a lone dotted token as a URL and strips emails', () => {
    expect(displayAuthor('michaelnugent.com')).toBe('Unknown author')
    expect(displayAuthor('a@b.org')).toBe('Unknown author')
  })
  it('maps the stored "unknown" to the one fallback label', () => {
    expect(displayAuthor('unknown')).toBe('Unknown author')
    expect(displayAuthor('')).toBe('Unknown author')
  })

  it('no author in the shipped data renders as, or with, a URL, domain, email or dangling connector', () => {
    const root = join(__dirname, '../..')
    const files = [join(root, 'data/shows.json'), ...readdirSync(join(root, 'public/people')).map(f => join(root, 'public/people', f))]
    const authors = files.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/"author": "((?:[^"\\]|\\.)*)"/g)].map(m => m[1]))
    expect(authors.length).toBeGreaterThan(0)
    const shown = authors.map(displayAuthor)
    const DOMAIN = /(^|\s)[\w-]+(\.[\w-]+)*\.(com|org|net|edu|gov|io|co|uk|in|de|fr)(\/\S*)?(\s|$)/i
    const bad = shown.filter(a => /https?:\/\/|www\.|@/i.test(a) || DOMAIN.test(a) || /[\s,:;&(\-\u2013\u2014]$|\sat$/i.test(a) || /\(\s*\)/.test(a))
    expect([...new Set(bad)]).toEqual([])
  })
})
