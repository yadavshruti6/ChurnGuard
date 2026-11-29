import React from 'react'
export function Skeleton({ className = '' }) { return <div className={`skeleton rounded-lg ${className}`} aria-hidden="true" /> }
export function Card({ children, className = '' }) { return <div className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</div> }
export function EmptyState({ title, body, action }) {
  return <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-indigo-50 text-xl text-indigo-600">◈</div>
    <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
    {body && <p className="mt-1 max-w-sm text-sm text-slate-500">{body}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
}
export function ErrorState({ message, onRetry }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center">
    <p className="text-sm font-semibold text-red-700">Couldn&apos;t load this data</p>
    <p className="mt-1 text-sm text-red-600">{message}</p>
    {onRetry && <button onClick={onRetry} className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700">Try again</button>}
  </div>
}
export function DemoLabel() { return <p className="text-xs text-slate-500">Demo data — IBM Telco Customer Churn (public dataset)</p> }
export function RiskBadge({ level }) {
  const v = String(level || '').toLowerCase()
  const map = { high: 'bg-red-100 text-red-700', medium: 'bg-amber-100 text-amber-700', low: 'bg-emerald-100 text-emerald-700' }
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${map[v] || 'bg-slate-100 text-slate-600'}`}>{v || '—'}</span>
}
export function Field({ label, error, children }) {
  return <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>{children}{error && <span className="mt-1 block text-xs text-red-600">{error}</span>}</label>
}
export const inputCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
export const btnPrimary = 'inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50'
export const btnSecondary = 'inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50'
