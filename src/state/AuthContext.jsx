import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, tokenStore } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState(() => (tokenStore.get() ? 'checking' : 'anonymous'))
  const [error, setError] = useState(null)

  const restore = useCallback(async () => {
    if (!tokenStore.get()) {
      setStatus('anonymous')
      return
    }
    try {
      const me = await api.me()
      setUser(me)
      setStatus('authenticated')
    } catch {
      tokenStore.clear()
      setUser(null)
      setStatus('anonymous')
    }
  }, [])

  useEffect(() => {
    restore()
  }, [restore])

  const login = useCallback(async (email, password) => {
    setError(null)
    try {
      const result = await api.login(email, password)
      tokenStore.set(result.token)
      setUser(result.user)
      setStatus('authenticated')
      return result.user
    } catch (e) {
      setError(e.message)
      throw e
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } catch {
      /* the token is discarded locally regardless */
    }
    tokenStore.clear()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    await api.changePassword(currentPassword, newPassword)
    // All sessions are invalidated server-side, so sign in again.
    tokenStore.clear()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.me()
      setUser(me)
    } catch {
      /* keep the current user */
    }
  }, [])

  const value = useMemo(
    () => ({ user, status, error, login, logout, changePassword, refreshUser, setError }),
    [user, status, error, login, logout, changePassword, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
