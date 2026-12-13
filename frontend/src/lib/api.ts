import axios from 'axios'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000'

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export const authApi = {
  register: (data: { name: string; email: string; password: string }) =>
    api.post('/api/auth/register', data),
  login: (data: { email: string; password: string }) =>
    api.post('/api/auth/login', data),
  me: () => api.get('/api/auth/me'),
}

export const eventsApi = {
  list: (params?: any) => api.get('/api/events', { params }),
  search: (params: any) => api.get('/api/events/search', { params }),
  create: (data: any) => api.post('/api/events', data),
  update: (id: number, data: any) => api.put(`/api/events/${id}`, data),
  delete: (id: number) => api.delete(`/api/events/${id}`),
  book: (id: number, tickets: number) => api.post(`/api/events/${id}/book`, { tickets }),
  addSeats: (id: number, seats: number) => api.post(`/api/events/${id}/add-seats`, { seats }),
}

export const bookingsApi = {
  myBookings: () => api.get('/api/bookings/me'),
  cancel: (id: number) => api.post(`/api/bookings/${id}/cancel`),
}

export default api
