import { describe, expect, it } from 'vitest'
import { personPath } from './personPath'

describe('personPath', () => {
  it('builds /person/<qid>/<slug>', () => {
    expect(personPath('Q1', 'Lin-Manuel Miranda')).toBe('/person/Q1/lin-manuel-miranda')
    expect(personPath('Q1', 'Zoë Wanamaker')).toBe('/person/Q1/zoe-wanamaker')
    expect(personPath('Q1', '!!!')).toBe('/person/Q1')
  })
})
