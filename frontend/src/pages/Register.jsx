import React from 'react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Field, inputCls, btnPrimary } from '../components/ui'
import { apiErrorMessage } from '../lib/api'
export default function Register() {
  const { register } = useAuth(); const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '', company: '' })
  const [errors, setErrors] = useState({}); const [serverError, setServerError] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  async function submit(e) {
    e.preventDefault(); setServerError('')
    const errs = {}
    if (!form.name.trim()) errs.name = 'Name is required'
    if (!form.email.trim()) errs.email = 'Email is required'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errs.email = 'Enter a valid email address'
    if (!form.password) errs.password = 'Password is required'
    else if (form.password.length < 8) errs.password = 'Password must be at least 8 characters'
    if (!form.company.trim()) errs.company = 'Company is required'
    setErrors(errs); if (Object.keys(errs).length) return
    setBusy(true)
    try { await register({ name: form.name.trim(), email: form.email.trim(), password: form.password, company: form.company.trim() }); navigate('/', { replace: true }) }
    catch (err) { setServerError(apiErrorMessage(err, 'Registration failed. Try a different email.')) }
    finally { setBusy(false) }
  }
  return <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
    <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="mb-6 text-center"><span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-xl font-bold text-white">C</span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">Create your ChurnGuard account</h1>
        <p className="mt-1 text-sm text-slate-500">Start predicting churn for your customers today.</p></div>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Full name" error={errors.name}><input className={inputCls} value={form.name} onChange={set('name')} placeholder="Shruti Yadav" autoComplete="name" /></Field>
        <Field label="Email" error={errors.email}><input type="email" className={inputCls} value={form.email} onChange={set('email')} placeholder="you@company.com" autoComplete="email" /></Field>
        <Field label="Company" error={errors.company}><input className={inputCls} value={form.company} onChange={set('company')} placeholder="Acme SaaS" autoComplete="organization" /></Field>
        <Field label="Password" error={errors.password}><input type="password" className={inputCls} value={form.password} onChange={set('password')} placeholder="At least 8 characters" autoComplete="new-password" /></Field>
        {serverError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{serverError}</p>}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full py-2.5`}>{busy ? 'Creating account…' : 'Create account'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500">Already have an account? <Link to="/login" className="font-semibold text-indigo-600 hover:underline">Sign in</Link></p>
    </div>
  </div>
}
