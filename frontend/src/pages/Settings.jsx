import React from 'react'
import { useEffect, useState } from 'react'
import api, { API_URL, apiErrorMessage } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { Card, Skeleton, ErrorState, btnSecondary } from '../components/ui'
export default function Settings() {
  const { user, logout } = useAuth()
  const [me, setMe] = useState(user || null); const [loading, setLoading] = useState(!user); const [error, setError] = useState('')
  const [health, setHealth] = useState(null)
  useEffect(() => { api.get('/api/auth/me').then((r) => setMe(r.data.user || r.data)).catch((e) => setError(apiErrorMessage(e))).finally(() => setLoading(false)); api.get('/api/health').then((r) => setHealth(r.data)).catch(() => setHealth({ status: 'unreachable' })) }, [])
  if (loading) return <div className="space-y-3"><Skeleton className="h-8 w-48" /><Skeleton className="h-40" /></div>
  if (error && !me) return <ErrorState message={error} onRetry={() => window.location.reload()} />
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-bold text-slate-900">Settings</h1><p className="text-sm text-slate-500">Your profile and connection details.</p></div>
    <Card className="max-w-2xl p-6"><h2 className="font-semibold text-slate-900">Profile</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between border-b pb-2"><dt className="text-slate-500">Name</dt><dd className="font-medium">{me?.name || '—'}</dd></div>
        <div className="flex justify-between border-b pb-2"><dt className="text-slate-500">Email</dt><dd className="font-medium">{me?.email || '—'}</dd></div>
        <div className="flex justify-between border-b pb-2"><dt className="text-slate-500">Company</dt><dd className="font-medium">{me?.company || '—'}</dd></div>
        <div className="flex justify-between border-b pb-2"><dt className="text-slate-500">Role</dt><dd className="font-medium capitalize">{me?.role || 'user'}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">Member since</dt><dd className="font-medium">{me?.createdAt ? new Date(me.createdAt).toLocaleDateString() : '—'}</dd></div>
      </dl></Card>
    <Card className="max-w-2xl p-6"><h2 className="font-semibold text-slate-900">API connection</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div className="flex justify-between border-b pb-2"><dt className="text-slate-500">API base URL</dt><dd className="font-mono text-xs font-medium">{API_URL}</dd></div>
        <div className="flex justify-between border-b pb-2"><dt className="text-slate-500">Backend status</dt><dd className="font-medium">{health?.status || 'unknown'}</dd></div>
        <div className="flex justify-between border-b pb-2"><dt className="text-slate-500">Database</dt><dd className="font-medium">{health?.db || 'unknown'}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-500">ML service</dt><dd className="font-medium">{health?.ml || 'unknown'}</dd></div>
      </dl>
      <p className="mt-3 text-xs text-slate-500">Set VITE_API_URL in .env to point at a different backend. Password changes are not available in this version — contact your workspace admin if you need a reset.</p></Card>
    <button onClick={logout} className={btnSecondary}>Log out</button>
  </div>
}
