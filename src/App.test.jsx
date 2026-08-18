import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { login, v1 } from './api'

vi.mock('./api', () => ({
  login: vi.fn(),
  v1: vi.fn(() => ({ get: vi.fn(() => ({ json: vi.fn().mockResolvedValue({ total: 0, items: [] }) })) })),
}))

function makeToken(payload) {
  return `header.${btoa(JSON.stringify(payload))}.signature`
}

const aliceToken = makeToken({ sub: 'alice', role: 'admin' })

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  v1.mockImplementation(() => ({
    get: vi.fn(() => ({ json: vi.fn().mockResolvedValue({ total: 0, items: [] }) })),
  }))
})

afterEach(() => {
  localStorage.clear()
})

describe('App', () => {
  it('shows the login form when there is no stored token', () => {
    render(<App />)
    expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /generate fractal/i })).not.toBeInTheDocument()
  })

  it('stores the token returned by login and shows the app', async () => {
    login.mockResolvedValue({ access_token: aliceToken })
    render(<App />)

    await userEvent.setup().click(screen.getByRole('button', { name: /login/i }))

    expect(await screen.findByRole('heading', { name: /fractal cpu loader/i })).toBeInTheDocument()
    expect(login).toHaveBeenCalledWith('bob', 'bob123')
    expect(localStorage.getItem('jwt')).toBe(aliceToken)
  })

  it('restores the session from localStorage and decodes the user', async () => {
    localStorage.setItem('jwt', aliceToken)
    render(<App />)

    expect(await screen.findByText('alice (admin)')).toBeInTheDocument()
    expect(v1).toHaveBeenCalledWith(aliceToken)
  })

  it('renders a placeholder when the token payload cannot be decoded', async () => {
    localStorage.setItem('jwt', 'not-a-jwt')
    render(<App />)

    expect(await screen.findByText('…')).toBeInTheDocument()
  })

  it('clears the token on logout and returns to the login form', async () => {
    localStorage.setItem('jwt', aliceToken)
    render(<App />)
    await screen.findByText('alice (admin)')

    await userEvent.setup().click(screen.getByRole('button', { name: /logout/i }))

    await waitFor(() => expect(screen.getByRole('heading', { name: /sign in/i })).toBeInTheDocument())
    expect(localStorage.getItem('jwt')).toBeNull()
  })

  it('keeps the login form when the credentials are rejected', async () => {
    login.mockRejectedValue(new Error('401'))
    render(<App />)

    await userEvent.setup().click(screen.getByRole('button', { name: /login/i }))

    expect(await screen.findByText(/invalid credentials or server unreachable/i)).toBeInTheDocument()
    expect(localStorage.getItem('jwt')).toBeNull()
  })
})
