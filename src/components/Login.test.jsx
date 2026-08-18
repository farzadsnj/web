import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Login from './Login'

// The form labels are not wired to their inputs, so the inputs are located by type/order.
const fields = () => {
  const inputs = document.querySelectorAll('form.login input')
  return {
    username: inputs[0],
    password: inputs[1],
    submit: screen.getByRole('button', { name: /login/i }),
  }
}

describe('Login', () => {
  it('prefills the demo user credentials', () => {
    render(<Login onLogin={vi.fn()} />)
    expect(fields().username).toHaveValue('bob')
    expect(fields().password).toHaveValue('bob123')
  })

  it('masks the password input', () => {
    render(<Login onLogin={vi.fn()} />)
    expect(fields().password).toHaveAttribute('type', 'password')
  })

  it('submits the typed credentials', async () => {
    const onLogin = vi.fn().mockResolvedValue(undefined)
    render(<Login onLogin={onLogin} />)
    const user = userEvent.setup()

    await user.clear(fields().username)
    await user.type(fields().username, 'alice')
    await user.clear(fields().password)
    await user.type(fields().password, 'alice123')
    await user.click(fields().submit)

    expect(onLogin).toHaveBeenCalledWith('alice', 'alice123')
  })

  it('shows an error when the login attempt fails', async () => {
    const onLogin = vi.fn().mockRejectedValue(new Error('401'))
    render(<Login onLogin={onLogin} />)

    await userEvent.setup().click(fields().submit)

    expect(await screen.findByText(/invalid credentials or server unreachable/i)).toBeInTheDocument()
  })

  it('clears a previous error on a successful retry', async () => {
    const onLogin = vi.fn().mockRejectedValueOnce(new Error('401')).mockResolvedValueOnce(undefined)
    render(<Login onLogin={onLogin} />)
    const user = userEvent.setup()

    await user.click(fields().submit)
    expect(await screen.findByText(/invalid credentials/i)).toBeInTheDocument()

    await user.click(fields().submit)
    expect(screen.queryByText(/invalid credentials or server unreachable/i)).not.toBeInTheDocument()
  })
})
