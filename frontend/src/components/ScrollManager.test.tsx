// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import ScrollManager from './ScrollManager'

afterEach(cleanup)

function Back() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>back</button>
}

function setup() {
  const scrollTo = vi.fn((_x: number, y: number) => { Object.defineProperty(window, 'scrollY', { value: y, configurable: true }) })
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  const view = render(
    <MemoryRouter initialEntries={['/a']}>
      <ScrollManager />
      <Link to="/b">go</Link>
      <Back />
      <Routes><Route path="*" element={null} /></Routes>
    </MemoryRouter>,
  )
  return { scrollTo, view }
}

describe('ScrollManager', () => {
  it('scrolls to the top on a new navigation, and restores the old position on back', () => {
    const { scrollTo, view } = setup()
    Object.defineProperty(window, 'scrollY', { value: 900, configurable: true })
    window.dispatchEvent(new Event('scroll'))
    scrollTo.mockClear()
    act(() => view.getByText('go').click())
    expect(scrollTo).toHaveBeenLastCalledWith(0, 0)
    act(() => view.getByText('back').click())
    expect(scrollTo).toHaveBeenLastCalledWith(0, 900)
  })
})
