import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { api, login, v1 } from './api'

const BASE = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'

let requests
let responses

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

beforeEach(() => {
  requests = []
  responses = []
  // ky streams request bodies, so the fake fetch has to drain them before responding.
  vi.stubGlobal(
    'fetch',
    vi.fn(async (request) => {
      const body = await request.text()
      requests.push({
        method: request.method,
        url: request.url,
        authorization: request.headers.get('authorization'),
        body,
      })
      return responses.shift() ?? jsonResponse({ ok: true })
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

const lastRequest = () => requests.at(-1)

describe('login', () => {
  it('posts the credentials to the unversioned /login endpoint', async () => {
    responses.push(jsonResponse({ access_token: 'tok', token_type: 'bearer' }))
    const res = await login('bob', 'bob123')

    expect(lastRequest().method).toBe('POST')
    expect(lastRequest().url).toBe(`${BASE}/login`)
    expect(JSON.parse(lastRequest().body)).toEqual({ username: 'bob', password: 'bob123' })
    expect(res).toEqual({ access_token: 'tok', token_type: 'bearer' })
  })

  it('rejects when the server refuses the credentials', async () => {
    responses.push(jsonResponse({ error: 'Invalid credentials' }, 401))
    await expect(login('bob', 'wrong')).rejects.toThrow()
  })
})

describe('api', () => {
  it('sends the bearer token when one is given', async () => {
    await api('tok').get('api/v1/health').json()
    expect(lastRequest().authorization).toBe('Bearer tok')
  })

  it('omits the Authorization header when there is no token', async () => {
    await api('').get('api/v1/health').json()
    expect(lastRequest().authorization).toBeNull()
  })

  it('resolves relative paths against the API base url', async () => {
    await api('tok').get('api/v1/health').json()
    expect(lastRequest().url).toBe(`${BASE}/api/v1/health`)
  })
})

describe('v1', () => {
  it('prefixes requests with the versioned api path', async () => {
    await v1('tok').get('fractals').json()
    expect(lastRequest().url).toBe(`${BASE}/api/v1/fractals`)
  })

  it('keeps the Authorization header of the base client', async () => {
    await v1('tok').post('fractals/generate', { json: { width: 8 } }).json()
    expect(lastRequest().method).toBe('POST')
    expect(lastRequest().authorization).toBe('Bearer tok')
    expect(JSON.parse(lastRequest().body)).toEqual({ width: 8 })
  })
})
