// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { resetCatalogIndexCache } from '../data/catalogIndexCache'
import { resetPersonSummaryCache } from '../data/personSummary'
import { getCuratedSentences } from '../data/loadPeopleSummaries'
import { fetchPerson } from '../data/person'
import PersonHoverCard from './PersonHoverCard'

vi.mock('../data/loadPeopleSummaries', () => ({ getCuratedSentences: vi.fn(() => []) }))
vi.mock('../data/person', () => ({ fetchPerson: vi.fn() }))
const kernImage = { url: 'https://upload.wikimedia.org/wikipedia/commons/a/ab/K.jpg', author: 'A. Photog', license: 'CC BY 4.0', license_url: null, source_url: 'https://commons.wikimedia.org/wiki/File:K.jpg' }
beforeEach(() => {
  vi.mocked(getCuratedSentences).mockReturnValue([])
  vi.mocked(fetchPerson).mockResolvedValue({ image: kernImage } as never)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  resetPersonSummaryCache()
  resetCatalogIndexCache()
})

const index = { meta: {}, shows: [{ slug: 'show-boat', title: 'Show Boat', year: '1927', creators: ['Jerome Kern'] }] }
const wikidata = { entities: { Q1: { sitelinks: { enwiki: { title: 'Jerome Kern' } }, descriptions: { en: { value: 'American composer' } } } } }
const summary = {
  title: 'Jerome Kern',
  extract: 'Kern was a composer. He wrote Show Boat. Third.',
  thumbnail: { source: 'https://upload.wikimedia.org/k.jpg' },
  content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Jerome_Kern' } },
}

function stub(failing: boolean) {
  vi.stubGlobal('fetch', async (url: string) => {
    if (failing) throw new TypeError('offline')
    const body = url.includes('/catalog/index.json') ? index : url.includes('wikidata') ? wikidata : summary
    return { ok: true, status: 200, json: async () => body }
  })
}

const renderCard = (to = "/person/Q1/jerome-kern") =>
  render(<MemoryRouter><PersonHoverCard name="Jerome Kern" qid="Q1" to={to} /></MemoryRouter>)

// jsdom answers :focus-visible with false for every focus; these tests drive keyboard focus.
const realMatches = Element.prototype.matches
beforeEach(() => {
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, sel: string) {
    return sel === ':focus-visible' ? this === document.activeElement : realMatches.call(this, sel)
  })
})

describe('PersonHoverCard', () => {
  it('opens on keyboard focus with description, known-for and attribution; Escape closes', async () => {
    stub(false)
    renderCard()
    const link = screen.getByRole('link', { name: 'Jerome Kern' })
    expect(screen.queryByRole('group')).toBeNull()
    act(() => link.focus())
    expect(await screen.findByText('American composer')).toBeTruthy()
    expect(screen.getByText('Kern was a composer. He wrote Show Boat.')).toBeTruthy()
    expect(await screen.findByRole('link', { name: 'Show Boat' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Photo of Jerome Kern' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'CC BY-SA 4.0' })).toBeTruthy()
    expect(screen.getByText('From Wikipedia')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Full page' }).getAttribute('href')).toBe('/person/Q1/jerome-kern')
    expect(link.getAttribute('href')).toBe('/person/Q1/jerome-kern')
    fireEvent.keyDown(link, { key: 'Escape' })
    expect(screen.queryByRole('group')).toBeNull()
  })

  it('opens after a mouse pointer enters (delayed) and closes after it leaves; touch pointers do not', async () => {
    vi.useFakeTimers()
    try {
      stub(false)
      renderCard()
      const trigger = screen.getByRole('link', { name: 'Jerome Kern' })
      const wrapper = trigger.parentElement as HTMLElement
      // jsdom has no PointerEvent: React derives pointerenter/leave from pointerover/out and reads pointerType.
      const pointer = (type: string, pointerType: string) => {
        const ev = new MouseEvent(type, { bubbles: true })
        Object.defineProperty(ev, 'pointerType', { value: pointerType })
        fireEvent(wrapper, ev)
      }
      pointer('pointerover', 'touch')
      await act(() => vi.advanceTimersByTimeAsync(500))
      expect(screen.queryByRole('group')).toBeNull()
      pointer('pointerover', 'mouse')
      expect(screen.queryByRole('group')).toBeNull()
      await act(() => vi.advanceTimersByTimeAsync(200))
      expect(screen.getByRole('group', { name: 'About Jerome Kern' })).toBeTruthy()
      pointer('pointerout', 'mouse')
      await act(() => vi.advanceTimersByTimeAsync(300))
      expect(screen.queryByRole('group')).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('Escape closes and returns focus to the name without reopening', async () => {
    stub(false)
    renderCard()
    const link = screen.getByRole('link', { name: 'Jerome Kern' })
    act(() => link.focus())
    const close = await screen.findByRole('button', { name: 'Close' })
    close.focus()
    fireEvent.keyDown(close, { key: 'Escape' })
    expect(screen.queryByRole('group')).toBeNull()
    expect(document.activeElement).toBe(link)
  })

  it('opens on hover and closes on blur', async () => {
    stub(false)
    renderCard()
    const trigger = screen.getByRole('button', { name: 'About Jerome Kern' })
    fireEvent.click(trigger)
    expect(await screen.findByRole('group', { name: 'About Jerome Kern' })).toBeTruthy()
    fireEvent.blur(trigger, { relatedTarget: document.body })
    expect(screen.queryByRole('group')).toBeNull()
  })

  it('with a curated file shows its sentences with article-title source links, photo credit, and no Wikipedia extract', async () => {
    stub(false)
    vi.mocked(getCuratedSentences).mockReturnValue([{ text: 'Kern wrote Show Boat.', source: 'https://en.wikipedia.org/wiki/Jerome_Kern' }])
    renderCard()
    act(() => screen.getByRole('link', { name: 'Jerome Kern' }).focus())
    expect(await screen.findByText(/Kern wrote Show Boat\./)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Wikipedia: Jerome Kern' }).getAttribute('href')).toBe('https://en.wikipedia.org/wiki/Jerome_Kern')
    expect(await screen.findByRole('img', { name: 'Photo of Jerome Kern' })).toBeTruthy()
    expect(screen.getByText(/Photo by A\. Photog/)).toBeTruthy()
    expect(screen.queryByText('From Wikipedia')).toBeNull()
  })

  it('hides the photo and its credit together when the image fails to load', async () => {
    stub(false)
    renderCard()
    act(() => screen.getByRole('link', { name: 'Jerome Kern' }).focus())
    const img = await screen.findByRole('img', { name: 'Photo of Jerome Kern' })
    expect(screen.getByText(/Photo by A\. Photog/)).toBeTruthy()
    fireEvent.error(img)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.queryByText(/Photo by/)).toBeNull()
  })

  it('degrades to the name only when fetches fail, with no attribution', async () => {
    stub(true)
    vi.mocked(fetchPerson).mockResolvedValue(null)
    renderCard()
    act(() => screen.getByRole('link', { name: 'Jerome Kern' }).focus())
    const card = await screen.findByRole('group', { name: 'About Jerome Kern' })
    await vi.waitFor(() => expect(screen.queryByText('Loading…')).toBeNull())
    expect(card.textContent).toContain('Jerome Kern')
    expect(screen.queryByRole('link', { name: 'CC BY-SA 4.0' })).toBeNull()
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText('Summary unavailable. See the full page.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Full page' })).toBeTruthy()
  })
})
