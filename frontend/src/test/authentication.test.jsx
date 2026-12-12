import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider, useAuth } from '../auth/AuthContext'
import LoginForm from '../auth/LoginForm'
import RegisterForm from '../auth/RegisterForm'
import * as authApi from '../api/authApi'

vi.mock('../api/authApi', () => ({
  login: vi.fn(),
  register: vi.fn(),
  getCurrentUser: vi.fn(),
}))

function AuthenticationProbe() {
  const { isAuthenticated, user, logout } = useAuth()
  return (
    <div>
      <span data-testid="auth-state">{isAuthenticated ? 'authenticated' : 'anonymous'}</span>
      <span data-testid="user-email">{user?.email ?? ''}</span>
      <button type="button" onClick={logout}>Logout</button>
    </div>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
})

describe('registration authentication flow', () => {
  it('rejects an invalid email and short password before calling the API', async () => {
    const user = userEvent.setup()
    render(<RegisterForm />)

    await user.type(screen.getByLabelText(/email/i), 'not-an-email')
    await user.type(screen.getByLabelText(/^password/i), 'short')
    await user.click(screen.getByRole('button', { name: /register|sign up/i }))

    expect(screen.getByText(/valid email/i)).toBeInTheDocument()
    expect(screen.getByText(/at least 8/i)).toBeInTheDocument()
    expect(authApi.register).not.toHaveBeenCalled()
  })

  it('registers a valid user and handles duplicate-email API errors', async () => {
    authApi.register
      .mockResolvedValueOnce({ id: 1, email: 'member@example.com', role: 'user' })
      .mockRejectedValueOnce({ response: { data: { detail: 'Email address is already registered.' } } })

    const user = userEvent.setup()
    const { unmount } = render(<RegisterForm />)

    await user.type(screen.getByLabelText(/email/i), 'member@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'StrongPassword123!')
    await user.click(screen.getByRole('button', { name: /register|sign up/i }))

    await waitFor(() => {
      expect(authApi.register).toHaveBeenCalledWith('member@example.com', 'StrongPassword123!')
    })

    unmount()
    render(<RegisterForm />)
    await user.type(screen.getByLabelText(/email/i), 'member@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'StrongPassword123!')
    await user.click(screen.getByRole('button', { name: /register|sign up/i }))

    expect(await screen.findByText(/already registered/i)).toBeInTheDocument()
  })
})

describe('login authentication flow', () => {
  it('rejects empty login fields without calling the API', async () => {
    const user = userEvent.setup()
    render(<LoginForm />)

    await user.click(screen.getByRole('button', { name: /login|sign in/i }))

    expect(screen.getByText(/email is required/i)).toBeInTheDocument()
    expect(screen.getByText(/password is required/i)).toBeInTheDocument()
    expect(authApi.login).not.toHaveBeenCalled()
  })

  it('shows invalid credentials from the backend', async () => {
    authApi.login.mockRejectedValue({
      response: { data: { detail: 'Invalid email or password.' } },
    })

    const user = userEvent.setup()
    render(<LoginForm />)

    await user.type(screen.getByLabelText(/email/i), 'member@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'WrongPassword123!')
    await user.click(screen.getByRole('button', { name: /login|sign in/i }))

    expect(await screen.findByText(/invalid email or password/i)).toBeInTheDocument()
  })

  it('stores the JWT and updates authentication state after login', async () => {
    authApi.login.mockResolvedValue({ access_token: 'test-jwt', token_type: 'bearer' })
    authApi.getCurrentUser.mockResolvedValue({ id: 1, email: 'member@example.com', role: 'user' })

    const user = userEvent.setup()
    render(
      <AuthProvider>
        <LoginForm />
        <AuthenticationProbe />
      </AuthProvider>,
    )

    await user.type(screen.getByLabelText(/email/i), 'member@example.com')
    await user.type(screen.getByLabelText(/^password/i), 'StrongPassword123!')
    await user.click(screen.getByRole('button', { name: /login|sign in/i }))

    await waitFor(() => {
      expect(window.localStorage.getItem('access_token')).toBe('test-jwt')
      expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated')
      expect(screen.getByTestId('user-email')).toHaveTextContent('member@example.com')
    })
  })

  it('clears authentication state after logout', async () => {
    window.localStorage.setItem('access_token', 'test-jwt')
    authApi.getCurrentUser.mockResolvedValue({ id: 1, email: 'member@example.com', role: 'user' })

    const user = userEvent.setup()
    render(
      <AuthProvider>
        <AuthenticationProbe />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated')
    })

    await user.click(screen.getByRole('button', { name: /logout/i }))

    expect(screen.getByTestId('auth-state')).toHaveTextContent('anonymous')
    expect(window.localStorage.getItem('access_token')).toBeNull()
  })

  it('restores an existing authenticated session from local storage', async () => {
    window.localStorage.setItem('access_token', 'existing-jwt')
    authApi.getCurrentUser.mockResolvedValue({ id: 7, email: 'restored@example.com', role: 'admin' })

    render(
      <AuthProvider>
        <AuthenticationProbe />
      </AuthProvider>,
    )

    await waitFor(() => {
      expect(authApi.getCurrentUser).toHaveBeenCalled()
      expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated')
      expect(screen.getByTestId('user-email')).toHaveTextContent('restored@example.com')
    })
  })
})
