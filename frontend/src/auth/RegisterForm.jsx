import { useState } from 'react'

import { register } from '../api/authApi'
import './AuthStyles.css'

function getErrorMessage(error) {
  return error?.response?.data?.detail || error?.message || 'Unable to create your account. Please try again.'
}

export default function RegisterForm({ onSuccess }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({})
  const [apiError, setApiError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const validate = () => {
    const nextErrors = {}
    if (!email.trim()) nextErrors.email = 'Email is required.'
    else if (!/^\S+@\S+\.\S+$/.test(email)) nextErrors.email = 'Enter a valid email address.'
    if (!password) nextErrors.password = 'Password is required.'
    else if (password.length < 8) nextErrors.password = 'Password must be at least 8 characters.'
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setApiError('')
    setSuccessMessage('')
    if (!validate()) return

    setIsSubmitting(true)
    try {
      await register(email.trim().toLowerCase(), password)
      setSuccessMessage('Account created successfully. You can now sign in.')
      onSuccess?.()
    } catch (error) {
      setApiError(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="auth-shell flex items-center justify-center px-4 py-10">
      <section className="auth-card w-full max-w-md rounded-3xl border border-white bg-white/95 p-7 sm:p-9" aria-labelledby="register-heading">
        <div className="mb-7">
          <p className="mb-2 text-sm font-bold uppercase tracking-[0.22em] text-amber-600">Join the event</p>
          <h1 id="register-heading" className="text-3xl font-black tracking-tight text-slate-950">Create your account</h1>
        </div>

        {apiError && <div role="alert" className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{apiError}</div>}
        {successMessage && <div role="status" className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{successMessage}</div>}

        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-5">
            <label htmlFor="register-email" className="mb-2 block text-sm font-bold text-slate-700">Email</label>
            <input
              id="register-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
            />
            {errors.email && <p id="register-email-error" className="mt-2 text-sm font-semibold text-red-600">{errors.email}</p>}
          </div>

          <div className="mb-6">
            <label htmlFor="register-password" className="mb-2 block text-sm font-bold text-slate-700">Password</label>
            <input
              id="register-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none transition focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'register-password-error' : undefined}
            />
            {errors.password && <p id="register-password-error" className="mt-2 text-sm font-semibold text-red-600">{errors.password}</p>}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-amber-500 px-5 py-3.5 font-bold text-slate-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? 'Creating account…' : 'Register'}
          </button>
        </form>
      </section>
    </main>
  )
}
