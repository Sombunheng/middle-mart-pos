
import axios from 'axios'

// The API runs on port 8000 of the same computer that serves this page, so it
// also works from phones on the shop Wi-Fi (e.g. http://192.168.1.20:5173).
export const API_BASE_URL = `${window.location.protocol}//${window.location.hostname}:8000`

// Turn a stored path like /uploads/products/1.jpg into a full URL
export function fileUrl(path: string | null | undefined): string | null {
  if (!path) return null
  return /^https?:\/\//.test(path) ? path : `${API_BASE_URL}${path}`
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Automatically attach JWT token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token')

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }

  return config
})

export default api
