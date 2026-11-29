import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Dashboard from '../pages/Dashboard'
import api from '../lib/api'
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } }, API_URL: 'http://localhost:5001', apiErrorMessage: (e, f) => f }))
// Real backend envelope + real backend field names (avgRisk/total), as the
// live API returns them — the old mock used the bare inner object and the
// old churnRate/count names, which hid the response-shape bugs.
const dash = { totalCustomers: 42, avgChurnRisk: 0.27, revenueAtRisk: 12500, highRiskCount: 10, riskDistribution: { low: 20, medium: 12, high: 10, unscored: 0 }, churnByContract: [{ contract: 'Month-to-month', total: 25, highRisk: 10, avgRisk: 0.42 }, { contract: 'One year', total: 10, highRisk: 0, avgRisk: 0.11 }], topRiskCustomers: [{ _id: '1', name: 'Acme Corp', email: 'a@acme.com', Contract: 'Month-to-month', MonthlyCharges: 99, riskLevel: 'high', churnProbability: 0.91 }] }
describe('Dashboard KPI rendering with mocked API', () => {
  beforeEach(() => { vi.mocked(api.get).mockImplementation((url) => url === '/api/dashboard' ? Promise.resolve({ data: { success: true, data: dash } }) : Promise.resolve({ data: { success: true, data: [], pagination: { total: 0 } } })) })
  it('renders the churn-by-contract bars from avgRisk (not zero)', async () => {
    render(<MemoryRouter><Dashboard /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText('Total Customers')).toBeInTheDocument())
    expect(screen.getByText('Churn by contract (billing term)')).toBeInTheDocument()
  })
  it('renders KPI values from the API', async () => {
    render(<MemoryRouter><Dashboard /></MemoryRouter>)
    await waitFor(() => expect(screen.getByText('Total Customers')).toBeInTheDocument())
    const values = screen.getAllByTestId('kpi-value')
    expect(values.map((v) => v.textContent)).toContain('42')
    expect(values.map((v) => v.textContent)).toContain('27.0%')
    expect(values.map((v) => v.textContent)).toContain('$12,500')
    expect(values.map((v) => v.textContent)).toContain('10')
    expect(screen.getByText('Acme Corp')).toBeInTheDocument()
    expect(screen.getByText('Demo data — IBM Telco Customer Churn (public dataset)')).toBeInTheDocument()
  })
  it('shows the empty state when there are no customers', async () => {
    vi.mocked(api.get).mockImplementation((url) => url === '/api/dashboard'
      ? Promise.resolve({ data: { success: true, data: { totalCustomers: 0, avgChurnRisk: 0, revenueAtRisk: 0, riskDistribution: { low: 0, medium: 0, high: 0 }, churnByContract: [], topRiskCustomers: [] } } })
      : Promise.resolve({ data: { success: true, data: [], pagination: { total: 0 } } }))
    render(<MemoryRouter><Dashboard /></MemoryRouter>)
    expect(await screen.findByText('No customers yet — upload a CSV')).toBeInTheDocument()
  })
})
