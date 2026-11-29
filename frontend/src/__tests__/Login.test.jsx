import React from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Login from '../pages/Login'
import { AuthProvider } from '../context/AuthContext'
vi.mock('../lib/api', () => ({ default: { get: vi.fn(), post: vi.fn(), interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } } }, API_URL: 'http://localhost:5001', apiErrorMessage: (e, f) => f }))
function renderLogin() { return render(<AuthProvider><MemoryRouter><Login /></MemoryRouter></AuthProvider>) }
describe('Login form validation', () => {
  it('shows required errors when submitted empty', async () => {
    const u = userEvent.setup(); renderLogin()
    await u.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText('Email is required')).toBeInTheDocument()
    expect(screen.getByText('Password is required')).toBeInTheDocument()
  })
  it('shows an invalid-email error', async () => {
    const u = userEvent.setup(); renderLogin()
    await u.type(screen.getByPlaceholderText('you@company.com'), 'not-an-email')
    await u.type(screen.getByPlaceholderText('At least 8 characters'), 'password123')
    await u.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument()
  })
  it('shows a short-password error', async () => {
    const u = userEvent.setup(); renderLogin()
    await u.type(screen.getByPlaceholderText('you@company.com'), 'a@b.com')
    await u.type(screen.getByPlaceholderText('At least 8 characters'), 'short')
    await u.click(screen.getByRole('button', { name: /sign in/i }))
    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument()
  })
})
