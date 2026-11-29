import axios from 'axios'
export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001'
const api = axios.create({ baseURL: API_URL, timeout: 30000 })
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('churnguard_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !window.location.pathname.includes('/login')) {
      localStorage.removeItem('churnguard_token')
      localStorage.removeItem('churnguard_user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)
export default api
export function apiErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  return err?.response?.data?.message || err?.response?.data?.error || err?.message || fallback
}
