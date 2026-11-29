import React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts'
import api, { apiErrorMessage } from '../lib/api'
import { Card, Skeleton, EmptyState, ErrorState, DemoLabel, RiskBadge, btnPrimary, btnSecondary } from '../components/ui'

const DONUT_COLORS = { low: '#10B981', medium: '#F59E0B', high: '#EF4444' }
function fmtMoney(n) { return '$' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 0 }) }
function fmtPct(n) { return `${(Number(n || 0) * (Number(n) <= 1 ? 100 : 1)).toFixed(1)}%` }

export function normalizeDashboard(d = {}) {
  const dist = d.riskDistribution || {}
  const donut = ['low', 'medium', 'high'].map((k) => ({ name: k, value: Number(dist[k] ?? dist[k + 'Risk'] ?? 0) }))
  let byContract = d.churnByContract || d.churn_by_contract || []
  if (!Array.isArray(byContract) && byContract && typeof byContract === 'object')
    byContract = Object.entries(byContract).map(([contract, v]) => ({ contract, churnRate: typeof v === 'object' ? v.churnRate ?? v.rate ?? v.count ?? 0 : v, count: typeof v === 'object' ? v.count ?? 0 : v }))
  // Real backend shape: [{contract, total, highRisk, avgRisk}] — avgRisk IS the
  // churn rate for the bar chart and `total` is the customer count. (Previously
  // this only read churnRate/count, so the chart always plotted 0.)
  byContract = byContract.map((r) => ({ contract: r.contract || r.name || '—', churnRate: Number(r.avgRisk ?? r.churnRate ?? r.rate ?? r.churn ?? 0), count: Number(r.total ?? r.count ?? r.customers ?? 0), highRisk: Number(r.highRisk ?? 0) }))
  return { totalCustomers: d.totalCustomers ?? d.total ?? 0, avgChurnRisk: d.avgChurnRisk ?? d.averageChurnRisk ?? 0, revenueAtRisk: d.revenueAtRisk ?? 0, highRisk: d.highRiskCount ?? dist.high ?? 0, donut, byContract, topRisk: d.topRiskCustomers || d.topRisk || [] }
}

