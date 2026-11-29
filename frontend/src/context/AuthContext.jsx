import React from 'react'
import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import api from '../lib/api'
const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => { try { return JSON.parse(localStorage.getItem('churnguard_user') || 'null') } catch { return null } })
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const token = localStorage.getItem('churnguard_token')
    if (!token) { setLoading(false); return }
    api.get('/api/auth/me').then((r) => { const u = r.data.user || r.data; setUser(u); localStorage.setItem('churnguard_user', JSON.stringify(u)) })
      .catch(() => { localStorage.removeItem('churnguard_token'); localStorage.removeItem('churnguard_user'); setUser(null) })
      .finally(() => setLoading(false))
  }, [])
  const login = useCallback(async (email, password) => {
    const r = await api.post('/api/auth/login', { email, password })
    const token = r.data.token; const u = r.data.user
    localStorage.setItem('churnguard_token', token); localStorage.setItem('churnguard_user', JSON.stringify(u)); setUser(u); return u
  }, [])
  const register = useCallback(async (payload) => {
    const r = await api.post('/api/auth/register', payload)
    const token = r.data.token; const u = r.data.user
    if (token) { localStorage.setItem('churnguard_token', token); localStorage.setItem('churnguard_user', JSON.stringify(u)); setUser(u) }
    return u
  }, [])
  const logout = useCallback(() => { localStorage.removeItem('churnguard_token'); localStorage.removeItem('churnguard_user'); setUser(null) }, [])
  return <AuthContext.Provider value={{ user, loading, login, register, logout, isAuthenticated: !!user }}>{children}</AuthContext.Provider>
}
export function useAuth() { return useContext(AuthContext) }
