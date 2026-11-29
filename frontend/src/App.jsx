import React, { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
// Route-level code-splitting: each page is its own chunk, so the first load
// no longer ships the whole app (incl. Recharts) at once. This cut the main
// bundle from ~787 kB to a small entry chunk; page chunks load on demand.
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Customers = lazy(() => import('./pages/Customers'))
const Upload = lazy(() => import('./pages/Upload'))
const Predictions = lazy(() => import('./pages/Predictions'))
const Settings = lazy(() => import('./pages/Settings'))
function PageFallback() {
  return <div className="space-y-3 p-6"><div className="h-8 w-48 animate-pulse rounded bg-slate-200" /><div className="h-40 animate-pulse rounded bg-slate-200" /></div>
}
export default function App() {
  return <AuthProvider><BrowserRouter><Suspense fallback={<PageFallback />}>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/customers" element={<Customers />} />
        <Route path="/upload" element={<Upload />} />
        <Route path="/predictions" element={<Predictions />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Suspense></BrowserRouter></AuthProvider>
}
