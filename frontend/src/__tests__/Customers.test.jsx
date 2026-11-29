import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import Customers from '../pages/Customers'
import api from '../lib/api'

vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn(), interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } }, API_URL: 'http://localhost:5001', apiErrorMessage: (e, f) => f }))
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Tester', email: 't@test.dev', role: 'user' } }) }))

const ROWS = [
  { _id: 'c1', name: 'Aarav Sharma', email: 'aarav@example.com', company: 'Demo Telco Co', Contract: 'Month-to-month', tenure: 2, MonthlyCharges: 89.1, riskLevel: 'high', churnProbability: 0.7115 },
  { _id: 'c2', name: 'Ananya Mehta', email: 'ananya@example.com', company: 'Demo Telco Co', Contract: 'One year', tenure: 45, MonthlyCharges: 42.3, riskLevel: 'low', churnProbability: 0.216 },
]

describe('Customers list with the real backend envelope', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockImplementation((url) => {
      if (url.startsWith('/api/customers')) {
        return Promise.resolve({ data: { success: true, data: ROWS, pagination: { page: 1, limit: 20, total: 2, pages: 1 } } })
      }
      return Promise.resolve({ data: { success: true, data: {} } })
    })
  })

  it('renders rows and the total from the real envelope (not the empty state)', async () => {
    render(<MemoryRouter><Customers /></MemoryRouter>)
    expect(await screen.findByText('Aarav Sharma')).toBeInTheDocument()
    expect(screen.getByText('Ananya Mehta')).toBeInTheDocument()
    expect(screen.getByText('2 customers')).toBeInTheDocument()
    expect(screen.getByText('71%')).toBeInTheDocument()
  })

  it('shows the detail drawer with real prediction + factors on row click', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    vi.mocked(api.get).mockImplementation((url) => {
      if (url === '/api/customers/c1') {
        return Promise.resolve({ data: { success: true, data: { ...ROWS[0], latestPrediction: { churnProbability: 0.7115, riskLevel: 'high', topFactors: [{ feature: 'Contract_Month-to-month', contribution: 0.4384, value: 1 }] } } } })
      }
      if (url === '/api/customers/c1/actions') {
        return Promise.resolve({ data: { success: true, data: { suggested: [{ title: 'Offer annual-plan discount', description: 'Month-to-month + high risk' }], actions: [] } } })
      }
      return Promise.resolve({ data: { success: true, data: ROWS, pagination: { page: 1, limit: 20, total: 2, pages: 1 } } })
    })
    render(<MemoryRouter><Customers /></MemoryRouter>)
    await userEvent.click(await screen.findByText('Aarav Sharma'))
    expect(await screen.findByText('Top churn factors')).toBeInTheDocument()
    expect(screen.getByText('Contract_Month-to-month')).toBeInTheDocument()
    expect(screen.getByText('Suggested playbook')).toBeInTheDocument()
    expect(screen.getByText('Offer annual-plan discount')).toBeInTheDocument()
  })
})
