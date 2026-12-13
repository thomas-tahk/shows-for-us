// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import History from './History'

afterEach(cleanup)

const chapters = [
  { chapter: 'The story', text: 'Plain text.', source: 'https://en.wikipedia.org/wiki/Hamilton_(musical)' },
  { chapter: 'Awards', years: '2016', text: 'Won things.', source: 'https://en.wikipedia.org/wiki/Hamilton_(musical)' },
]

describe('History', () => {
  it('renders one block per chapter with a plain heading', () => {
    render(<History paragraphs={chapters} />)
    expect(screen.getByRole('heading', { level: 3, name: 'The story' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 3, name: 'Awards' })).toBeTruthy()
  })

  it('shows the years line only when the chapter has years, and never act/prologue labels', () => {
    const { container } = render(<History paragraphs={chapters} />)
    expect(screen.getByText('2016')).toBeTruthy()
    expect(container.querySelectorAll('[data-testid="chapter-years"]')).toHaveLength(1)
    expect(container.textContent).not.toMatch(/\b(Act|Prologue|Chapter)\b/)
  })

  it('shows one source link at the bottom when every chapter shares a source', () => {
    render(<History paragraphs={chapters} />)
    expect(screen.getAllByRole('link', { name: /Wikipedia/ })).toHaveLength(1)
  })

  it('keeps a link per chapter when the sources differ', () => {
    render(<History paragraphs={[chapters[0], { ...chapters[1], source: 'https://example.org/other' }]} />)
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })
})
