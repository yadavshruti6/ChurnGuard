import React from 'react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Field, inputCls, btnPrimary } from '../components/ui'
import { apiErrorMessage } from '../lib/api'
export default function Login() {
  const { login } = useAuth(); const navigate = useNavigate()
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [errors, setErrors] = useState({}); const [serverError, setServerError] = useState(''); const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setServerError('')
    const errs = {}
    if (!email.trim()) errs.email = 'Email is required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errs.email = 'Enter a valid email address'
    if (!password) errs.password = 'Password is required'
    else if (password.length < 8) errs.password = 'Password must be at least 8 characters'
    setErrors(errs); if (Object.keys(errs).length) return
    setBusy(true)
    try { await login(email.trim(), password); navigate('/', { replace: true }) }
    catch (err) { setServerError(apiErrorMessage(err, 'Login failed. Check your email and password.')) }
    finally { setBusy(false) }
  }
  return <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="mb-6 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-xl font-bold text-white">C</span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">Welcome back to ChurnGuard</h1>
        <p className="mt-1 text-sm text-slate-500">Sign in to see churn risk across your customers.</p></div>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" error={errors.email}><input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email" /></Field>
        <Field label="Password" error={errors.password}><input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="current-password" /></Field>
        {serverError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{serverError}</p>}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-2.5`}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">No account yet? <Link to="/register" className="font-semibold text-indigo-600 hover:underline">Create one</Link></p>
    </div>
  </div>
}