export default function Dashboard() {
  const [data, setData] = useState(null); const [trend, setTrend] = useState([])
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [predicting, setPredicting] = useState(false); const [notice, setNotice] = useState('')
  const load = async () => {
    setLoading(true); setError('')
    try {
      const [dash, preds] = await Promise.all([api.get('/api/dashboard'), api.get('/api/predictions', { params: { limit: 100 } }).catch(() => ({ data: [] }))])
      // Real backend envelope is {success, data: {...}} — unwrap it (tolerant
      // of the bare shape used in older mocks). Previously dash.data (the
      // envelope) was passed straight in, so every KPI read as 0.
      setData(normalizeDashboard(dash.data?.data ?? dash.data))
      const pbody = preds.data ?? {}
      const list = Array.isArray(pbody) ? pbody : pbody.data || pbody.predictions || pbody.items || []
      const byDay = {}
      list.forEach((p) => { const day = String(p.createdAt || p.date || '').slice(0, 10); if (!day) return; const prob = Number(p.churnProbability ?? p.probability ?? 0); (byDay[day] ||= []).push(prob) })
      setTrend(Object.entries(byDay).sort().slice(-14).map(([date, arr]) => ({ date: date.slice(5), avgRisk: +(arr.reduce((a, b) => a + b, 0) / arr.length * 100).toFixed(1), count: arr.length })))
    } catch (err) { setError(apiErrorMessage(err, 'Failed to load the dashboard.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])
  const predictAll = async () => {
    setPredicting(true); setNotice('')
    try { const r = await api.post('/api/predictions/batch', {}); const n = r.data?.data?.predicted ?? r.data?.predicted ?? r.data?.count; setNotice(r.data?.data?.message || r.data?.message || `Scored ${n ?? ''} customers.`); await load() }
    catch (err) { setNotice(apiErrorMessage(err, 'Batch prediction failed.')) }
    finally { setPredicting(false) }
  }
  const kpis = useMemo(() => data ? [
    { label: 'Total Customers', value: data.totalCustomers.toLocaleString() },
    { label: 'Avg Churn Risk', value: fmtPct(data.avgChurnRisk) },
    { label: 'Revenue at Risk', value: fmtMoney(data.revenueAtRisk) },
    { label: 'High-Risk Customers', value: String(data.highRisk) },
  ] : [], [data])
  if (loading) return <div className="space-y-4"><Skeleton className="h-8 w-56" /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{[0,1,2,3].map((i) => <Skeleton key={i} className="h-24" />)}</div><Skeleton className="h-72" /><Skeleton className="h-64" /></div>
  if (error) return <ErrorState message={error} onRetry={load} />
  const empty = !data || data.totalCustomers === 0
  return <div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-slate-900">Dashboard</h1><p className="text-sm text-slate-500">Churn risk across your customer base, from the live ML model.</p><DemoLabel /></div>
      <div className="flex gap-2"><Link to="/upload" className={btnSecondary}>Upload CSV</Link><button onClick={predictAll} disabled={predicting} className={btnPrimary}>{predicting ? 'Scoring…' : 'Predict all customers'}</button></div>
    </div>
    {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
    {empty ? <Card><EmptyState title="No customers yet — upload a CSV" body="Import your customer base to see churn risk, revenue at risk and retention actions." action={<Link to="/upload" className={btnPrimary}>Go to Upload</Link>} /></Card> : <>
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {kpis.map((k) => <Card key={k.label} className="p-5"><p className="text-sm font-medium text-slate-500">{k.label}</p><p data-testid="kpi-value" className="mt-1 text-2xl font-bold text-slate-900">{k.value}</p></Card>)}
    </div>
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5"><h2 className="font-semibold text-slate-900">Risk distribution</h2>
        {data.donut.every((d) => d.value === 0) ? <EmptyState title="No risk scores yet" body="Run “Predict all customers” to score your customers." /> :
        <div className="h-64"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={data.donut} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2}>{data.donut.map((d) => <Cell key={d.name} fill={DONUT_COLORS[d.name]} />)}</Pie><Tooltip formatter={(v, n) => [v, String(n).toUpperCase()]} /></PieChart></ResponsiveContainer></div>}
        <div className="mt-2 flex justify-center gap-4 text-sm">{data.donut.map((d) => <span key={d.name} className="flex items-center gap-1.5 capitalize"><span className="h-2.5 w-2.5 rounded-full" style={{ background: DONUT_COLORS[d.name] }} />{d.name}: {d.value}</span>)}</div>
      </Card>
      <Card className="p-5"><h2 className="font-semibold text-slate-900">Churn by contract (billing term)</h2>
        {data.byContract.length === 0 ? <EmptyState title="No contract breakdown yet" body="Contract data appears once customers are scored." /> :
        <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.byContract}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="contract" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} /><Tooltip formatter={(v) => [typeof v === 'number' && v <= 1 ? `${(v * 100).toFixed(1)}%` : v, 'Churn rate']} /><Bar dataKey="churnRate" fill="#4F46E5" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>}
      </Card>
    </div>
    <Card className="p-5"><h2 className="font-semibold text-slate-900">Average churn risk trend</h2>
      {trend.length === 0 ? <EmptyState title="No prediction history yet" body="The trend line appears after predictions have been made on different days." /> :
      <div className="h-64"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend}><CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" /><XAxis dataKey="date" tick={{ fontSize: 12 }} /><YAxis tick={{ fontSize: 12 }} unit="%" /><Tooltip formatter={(v) => [`${v}%`, 'Avg risk']} /><Line type="monotone" dataKey="avgRisk" stroke="#10B981" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>}
    </Card>
    <Card className="p-5"><div className="mb-3 flex items-center justify-between"><h2 className="font-semibold text-slate-900">High-risk customers</h2><Link to="/customers?risk=high" className="text-sm font-semibold text-indigo-600 hover:underline">View all</Link></div>
      {data.topRisk.length === 0 ? <EmptyState title="No high-risk customers" body="Good news — nobody is currently flagged high risk." /> :
      <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="py-2 pr-2 font-medium">Customer</th><th className="py-2 pr-2 font-medium">Contract</th><th className="py-2 pr-2 font-medium">Monthly revenue</th><th className="py-2 pr-2 font-medium">Risk</th><th className="py-2 font-medium">Churn probability</th></tr></thead>
      <tbody>{data.topRisk.map((c) => <tr key={c._id || c.id || c.email} className="border-b last:border-0 hover:bg-slate-50"><td className="py-2.5 pr-2 font-medium text-slate-800">{c.name || '—'}<span className="block text-xs font-normal text-slate-500">{c.email || ''}</span></td><td className="py-2.5 pr-2">{c.Contract || c.contract || '—'}</td><td className="py-2.5 pr-2">{fmtMoney(c.MonthlyCharges ?? c.monthlyRevenue ?? 0)}</td><td className="py-2.5 pr-2"><RiskBadge level={c.riskLevel || c.risk || 'high'} /></td><td className="py-2.5">{fmtPct(c.churnProbability ?? c.probability ?? 0)}</td></tr>)}</tbody></table></div>}
    </Card></>}
  </div>
}
