import React from 'react'
import { useEffect, useState } from 'react'
import api, { apiErrorMessage } from '../lib/api'
import { Card, Skeleton, EmptyState, ErrorState, DemoLabel, RiskBadge, btnSecondary } from '../components/ui'
export default function Predictions() {
  const [rows, setRows] = useState([]); const [page, setPage] = useState(1); const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const load = async (p = page) => {
    setLoading(true); setError('')
    try { const r = await api.get('/api/predictions', { params: { page: p, limit: 20 } }); const d = r.data; setRows(Array.isArray(d) ? d : d.data || d.predictions || d.items || []); setTotal(d?.pagination?.total ?? d?.total ?? d?.totalCount ?? 0) }
    catch (err) { setError(apiErrorMessage(err, 'Failed to load prediction history.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { load(page) }, [page]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-bold text-slate-900">Predictions</h1><p className="text-sm text-slate-500">Every churn score the model has produced, newest first.</p><DemoLabel /></div>
    {loading ? <Card className="space-y-3 p-5"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></Card>
    : error ? <ErrorState message={error} onRetry={() => load()} />
    : rows.length === 0 ? <Card><EmptyState title="No predictions yet" body="Score customers from the Dashboard or a customer&apos;s detail drawer, then history will appear here." /></Card>
    : <Card className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="px-4 py-3 font-medium">Customer</th><th className="px-4 py-3 font-medium">Churn probability</th><th className="px-4 py-3 font-medium">Risk level</th><th className="px-4 py-3 font-medium">Top factor</th><th className="px-4 py-3 font-medium">Date</th></tr></thead>
      <tbody>{rows.map((p, i) => { const c = p.customer || {}; const factors = p.topFactors || p.factors || []; return <tr key={p._id || p.id || i} className="border-b last:border-0 hover:bg-slate-50">
        <td className="px-4 py-3 font-medium text-slate-800">{c.name || p.customerName || p.name || '—'}<span className="block text-xs font-normal text-slate-500">{c.email || p.customerEmail || ''}</span></td>
        <td className="px-4 py-3">{p.churnProbability != null || p.probability != null ? `${Math.round((p.churnProbability ?? p.probability) * 100)}%` : '—'}</td>
        <td className="px-4 py-3"><RiskBadge level={p.riskLevel || p.risk} /></td>
        <td className="px-4 py-3">{factors[0] ? (factors[0].feature || factors[0].name || factors[0]) : '—'}</td>
        <td className="px-4 py-3">{p.createdAt ? new Date(p.createdAt).toLocaleString() : '—'}</td></tr> })}</tbody></table>
      <div className="flex items-center justify-between px-4 py-3 text-sm"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btnSecondary}>Previous</button><span>Page {page}{total ? ` · ${total} total` : ''}</span><button disabled={rows.length < 20} onClick={() => setPage((p) => p + 1)} className={btnSecondary}>Next</button></div>
    </Card>}
  </div>
}
