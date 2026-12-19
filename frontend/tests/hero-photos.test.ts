import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'
import { parseImage } from '../scripts/pull-lib.ts'
import type { ShowsFile } from '../src/data/show.ts'

// Fixtures are real Commons imageinfo responses (prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=1920), recorded 2026-12-13 with iiurlwidth=1920
// for each file named by a write-up's `hero_file`. Re-record with the query in pull-lib.ts if a file changes.
const FREE = /^(CC BY(-SA)? \d\.\d( [A-Za-z]+)?|CC0( 1\.0)?|Public domain)$/

const shows = (JSON.parse(readFileSync('data/shows.json', 'utf8')) as ShowsFile).shows

const withHero = readdirSync('content/shows')
  .filter((f) => f.endsWith('.yaml'))
  .map((f) => {
    const y = load(readFileSync(`content/shows/${f}`, 'utf8')) as { slug: string; hero_file?: string }
    return { slug: y.slug, file: y.hero_file }
  })
  .filter((x): x is { slug: string; file: string } => !!x.file)

describe('hero_file overrides', () => {
  it('exist for the shows with a better photo than the Wikidata image', () => {
    expect(withHero.map((x) => x.slug).sort()).toEqual([
      'hadestown', 'jersey-boys', 'kinky-boots', 'les-miserables', 'next-to-normal', 'rent', 'the-phantom-of-the-opera',
    ])
  })

  it.each(withHero)('$slug: $file resolves on Commons with a free licence and an author', ({ slug, file }) => {
    const path = `fixtures/commons/${slug}.hero.imageinfo.json`
    expect(existsSync(path)).toBe(true)
    const res = JSON.parse(readFileSync(path, 'utf8'))
    expect(res.query.pages[0].title).toBe(`File:${file}`)
    const img = parseImage(file, res)
    expect(img).not.toBeNull()
    // A 1920px thumbnail; Commons returns the original when it is already that small.
    expect(img!.url).toMatch(/^https:\/\/(thumb\.wikimedia\.org\/wikipedia\/commons\/thumb\/.*\/1920px-|upload\.wikimedia\.org\/wikipedia\/commons\/)/)
    expect(img!.source_url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
    expect(img!.license).toMatch(FREE)
    expect(img!.author).not.toBe('unknown')
  })

  it.each(withHero)('$slug: data/shows.json carries exactly what the pull would store', ({ slug, file }) => {
    const res = JSON.parse(readFileSync(`fixtures/commons/${slug}.hero.imageinfo.json`, 'utf8'))
    expect(shows.find((s) => s.slug === slug)?.image).toEqual(parseImage(file, res))
  })
})
