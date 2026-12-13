import { handleBatchEvents, handleEvents } from './_lib/events.js'

export async function GET(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams
  const deps = {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
    apiKey: process.env.TICKETMASTER_API_KEY,
    now: () => new Date(),
  }
  if (params.has('slugs')) {
    return handleBatchEvents(params.get('slugs'), { ...deps, sleep: ms => new Promise(r => setTimeout(r, ms)) })
  }
  return handleEvents(params.get('show'), deps)
}
