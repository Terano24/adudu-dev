import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../services/api.js'
import { ROLES, checkPermission } from '../utils/index.js'

const AuthContext = createContext(null)

export { ROLES }

/**
 * Akun demo untuk development (password = username). Tidak ditampilkan di build
 * production; akun sesungguhnya dibuat dengan `npm run user:create`.
 */
export const STATIC_CREDENTIALS = import.meta.env.DEV
  ? [
      { username: 'admin', password: 'admin', role: ROLES.ADMIN_PO },
      { username: 'anggota', password: 'anggota', role: ROLES.TEAM_MEMBER },
      { username: 'alumni', password: 'alumni', role: ROLES.ALUMNI_REVIEWER },
    ]
  : []

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading') // loading | ready | error

  const refresh = useCallback(async () => {
    const result = await api('/auth/me')
    if (result.success) {
      setUser(result.user)
      setStatus('ready')
    } else {
      setStatus(result.offline || result.status >= 500 ? 'error' : 'ready')
    }
  }, [])

  useEffect(() => {
    refresh()
    const onUnauthorized = () => setUser(null)
    window.addEventListener('senaflow:unauthorized', onUnauthorized)
    return () => window.removeEventListener('senaflow:unauthorized', onUnauthorized)
  }, [refresh])

  const loginWithCredentials = useCallback(async (username, password) => {
    const result = await api('/auth/login', { method: 'POST', body: { username, password } })
    if (result.success) setUser(result.user)
    return result
  }, [])

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' })
    setUser(null)
  }, [])

  // Hanya untuk menyesuaikan tampilan; izin ditegakkan di server.
  const can = useCallback((action, resource) => checkPermission(user?.role, action, resource), [user?.role])

  const value = useMemo(
    () => ({
      user,
      setUser,
      status,
      retry: refresh,
      isAuthenticated: Boolean(user),
      role: user?.role,
      can,
      loginWithCredentials,
      logout,
      staticCredentials: STATIC_CREDENTIALS,
    }),
    [user, status, refresh, can, loginWithCredentials, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}
