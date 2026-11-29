import React from 'react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api, { apiErrorMessage } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { Card, Skeleton, EmptyState, ErrorState, DemoLabel, RiskBadge, Field, inputCls, btnPrimary, btnSecondary } from '../components/ui'

const CONTRACTS = ['Month-to-month', 'One year', 'Two year']
const YES_NO = ['Yes', 'No']
function label(k) { return { tenure: 'Tenure (months)', MonthlyCharges: 'Monthly charges ($)', TotalCharges: 'Total charges ($)', Contract: 'Contract (billing term)', PaymentMethod: 'Payment method', InternetService: 'Internet service', OnlineSecurity: 'Online security', OnlineBackup: 'Online backup', DeviceProtection: 'Device protection', TechSupport: 'Priority support (TechSupport)', StreamingTV: 'Streaming TV', StreamingMovies: 'Streaming movies', PaperlessBilling: 'Paperless billing', gender: 'Gender', SeniorCitizen: 'Senior citizen', Partner: 'Partner', Dependents: 'Dependents', PhoneService: 'Phone service', MultipleLines: 'Multiple lines' }[k] || k }
const EMPTY_FORM = { name: '', email: '', company: '', tenure: 12, MonthlyCharges: 50, TotalCharges: 600, Contract: 'Month-to-month', PaymentMethod: 'Electronic check', InternetService: 'Fiber optic', OnlineSecurity: 'No', OnlineBackup: 'No', DeviceProtection: 'No', TechSupport: 'No', StreamingTV: 'No', StreamingMovies: 'No', PaperlessBilling: 'Yes', gender: 'Female', SeniorCitizen: 0, Partner: 'No', Dependents: 'No', PhoneService: 'Yes', MultipleLines: 'No' }

