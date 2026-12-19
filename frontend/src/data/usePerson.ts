import { useCallback, useEffect, useState } from 'react'
import { fetchPerson, type Person } from './person'

export type PersonState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ok'; person: Person }

export function usePerson(qid: string): { state: PersonState; retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const key = `${qid}#${attempt}`
  const [result, setResult] = useState<{ key: string; state: PersonState }>({ key, state: { status: 'loading' } })

  useEffect(() => {
    const ctrl = new AbortController()
    fetchPerson(qid, ctrl.signal)
      .then(person => setResult({ key, state: person ? { status: 'ok', person } : { status: 'missing' } }))
      .catch(() => {
        if (!ctrl.signal.aborted) setResult({ key, state: { status: 'error' } })
      })
    return () => ctrl.abort()
  }, [qid, key])

  const retry = useCallback(() => setAttempt(a => a + 1), [])
  return { state: result.key === key ? result.state : { status: 'loading' }, retry }
}
