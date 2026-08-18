import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TaskList from './TaskList'

const BASE = import.meta.env.VITE_API_BASE_URL

const task = (id, extra = {}) => ({
  id,
  status: 'COMPLETED',
  width: 800,
  height: 600,
  max_iter: 500,
  duration_ms: 120,
  image_url: `/images/${id}.png`,
  ...extra,
})

function makeApi(payload = { total: 0, items: [] }) {
  const get = vi.fn(() => ({ json: vi.fn().mockResolvedValue(payload) }))
  const del = vi.fn(() => ({ json: vi.fn().mockResolvedValue({ deleted: 'x' }) }))
  return { api: { get, delete: del }, get, del }
}

const queryOf = (get, callIndex = 0) => {
  const path = get.mock.calls[callIndex][0]
  return new URLSearchParams(path.split('?')[1])
}

beforeEach(() => {
  vi.stubGlobal('confirm', vi.fn(() => true))
  vi.stubGlobal('alert', vi.fn())
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('TaskList', () => {
  it('loads tasks on mount with the default query', async () => {
    const { api, get } = makeApi()
    render(<TaskList api={api} role="user" />)

    await waitFor(() => expect(get).toHaveBeenCalledOnce())
    const q = queryOf(get)
    expect(q.get('sort')).toBe('-created_at')
    expect(q.get('limit')).toBe('10')
    expect(q.get('offset')).toBe('0')
    expect(q.has('status')).toBe(false)
  })

  it('renders a row per task with a link to the image', async () => {
    const { api } = makeApi({ total: 2, items: [task('aaaaaaaabbbb'), task('cccccccc', { image_url: null, duration_ms: null })] })
    render(<TaskList api={api} role="user" />)

    const firstRow = (await screen.findByText(/aaaaaaaa…/)).closest('tr')
    expect(within(firstRow).getByText('COMPLETED')).toBeInTheDocument()
    expect(within(firstRow).getByText('800×600')).toBeInTheDocument()
    expect(within(firstRow).getByRole('link', { name: 'open' })).toHaveAttribute(
      'href',
      `${BASE}/images/aaaaaaaabbbb.png`,
    )

    const secondRow = screen.getByText(/cccccccc…/).closest('tr')
    expect(within(secondRow).queryByRole('link')).not.toBeInTheDocument()
    expect(within(secondRow).getAllByText('-')).toHaveLength(2)
  })

  it('shows an empty state when there are no tasks', async () => {
    const { api } = makeApi()
    render(<TaskList api={api} role="user" />)
    expect(await screen.findByText('No items')).toBeInTheDocument()
  })

  it('refetches with the selected status filter', async () => {
    const { api, get } = makeApi()
    render(<TaskList api={api} role="user" />)
    await waitFor(() => expect(get).toHaveBeenCalledOnce())

    await userEvent.setup().selectOptions(screen.getAllByRole('combobox')[0], 'FAILED')

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    expect(queryOf(get, 1).get('status')).toBe('FAILED')
  })

  it('refetches with the selected sort order', async () => {
    const { api, get } = makeApi()
    render(<TaskList api={api} role="user" />)
    await waitFor(() => expect(get).toHaveBeenCalledOnce())

    await userEvent.setup().selectOptions(screen.getAllByRole('combobox')[1], '-duration_ms')

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    expect(queryOf(get, 1).get('sort')).toBe('-duration_ms')
  })

  it('resets the offset when the page size changes', async () => {
    const { api, get } = makeApi({ total: 100, items: [task('aaaaaaaa')] })
    render(<TaskList api={api} role="user" />)
    const user = userEvent.setup()
    await screen.findByText(/aaaaaaaa…/)

    await user.click(screen.getByRole('button', { name: 'Next' }))
    await waitFor(() => expect(queryOf(get, 1).get('offset')).toBe('10'))

    await user.selectOptions(screen.getAllByRole('combobox')[2], '20')
    await waitFor(() => expect(get).toHaveBeenCalledTimes(3))
    const q = queryOf(get, 2)
    expect(q.get('limit')).toBe('20')
    expect(q.get('offset')).toBe('0')
  })

  it('pages forward and back and reports the visible range', async () => {
    const { api, get } = makeApi({ total: 25, items: [task('aaaaaaaa')] })
    render(<TaskList api={api} role="user" />)
    const user = userEvent.setup()
    await screen.findByText(/aaaaaaaa…/)

    expect(screen.getByText('1-10 / 25')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Prev' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Next' }))
    expect(await screen.findByText('11-20 / 25')).toBeInTheDocument()
    expect(queryOf(get, 1).get('offset')).toBe('10')

    await user.click(screen.getByRole('button', { name: 'Prev' }))
    expect(await screen.findByText('1-10 / 25')).toBeInTheDocument()
  })

  it('disables Next on the last page', async () => {
    const { api } = makeApi({ total: 5, items: [task('aaaaaaaa')] })
    render(<TaskList api={api} role="user" />)
    await screen.findByText(/aaaaaaaa…/)
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
  })

  it('reloads when Refresh is clicked', async () => {
    const { api, get } = makeApi()
    render(<TaskList api={api} role="user" />)
    await waitFor(() => expect(get).toHaveBeenCalledOnce())

    await userEvent.setup().click(screen.getByRole('button', { name: 'Refresh' }))

    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  })

  it('shows an error when loading fails', async () => {
    const api = { get: vi.fn(() => ({ json: vi.fn().mockRejectedValue(new Error('500')) })), delete: vi.fn() }
    render(<TaskList api={api} role="user" />)
    expect(await screen.findByText(/failed to load tasks/i)).toBeInTheDocument()
  })

  it('hides the delete column from non-admins', async () => {
    const { api } = makeApi({ total: 1, items: [task('aaaaaaaa')] })
    render(<TaskList api={api} role="user" />)
    await screen.findByText(/aaaaaaaa…/)
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('deletes a task and reloads for admins', async () => {
    const { api, get, del } = makeApi({ total: 1, items: [task('aaaaaaaa')] })
    render(<TaskList api={api} role="admin" />)
    await screen.findByText(/aaaaaaaa…/)

    await userEvent.setup().click(screen.getByRole('button', { name: 'Delete' }))

    expect(del).toHaveBeenCalledWith('fractals/aaaaaaaa')
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2))
  })

  it('does not delete when the confirmation is dismissed', async () => {
    vi.stubGlobal('confirm', vi.fn(() => false))
    const { api, del } = makeApi({ total: 1, items: [task('aaaaaaaa')] })
    render(<TaskList api={api} role="admin" />)
    await screen.findByText(/aaaaaaaa…/)

    await userEvent.setup().click(screen.getByRole('button', { name: 'Delete' }))

    expect(del).not.toHaveBeenCalled()
  })

  it('alerts when the delete request is rejected', async () => {
    const api = {
      get: vi.fn(() => ({ json: vi.fn().mockResolvedValue({ total: 1, items: [task('aaaaaaaa')] }) })),
      delete: vi.fn(() => ({ json: vi.fn().mockRejectedValue(new Error('403')) })),
    }
    render(<TaskList api={api} role="admin" />)
    await screen.findByText(/aaaaaaaa…/)

    await userEvent.setup().click(screen.getByRole('button', { name: 'Delete' }))

    await waitFor(() => expect(globalThis.alert).toHaveBeenCalledWith('Delete failed (admin only).'))
  })
})
