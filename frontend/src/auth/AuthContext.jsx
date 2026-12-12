import { createContext, useContext, useEffect, useMemo, useState } from 'react'

import { getCurrentUser, login as loginApi } from '../api/authApi'

const AuthContext = createContext({
  user: null,
  isAuthenticated: false,
  isLoading: false,
  login: loginApi,
  logout: () => {},
})

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const token = window.localStorage.getItem('access_token')
    if (!token) {
      setIsLoading(false)
      return undefined
    }

    let active = true
    getCurrentUser()
      .then((currentUser) => {
        if (active) setUser(currentUser)
      })
      .catch(() => {
        window.localStorage.removeItem('access_token')
        if (active) setUser(null)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const login = async (email, password) => {
    const tokenResponse = await loginApi(email, password)
    window.localStorage.setItem('access_token', tokenResponse.access_token)

    const currentUser = await getCurrentUser()
    setUser(currentUser)
    return currentUser
  }

  const logout = () => {
    window.localStorage.removeItem('access_token')
    setUser(null)
  }

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      logout,
    }),
    [user, isLoading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}
