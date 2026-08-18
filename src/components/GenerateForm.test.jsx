import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import GenerateForm from './GenerateForm'

const BASE = import.meta.env.VITE_API_BASE_URL

function makeApi(result = { image_url: '/images/abc.png', duration_ms: 1234 }) {
  const json = vi.fn().mockResolvedValue(result)
  const post = vi.fn(() => ({ json }))
  return { api: { post }, post, json }
}

// The inputs are not label-associated, so they are located by their rendered values.
const input = (value) => screen.getByDisplayValue(String(value))
const submitButton = () => screen.getByRole('button', { name: /generat/i })

describe('GenerateForm', () => {
  it('renders the default parameters', () => {
    const { api } = makeApi()
    render(<GenerateForm api={api} />)
    expect(screen.getByRole('combobox')).toHaveValue('mandelbrot')
    expect(input(1920)).toBeInTheDocument()
    expect(input(1080)).toBeInTheDocument()
    expect(input(3000)).toBeInTheDocument()
  })

  it('hides the julia constants until julia is selected', async () => {
    const { api } = makeApi()
    render(<GenerateForm api={api} />)
    expect(screen.queryByDisplayValue('0.285')).not.toBeInTheDocument()

    await userEvent.setup().selectOptions(screen.getByRole('combobox'), 'julia')

    expect(screen.getByDisplayValue('0.285')).toBeInTheDocument()
    expect(screen.getByDisplayValue('0.01')).toBeInTheDocument()
  })

  it('posts the default form to the generate endpoint', async () => {
    const { api, post } = makeApi()
    render(<GenerateForm api={api} />)

    await userEvent.setup().click(submitButton())

    await waitFor(() => expect(post).toHaveBeenCalledOnce())
    expect(post).toHaveBeenCalledWith('fractals/generate', {
      json: {
        fractal: 'mandelbrot',
        width: 1920,
        height: 1080,
        max_iter: 3000,
        zoom: 1.0,
        x_center: -0.5,
        y_center: 0.0,
        julia_c_re: 0.285,
        julia_c_im: 0.01,
      },
    })
  })

  it('sends edited numeric fields as numbers and the fractal kind as a string', async () => {
    const { api, post } = makeApi()
    render(<GenerateForm api={api} />)
    const user = userEvent.setup()

    const width = input(1920)
    await user.selectOptions(screen.getByRole('combobox'), 'julia')
    await user.clear(width)
    await user.type(width, '640')
    await user.click(submitButton())

    await waitFor(() => expect(post).toHaveBeenCalledOnce())
    const sent = post.mock.calls[0][1].json
    expect(sent.width).toBe(640)
    expect(sent.fractal).toBe('julia')
  })

  it('shows the generated image and duration on success', async () => {
    const { api } = makeApi({ image_url: '/images/abc.png', duration_ms: 1234 })
    render(<GenerateForm api={api} />)

    await userEvent.setup().click(submitButton())

    const img = await screen.findByAltText('fractal')
    expect(img).toHaveAttribute('src', `${BASE}/images/abc.png`)
    expect(screen.getByRole('link', { name: /open/i })).toHaveAttribute('href', `${BASE}/images/abc.png`)
    expect(screen.getByText(/1234 ms/)).toBeInTheDocument()
  })

  it('does not render a preview when the response has no image', async () => {
    const { api } = makeApi({ status: 'FAILED' })
    render(<GenerateForm api={api} />)

    await userEvent.setup().click(submitButton())

    await waitFor(() => expect(submitButton()).toBeEnabled())
    expect(screen.queryByAltText('fractal')).not.toBeInTheDocument()
  })

  it('disables the button while generating and re-enables it afterwards', async () => {
    let resolve
    const json = vi.fn(() => new Promise((r) => { resolve = r }))
    const api = { post: vi.fn(() => ({ json })) }
    render(<GenerateForm api={api} />)

    await userEvent.setup().click(submitButton())

    expect(await screen.findByRole('button', { name: /generating/i })).toBeDisabled()
    resolve({ image_url: '/images/x.png', duration_ms: 5 })
    await waitFor(() => expect(submitButton()).toBeEnabled())
  })

  it('shows an error message when generation fails', async () => {
    const api = { post: vi.fn(() => ({ json: vi.fn().mockRejectedValue(new Error('500')) })) }
    render(<GenerateForm api={api} />)

    await userEvent.setup().click(submitButton())

    expect(await screen.findByText(/generation failed/i)).toBeInTheDocument()
    expect(submitButton()).toBeEnabled()
  })
})
