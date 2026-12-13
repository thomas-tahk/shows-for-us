// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { getCuratedSentences } from '../data/loadPeopleSummaries'
import { rolesLine } from '../data/personRoles'
import { PersonBody, Summary } from './PersonPage'

vi.mock('../data/loadPeopleSummaries', () => ({ getCuratedSentences: vi.fn() }))
const mocked = vi.mocked(getCuratedSentences)

beforeAll(() => {
  window.matchMedia = (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('About section', () => {
  it('shows each sentence with a numbered source link', () => {
    mocked.mockReturnValue([
      { text: 'He wrote Hamilton.', source: 'https://example.org/a' },
      { text: 'He wrote In the Heights.', source: 'https://example.org/b' },
    ])
    render(<Summary qid="Q1" />)
    const about = screen.getByRole('region', { name: 'About' })
    expect(about.textContent).toContain('He wrote Hamilton.')
    expect(about.textContent).toContain('He wrote In the Heights.')
    expect(within(about).getByRole('link', { name: 'Source 1' }).getAttribute('href')).toBe('https://example.org/a')
    expect(within(about).getByRole('link', { name: 'Source 2' }).getAttribute('href')).toBe('https://example.org/b')
  })

  it('is absent when there are no sentences', () => {
    mocked.mockReturnValue([])
    render(<Summary qid="Q1" />)
    expect(screen.queryByRole('region', { name: 'About' })).toBeNull()
  })
})

describe('rolesLine', () => {
  it('lists distinct roles in a fixed order', () => {
    const c = (role: 'cast' | 'composer' | 'lyricist') => ({ slug: 'x', role })
    expect(rolesLine([c('cast'), c('lyricist'), c('composer'), c('cast')])).toBe('Composer · Lyricist · Performer')
    expect(rolesLine([])).toBeUndefined()
  })
})

describe('PersonBody', () => {
  it('shows initials when there is no photo', () => {
    mocked.mockReturnValue([])
    const person = { qid: 'Q1', name: 'Ada Byron', enwiki: null, description: null, image: null, wikidata_url: 'https://w/Q1', wikipedia_url: null, has_entity: true, credits: [] }
    render(<MemoryRouter><PersonBody person={person} /></MemoryRouter>)
    expect(screen.getByText('AB')).toBeTruthy()
  })
})
