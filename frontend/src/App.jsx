import { useState } from 'react'

import { AuthProvider, useAuth } from './auth/AuthContext'
import LoginForm from './auth/LoginForm'
import RegisterForm from './auth/RegisterForm'
import EventCatalog from './events/EventCatalog'
import MyBookings from './bookings/MyBookings'
import AdminDashboard from './admin/AdminDashboard'
import './App.css'

function AuthenticationPage() {
  const [mode, setMode] = useState('login')
  const [authenticatedView, setAuthenticatedView] = useState('events')
  const { isAuthenticated, user, logout } = useAuth()

  if (isAuthenticated) {
    return (
      <div>
        <nav className="fixed left-0 right-0 top-0 z-30 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur" aria-label="Application navigation">
          <div className="mx-auto flex max-w-7xl items-center justify-between">
            <button type="button" onClick={() => setAuthenticatedView('events')} className="font-black tracking-tight text-slate-950">Evently</button>
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setAuthenticatedView('events')}
                className={`rounded-full px-3 py-2 text-sm font-bold ${authenticatedView === 'events' ? 'bg-slate-950 text-white' : 'text-slate-600'}`}
              >
                Events
              </button>
              <button
                type="button"
                onClick={() => setAuthenticatedView('bookings')}
                className={`rounded-full px-3 py-2 text-sm font-bold ${authenticatedView === 'bookings' ? 'bg-slate-950 text-white' : 'text-slate-600'}`}
              >
                My bookings
              </button>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => setAuthenticatedView('admin')}
                  className={`rounded-full px-3 py-2 text-sm font-bold ${authenticatedView === 'admin' ? 'bg-slate-950 text-white' : 'text-slate-600'}`}
                >
                  Admin
                </button>
              )}
              <span className="hidden text-sm font-semibold text-slate-600 sm:inline">{user?.email}</span>
              <button
                type="button"
                onClick={logout}
                className="rounded-full border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:border-slate-950 hover:text-slate-950"
              >
                Logout
              </button>
            </div>
          </div>
        </nav>
        <div className="pt-[57px]">
          {authenticatedView === 'events' && <EventCatalog />}
          {authenticatedView === 'bookings' && <MyBookings />}
          {authenticatedView === 'admin' && user?.role === 'admin' && <AdminDashboard />}
        </div>
      </div>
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
