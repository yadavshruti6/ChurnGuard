import React from 'react'
import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
const NAV = [
  { to: '/', label: 'Dashboard', icon: '▦', end: true },
  { to: '/customers', label: 'Customers', icon: '👥' },
  { to: '/upload', label: 'Upload', icon: '⬆' },
  { to: '/predictions', label: 'Predictions', icon: '◐' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
]
function SidebarContent({ onNavigate }) {
  const { user, logout } = useAuth(); const navigate = useNavigate()
  return <div className="flex h-full flex-col bg-slate-900 text-slate-300">
    <div className="flex items-center gap-2 px-5 py-5">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-lg font-bold text-white">C</span>
      <div><p className="text-base font-bold leading-tight text-white">ChurnGuard</p><p className="text-[11px] text-slate-400">Churn Prediction &amp; Retention</p></div>
    </div>
    <nav className="flex-1 space-y-1 px-3">
      {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} onClick={onNavigate} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-indigo-600 text-white' : 'hover:bg-slate-800 hover:text-white'}`}>
        <span className="w-5 text-center">{n.icon}</span>{n.label}</NavLink>)}
    </nav>
    <div className="border-t border-slate-800 p-4">
      <p className="truncate text-sm font-semibold text-white">{user?.name || 'User'}</p>
      <p className="truncate text-xs text-slate-400">{user?.email || ''}</p>
      <p className="mt-0.5 text-xs capitalize text-slate-400">{user?.company || ''}{user?.role ? ` · ${user.role}` : ''}</p>
      <button onClick={() => { logout(); navigate('/login') }} className="mt-3 w-full rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800">Log out</button>
    </div>
  </div>
}
export default function Layout() {
  const [open, setOpen] = useState(false)
  return <div className="min-h-screen lg:flex">
    <aside className="hidden w-64 shrink-0 lg:block"><div className="fixed inset-y-0 w-64"><SidebarContent /></div></aside>
    {open && <div className="fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} /><div className="absolute inset-y-0 left-0 w-64"><SidebarContent onNavigate={() => setOpen(false)} /></div></div>}
    <div className="min-w-0 flex-1">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg border border-slate-300 px-3 py-2 text-slate-700">☰</button>
        <span className="text-base font-bold text-slate-900">ChurnGuard</span>
      </header>
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6"><Outlet /></main>
    </div>
  </div>
}
