import { useState } from 'react'

import { useAuth } from './AuthContext'
import './AuthStyles.css'

function getErrorMessage(error) {
  return error?.response?.data?.detail || error?.message || 'Unable to sign in. Please try again.'
}

export default function LoginForm({ onSuccess }) {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const validate = () => {
    const nextErrors = {}
    if (!email.trim()) nextErrors.email = 'Email is required.'
    else if (!/^\S+@\S+\.\S+$/.test(email)) nextErrors.email = 'Enter a valid email address.'
    if (!password) nextErrors.password = 'Password is required.'
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setApiError('')
    if (!validate()) return

    setIsSubmitting(true)
    try {
      await login(email.trim().toLowerCase(), password)
      onSuccess?.()
    } catch (error) {
      setApiError(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-shell">
      <section className="auth-card" aria-labelledby="login-heading">
        <div className="mb-7">
          <h1 id="login-heading">Welcome back</h1>
          <p className="mt-3 text-slate-600">Sign in to discover events and manage your tickets.</p>
        </div>

        {apiError && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{apiError}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-5">
            <label htmlFor="login-email" className="mb-2 block text-sm font-bold text-slate-700">Email</label>
            <input
              id="login-email"
              type="email" autoComplete="email" placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
            />
            {errors.email && <p id="login-email-error" role="alert" className="mt-2 text-sm font-semibold text-red-600">{errors.email}</p>}
          </div>

          <div className="mb-6">
            <label htmlFor="login-password" className="mb-2 block text-sm font-bold text-slate-700">Password</label>
            <input
              id="login-password"
              type="password" autoComplete="current-password" placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
            />
            {errors.password && <p id="login-password-error" role="alert" className="mt-2 text-sm font-semibold text-red-600">{errors.password}</p>}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-slate-950 px-5 py-3.5 font-bold text-white transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Signing in…' : 'Login'}
          </button>
        </form>
      </section>
    </main>
  )
}
