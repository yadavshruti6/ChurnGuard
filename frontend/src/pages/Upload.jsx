import React from 'react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { apiErrorMessage } from '../lib/api'
import { Card, DemoLabel, btnPrimary, btnSecondary } from '../components/ui'
export default function Upload() {
  const [file, setFile] = useState(null); const [drag, setDrag] = useState(false)
  const [uploading, setUploading] = useState(false); const [result, setResult] = useState(null); const [error, setError] = useState('')
  const inputRef = useRef(null)
  const pick = (f) => { setError(''); setResult(null); if (!f) return; if (!/\.csv$/i.test(f.name)) { setError('Please choose a .csv file.'); return } setFile(f) }
  const upload = async () => {
    if (!file) { setError('Choose a CSV file first.'); return }
    setUploading(true); setError(''); setResult(null)
    try {
      const fd = new FormData(); fd.append('file', file)
      const r = await api.post('/api/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      // Real backend envelope: {success, data: {imported, predicted, errors}}.
      // Previously the envelope itself was stored, so the page showed "Imported 0".
      setResult(r.data?.data ?? r.data)
    } catch (err) { setError(apiErrorMessage(err, 'Upload failed. Check the CSV columns and try again.')) }
    finally { setUploading(false) }
  }
  const downloadSample = async () => {
    try {
      const r = await api.get('/api/upload/sample', { responseType: 'blob' })
      const url = URL.createObjectURL(new Blob([r.data], { type: 'text/csv' })); const a = document.createElement('a'); a.href = url; a.download = 'churnguard-sample.csv'; a.click(); URL.revokeObjectURL(url)
    } catch (err) { setError(apiErrorMessage(err, 'Could not download the sample CSV.')) }
  }
  const imported = result?.imported ?? result?.importedCount ?? result?.count
  const errors = result?.errors || result?.rowErrors || []
  return <div className="space-y-5">
    <div><h1 className="text-2xl font-bold text-slate-900">Upload customers</h1><p className="text-sm text-slate-500">Import a CSV of customers. After import, ChurnGuard automatically scores every row with the ML model.</p><DemoLabel /></div>
    <Card className="p-5">
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]) }}
        onClick={() => inputRef.current?.click()} className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-12 text-center transition ${drag ? 'border-indigo-500 bg-indigo-50' : 'border-slate-300 hover:border-indigo-400'}`}>
        <p className="text-3xl">⬆</p>
        <p className="mt-2 font-semibold text-slate-800">{file ? file.name : 'Drag & drop your CSV here, or click to browse'}</p>
        <p className="mt-1 text-sm text-slate-500">CSV with the feature columns + name, email, company. Max file size is set by the server.</p>
        <input ref={inputRef} type="file" accept=".csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button onClick={upload} disabled={!file || uploading} className={btnPrimary}>{uploading ? 'Uploading & scoring…' : 'Upload & score'}</button>
        <button onClick={downloadSample} className={btnSecondary}>Download sample CSV</button>
        {file && <button onClick={() => setFile(null)} className={btnSecondary}>Clear file</button>}
      </div>
    </Card>
    <Card className="p-5"><h2 className="font-semibold text-slate-900">Expected columns</h2>
      <p className="mt-1 text-sm text-slate-500">name, email, company, tenure, MonthlyCharges, TotalCharges, Contract, PaymentMethod, InternetService, OnlineSecurity, OnlineBackup, DeviceProtection, TechSupport, StreamingTV, StreamingMovies, PaperlessBilling, gender, SeniorCitizen, Partner, Dependents, PhoneService, MultipleLines</p>
      <p className="mt-2 text-sm text-slate-500">Contract must be Month-to-month, One year or Two year. The sample CSV contains 5 real rows from the IBM Telco dataset, mapped with name/email columns.</p>
    </Card>
    {result && <Card className="p-5"><h2 className="font-semibold text-slate-900">Import results</h2>
      <p className="mt-2 text-sm text-slate-700">Imported <strong>{imported ?? 0}</strong> customer{imported === 1 ? '' : 's'}{result.predicted != null ? ` · ${result.predicted} scored` : ''}.</p>
      {errors.length > 0 && <><p className="mt-3 text-sm font-medium text-red-700">{errors.length} row{errors.length === 1 ? '' : 's'} failed:</p><ul className="mt-1 max-h-48 list-disc overflow-y-auto pl-5 text-sm text-red-600">{errors.map((e, i) => <li key={i}>{typeof e === 'string' ? e : `Row ${e.row ?? e.index ?? i + 1}: ${Array.isArray(e.errors) ? e.errors.join('; ') : (e.message || e.error || JSON.stringify(e))}`}</li>)}</ul></>}
      <Link to="/customers" className={`${btnPrimary} mt-4`}>View customers</Link>
    </Card>}
  </div>
}
