import { useState } from 'react'

import { AuthProvider, useAuth } from './auth/AuthContext'
import LoginForm from './auth/LoginForm'
import RegisterForm from './auth/RegisterForm'
import './App.css'

function AuthenticationPage() {
  const [mode, setMode] = useState('login')
  const { isAuthenticated, user, logout } = useAuth()

  if (isAuthenticated) {
    return (
      <main className="auth-shell flex min-h-screen items-center justify-center px-4">
        <section className="auth-card w-full max-w-lg rounded-3xl bg-white p-8 text-center">
          <p className="text-sm font-bold uppercase tracking-[0.22em] text-amber-600">Welcome</p>
          <h1 className="mt-2 text-3xl font-black text-slate-950">{user?.email}</h1>
          <p className="mt-3 text-slate-600">You are securely signed in and ready to explore events.</p>
          <button
            type="button"
            onClick={logout}
            className="mt-6 rounded-xl bg-slate-950 px-5 py-3 font-bold text-white hover:bg-amber-600"
          >
            Logout
          </button>
        </section>
      </main>
    )
  }

  return (
    <div>
      <nav className="fixed left-1/2 top-5 z-20 flex -translate-x-1/2 rounded-full border border-white/80 bg-white/90 p-1 shadow-lg backdrop-blur" aria-label="Authentication options">
        <button
          type="button"
          onClick={() => setMode('login')}
          className={`rounded-full px-5 py-2 text-sm font-bold transition ${mode === 'login' ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'}`}
        >
          Sign in
        </button>
        <button
          type="button"
          onClick={() => setMode('register')}
          className={`rounded-full px-5 py-2 text-sm font-bold transition ${mode === 'register' ? 'bg-slate-950 text-white' : 'text-slate-600 hover:text-slate-950'}`}
        >
          Register
        </button>
      </nav>
      {mode === 'login' ? <LoginForm /> : <RegisterForm />}
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticationPage />
    </AuthProvider>
  )
}