export default function Customers() {
  const [params, setParams] = useSearchParams()
  const { user } = useAuth()
  const [rows, setRows] = useState([]); const [total, setTotal] = useState(0); const [page, setPage] = useState(1)
  const [search, setSearch] = useState(''); const [risk, setRisk] = useState(params.get('risk') || ''); const [sort, setSort] = useState('risk_desc')
  const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const [selected, setSelected] = useState(null); const [detail, setDetail] = useState(null); const [detailLoading, setDetailLoading] = useState(false)
  const [actions, setActions] = useState([]); const [suggested, setSuggested] = useState([]); const [newAction, setNewAction] = useState(''); const [actionBusy, setActionBusy] = useState(false)
  const [showAdd, setShowAdd] = useState(false); const [form, setForm] = useState(EMPTY_FORM); const [formError, setFormError] = useState(''); const [formBusy, setFormBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const load = async (p = page) => {
    setLoading(true); setError('')
    try {
      // Sort values are the backend's keys (risk_desc, revenue_desc, name_asc,
      // newest) — the old labels (risk/revenue/tenure/name) silently fell back
      // to the backend default, so sorting never did what the label said.
      const r = await api.get('/api/customers', { params: { search: search || undefined, risk: risk || undefined, sort, page: p, limit: 20 } })
      // Real backend envelope: {success, data: [...], pagination: {total}}.
      // Previously this read d.customers/d.items, so the table was always empty.
      const d = r.data
      const list = Array.isArray(d) ? d : (d?.data || d?.customers || d?.items || [])
      setRows(list); setTotal(d?.pagination?.total ?? d?.total ?? d?.totalCount ?? list.length)
    } catch (err) { setError(apiErrorMessage(err, 'Failed to load customers.')) }
    finally { setLoading(false) }
  }
  useEffect(() => { const t = setTimeout(() => load(1), 300); return () => clearTimeout(t) }, [search, risk, sort]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(page) }, [page]) // eslint-disable-line react-hooks/exhaustive-deps
  const openDetail = async (c) => {
    setSelected(c); setDetail(null); setDetailLoading(true); setActions([]); setSuggested([])
    try {
      const [d, a] = await Promise.all([api.get(`/api/customers/${c._id || c.id}`), api.get(`/api/customers/${c._id || c.id}/actions`).catch(() => ({ data: [] }))])
      // Backend: GET customer -> {success, data: {...customer, latestPrediction}};
      // GET actions -> {success, data: {suggested, actions, latestPrediction}}.
      const cust = d.data?.data ?? d.data?.customer ?? d.data
      setDetail(cust)
      const abody = a.data?.data ?? a.data ?? {}
      const al = Array.isArray(abody) ? abody : abody.actions || []
      setActions(al); setSuggested(abody.suggested || [])
    } catch (err) { setNotice(apiErrorMessage(err, 'Could not load customer details.')) }
    finally { setDetailLoading(false) }
  }
  const predictOne = async () => {
    if (!selected) return; setNotice('')
    try { const r = await api.post(`/api/customers/${selected._id || selected.id}/predict`); const prob = r.data?.data?.prediction?.churnProbability ?? r.data?.data?.customer?.churnProbability ?? r.data?.churnProbability ?? 0; setNotice(`Prediction updated: ${Math.round(prob * 100)}% churn probability.`); await openDetail(selected); load() }
    catch (err) { setNotice(apiErrorMessage(err, 'Prediction failed.')) }
  }
  const addAction = async (e, titleOverride) => {
    if (e) e.preventDefault()
    const title = (titleOverride ?? newAction).trim()
    if (!title || !selected) return; setActionBusy(true)
    try { const r = await api.post(`/api/customers/${selected._id || selected.id}/actions`, { title, status: 'pending' }); const created = r.data?.data ?? r.data?.action ?? r.data; setActions((a) => [...a, created]); setSuggested((s) => s.filter((x) => (x.title || x) !== title)); setNewAction('') }
    catch (err) { setNotice(apiErrorMessage(err, 'Could not add the action.')) }
    finally { setActionBusy(false) }
  }
  const toggleAction = async (a) => {
    try { const r = await api.patch(`/api/actions/${a._id || a.id}`, { status: a.status === 'done' ? 'pending' : 'done' }); const upd = r.data?.data ?? r.data?.action ?? r.data; setActions((list) => list.map((x) => (x._id || x.id) === (a._id || a.id) ? { ...x, status: upd.status || (a.status === 'done' ? 'pending' : 'done') } : x)) }
    catch (err) { setNotice(apiErrorMessage(err, 'Could not update the action.')) }
  }
  const deleteCustomer = async (c) => {
    if (!window.confirm(`Delete ${c.name || c.email}? This cannot be undone.`)) return
    try { await api.delete(`/api/customers/${c._id || c.id}`); setNotice('Customer deleted.'); if (selected?._id === c._id) setSelected(null); load() }
    catch (err) { setNotice(apiErrorMessage(err, 'Delete failed — admin only.')) }
  }
  const submitAdd = async (e) => {
    e.preventDefault(); setFormError(''); setFormBusy(true)
    try { await api.post('/api/customers', { ...form, monthlyRevenue: form.MonthlyCharges }); setShowAdd(false); setForm(EMPTY_FORM); setNotice('Customer added. Run a prediction from the customer detail to score them.'); load(1) }
    catch (err) { setFormError(apiErrorMessage(err, 'Could not add the customer. Check the fields.')) }
    finally { setFormBusy(false) }
  }
  const prob = detail?.latestPrediction?.churnProbability ?? detail?.churnProbability ?? detail?.probability
  const factors = detail?.latestPrediction?.topFactors || detail?.topFactors || detail?.factors || []
  return <div className="space-y-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-slate-900">Customers</h1><p className="text-sm text-slate-500">Search, filter and score every customer.</p><DemoLabel /></div>
      <button onClick={() => setShowAdd(true)} className={btnPrimary}>+ Add customer</button>
    </div>
    {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <input className={`${inputCls} sm:max-w-xs`} placeholder="Search name, email or company…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search customers" />
      <select className={inputCls} value={risk} onChange={(e) => { setRisk(e.target.value); setParams(e.target.value ? { risk: e.target.value } : {}) }} aria-label="Filter by risk"><option value="">All risk levels</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select>
      <select className={inputCls} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort customers"><option value="risk_desc">Sort: highest risk</option><option value="revenue_desc">Sort: highest revenue</option><option value="newest">Sort: newest first</option><option value="name_asc">Sort: name A–Z</option></select>
      <span className="text-sm text-slate-500">{total} customer{total === 1 ? '' : 's'}</span>
    </Card>
    {loading ? <Card className="space-y-3 p-5"><Skeleton className="h-8" /><Skeleton className="h-8" /><Skeleton className="h-8" /></Card>
    : error ? <ErrorState message={error} onRetry={() => load()} />
    : rows.length === 0 ? <Card><EmptyState title="No customers yet — upload a CSV" body="Import a CSV on the Upload page, or add a customer manually." action={<button onClick={() => setShowAdd(true)} className={btnPrimary}>Add customer</button>} /></Card>
    : <Card className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="px-4 py-3 font-medium">Customer</th><th className="px-4 py-3 font-medium">Contract</th><th className="px-4 py-3 font-medium">Tenure</th><th className="px-4 py-3 font-medium">Monthly revenue</th><th className="px-4 py-3 font-medium">Risk</th><th className="px-4 py-3 font-medium">Churn prob.</th><th className="px-4 py-3 font-medium">Actions</th></tr></thead>
      <tbody>{rows.map((c) => <tr key={c._id || c.id || c.email} className="cursor-pointer border-b last:border-0 hover:bg-slate-50" onClick={() => openDetail(c)}>
        <td className="px-4 py-3 font-medium text-slate-800">{c.name || '—'}<span className="block text-xs font-normal text-slate-500">{c.email || ''}{c.company ? ` · ${c.company}` : ''}</span></td>
        <td className="px-4 py-3">{c.Contract || c.contract || '—'}</td><td className="px-4 py-3">{c.tenure ?? '—'} mo</td>
        <td className="px-4 py-3">${Number(c.MonthlyCharges ?? c.monthlyRevenue ?? 0).toLocaleString()}</td>
        <td className="px-4 py-3"><RiskBadge level={c.riskLevel || c.risk} /></td>
        <td className="px-4 py-3">{c.churnProbability != null || c.probability != null ? `${Math.round((c.churnProbability ?? c.probability) * 100)}%` : 'Not scored'}</td>
        <td className="px-4 py-3">{user?.role === 'admin' && <button onClick={(e) => { e.stopPropagation(); deleteCustomer(c) }} className="text-sm font-medium text-red-600 hover:underline">Delete</button>}</td>
      </tr>)}</tbody></table>
      <div className="flex items-center justify-between px-4 py-3 text-sm"><button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={btnSecondary}>Previous</button><span>Page {page}</span><button disabled={rows.length < 20} onClick={() => setPage((p) => p + 1)} className={btnSecondary}>Next</button></div>
    </Card>}
    {selected && <div className="fixed inset-0 z-40"><div className="absolute inset-0 bg-black/50" onClick={() => setSelected(null)} /><aside className="absolute inset-y-0 right-0 w-full max-w-lg overflow-y-auto bg-white p-6 shadow-xl" aria-label="Customer detail">
      <div className="flex items-start justify-between"><div><h2 className="text-lg font-bold text-slate-900">{selected.name || 'Customer'}</h2><p className="text-sm text-slate-500">{selected.email}{selected.company ? ` · ${selected.company}` : ''}</p></div><button onClick={() => setSelected(null)} aria-label="Close detail" className="rounded-lg border px-3 py-1.5 text-slate-600">✕</button></div>
      {detailLoading ? <div className="mt-5 space-y-3"><Skeleton className="h-20" /><Skeleton className="h-32" /></div> : detail && <>
        <div className="mt-5 rounded-xl bg-slate-50 p-4"><div className="flex items-center justify-between"><span className="text-sm font-medium text-slate-600">Churn probability</span><RiskBadge level={detail.riskLevel || detail.risk} /></div>
          <p className="mt-1 text-3xl font-bold text-slate-900">{prob != null ? `${Math.round(prob * 100)}%` : 'Not scored yet'}</p>
          <button onClick={predictOne} className={`${btnPrimary} mt-3`}>Run prediction</button></div>
        <h3 className="mt-6 font-semibold text-slate-900">Top churn factors</h3>
        {factors.length === 0 ? <p className="mt-2 text-sm text-slate-500">No factors yet — run a prediction to see what drives this customer&apos;s risk.</p> :
        <ul className="mt-2 space-y-2">{factors.map((f, i) => { const name = f.feature || f.name || f.factor; /* Backend topFactors carry `contribution` (importance x deviation). The old code read f.value (the raw feature value, e.g. tenure=2), so the bars were nonsense. */ const val = Number(f.contribution ?? f.importance ?? f.score ?? 0); const pct = Math.min(100, Math.round(val * 100)); return <li key={i}><div className="flex justify-between text-sm"><span className="font-medium text-slate-700">{name}</span><span className="text-slate-500">{pct}%</span></div><div className="mt-1 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-indigo-600" style={{ width: `${Math.min(100, pct)}%` }} /></div></li> })}</ul>}
        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">{['tenure','MonthlyCharges','TotalCharges','Contract','InternetService','PaymentMethod','TechSupport','OnlineSecurity'].map((k) => <div key={k} className="rounded-lg border border-slate-200 px-3 py-2"><span className="block text-xs text-slate-500">{label(k)}</span><span className="font-medium">{String(detail[k] ?? selected[k] ?? '—')}</span></div>)}</div>
        {suggested.length > 0 && <div><h3 className="mt-6 font-semibold text-slate-900">Suggested playbook</h3>
        <p className="mt-1 text-xs text-slate-500">Suggested from this customer&apos;s top churn factors. Tap Add to track one.</p>
        <ul className="mt-2 space-y-2">{suggested.map((s, i) => { const title = typeof s === 'string' ? s : s.title; const desc = typeof s === 'string' ? '' : s.description || ''; return <li key={i} className="flex items-start justify-between gap-3 rounded-lg border border-indigo-100 bg-indigo-50/60 px-3 py-2 text-sm"><span><span className="font-medium text-slate-800">{title}</span>{desc && <span className="block text-xs text-slate-500">{desc}</span>}</span><button onClick={() => addAction(null, title)} disabled={actionBusy} className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white">Add</button></li> })}</ul></div>}
        <h3 className="mt-6 font-semibold text-slate-900">Retention actions</h3>
        {actions.length === 0 ? <p className="mt-2 text-sm text-slate-500">No retention actions yet. Add one below, or use a suggestion from the top factors (for example, offer an annual-plan discount when the contract is month-to-month).</p> :
        <ul className="mt-2 space-y-2">{actions.map((a) => <li key={a._id || a.id} className="flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm"><input type="checkbox" checked={a.status === 'done'} onChange={() => toggleAction(a)} aria-label={`Mark ${a.title} done`} /><span className={a.status === 'done' ? 'line-through text-slate-400' : ''}>{a.title}</span><span className="ml-auto text-xs capitalize text-slate-500">{a.status}</span></li>)}</ul>}
        <form onSubmit={addAction} className="mt-3 flex gap-2"><input className={inputCls} value={newAction} onChange={(e) => setNewAction(e.target.value)} placeholder="Add a retention action…" aria-label="New retention action" /><button type="submit" disabled={actionBusy || !newAction.trim()} className={btnPrimary}>Add</button></form>
      </>}
    </aside></div>}
    {showAdd && <div className="fixed inset-0 z-40 flex items-center justify-center p-4"><div className="absolute inset-0 bg-black/50" onClick={() => setShowAdd(false)} /><div className="relative max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
      <h2 className="text-lg font-bold text-slate-900">Add customer</h2><p className="text-sm text-slate-500">Fields match the churn model&apos;s feature schema.</p>
      <form onSubmit={submitAdd} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Name"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></Field>
        <Field label="Email"><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
        <Field label="Company"><input className={inputCls} value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} /></Field>
        <Field label="Tenure (months)"><input type="number" min="0" className={inputCls} value={form.tenure} onChange={(e) => setForm({ ...form, tenure: Number(e.target.value) })} /></Field>
        <Field label="Monthly charges ($)"><input type="number" min="0" step="0.01" className={inputCls} value={form.MonthlyCharges} onChange={(e) => setForm({ ...form, MonthlyCharges: Number(e.target.value) })} /></Field>
        <Field label="Total charges ($)"><input type="number" min="0" step="0.01" className={inputCls} value={form.TotalCharges} onChange={(e) => setForm({ ...form, TotalCharges: Number(e.target.value) })} /></Field>
        <Field label="Contract"><select className={inputCls} value={form.Contract} onChange={(e) => setForm({ ...form, Contract: e.target.value })}>{CONTRACTS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Internet service"><select className={inputCls} value={form.InternetService} onChange={(e) => setForm({ ...form, InternetService: e.target.value })}>{['DSL', 'Fiber optic', 'No'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Payment method"><select className={inputCls} value={form.PaymentMethod} onChange={(e) => setForm({ ...form, PaymentMethod: e.target.value })}>{['Electronic check', 'Mailed check', 'Bank transfer (automatic)', 'Credit card (automatic)'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Gender"><select className={inputCls} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>{['Female', 'Male'].map((c) => <option key={c}>{c}</option>)}</select></Field>
        {[['OnlineSecurity', 'Online security'], ['OnlineBackup', 'Online backup'], ['DeviceProtection', 'Device protection'], ['TechSupport', 'Priority support'], ['StreamingTV', 'Streaming TV'], ['StreamingMovies', 'Streaming movies'], ['PaperlessBilling', 'Paperless billing'], ['Partner', 'Partner'], ['Dependents', 'Dependents'], ['PhoneService', 'Phone service'], ['MultipleLines', 'Multiple lines']].map(([k, l]) => <Field key={k} label={l}><select className={inputCls} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}>{YES_NO.map((c) => <option key={c}>{c}</option>)}</select></Field>)}
        <Field label="Senior citizen"><select className={inputCls} value={form.SeniorCitizen} onChange={(e) => setForm({ ...form, SeniorCitizen: Number(e.target.value) })}><option value={0}>No</option><option value={1}>Yes</option></select></Field>
        {formError && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 sm:col-span-2">{formError}</p>}
        <div className="flex gap-2 sm:col-span-2"><button type="submit" disabled={formBusy} className={btnPrimary}>{formBusy ? 'Adding…' : 'Add customer'}</button><button type="button" onClick={() => setShowAdd(false)} className={btnSecondary}>Cancel</button></div>
      </form>
    </div></div>}
  </div>
}
