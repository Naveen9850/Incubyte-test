import { useState } from 'react'

import { AuthProvider, useAuth } from './auth/AuthContext'
import LoginForm from './auth/LoginForm'
import RegisterForm from './auth/RegisterForm'
import EventCatalog from './events/EventCatalog'
import MyBookings from './bookings/MyBookings'
import AdminDashboard from './admin/AdminDashboard'
import Poster from './auth/Poster'
import './App.css'

function AuthenticationPage() {
  const [mode, setMode] = useState('login')
  const [authenticatedView, setAuthenticatedView] = useState('events')
  const { isAuthenticated, user, logout } = useAuth()

  if (isAuthenticated) {
    return (
      <div>
        <nav className="topbar" aria-label="Application navigation">
          <div className="page-width">
            <button className="brand" onClick={() => setAuthenticatedView('events')}>
              <img src="/favicon.svg" alt="" />Evently
            </button>
            <div className="links">
              {Object.entries({
                events: 'Events', bookings: 'My bookings',
                ...(user?.role === 'admin' && { admin: 'Admin' }),
              }).map(([id, title]) => (
                <button key={id} className={id} aria-current={authenticatedView === id ? 'page' : undefined}
                  onClick={() => setAuthenticatedView(id)}>{title}</button>
              ))}
            </div>
            <span className="account">{user?.email}</span>
            <button onClick={logout} className="logout">Logout</button>
          </div>
        </nav>
        <div>
          {authenticatedView === 'events' && <EventCatalog />}
          {authenticatedView === 'bookings' && <MyBookings />}
          {authenticatedView === 'admin' && user?.role === 'admin' && <AdminDashboard />}
        </div>
      </div>
    )
  }

  return (
    <div className="auth-layout">
      <Poster />
      <div className="auth-panel">
        <nav aria-label="Authentication options">
          <button aria-pressed={mode === 'login'} onClick={() => setMode('login')}>Sign in</button>
          <button aria-pressed={mode === 'register'} onClick={() => setMode('register')}>Register</button>
        </nav>
        {mode === 'login' ? <LoginForm /> : <RegisterForm />}
      </div>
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
