const BASE = '/api'
const TOKEN_KEY = 'yobu_admin_token'

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* ignore */
  }
}

async function request(path, { method = 'GET', body, token, formData } = {}) {
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  if (body) headers['Content-Type'] = 'application/json'

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: formData || (body ? JSON.stringify(body) : undefined),
  })

  let payload = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    const error = new Error(payload?.error || `Erreur ${response.status}`)
    error.status = response.status
    throw error
  }
  return payload
}

export const api = {
  async products(params = {}) {
    const query = new URLSearchParams()
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') query.set(key, value)
    }
    const suffix = query.toString() ? `?${query.toString()}` : ''
    return request(`/products${suffix}`)
  },
  product(idOrSlug) {
    return request(`/products/${encodeURIComponent(idOrSlug)}`)
  },
  adminProducts(token) {
    return request('/admin/products', { token })
  },
  setProductStatus(id, status, token) {
    return request(`/products/${id}/status`, { method: 'POST', body: { status }, token })
  },
  approveAll(token) {
    return request('/products/approve-all', { method: 'POST', token })
  },
  categories() {
    return request('/categories')
  },
  login(password) {
    return request('/login', { method: 'POST', body: { password } })
  },
  createProduct(body, token) {
    return request('/products', { method: 'POST', body, token })
  },
  updateProduct(id, body, token) {
    return request(`/products/${id}`, { method: 'PUT', body, token })
  },
  deleteProduct(id, token) {
    return request(`/products/${id}`, { method: 'DELETE', token })
  },
  uploadImage(file, token) {
    const formData = new FormData()
    formData.append('image', file)
    return request('/upload', { method: 'POST', formData, token })
  },
  syncStatus(token) {
    return request('/sync/status', { token })
  },
  sync(token, full = false) {
    return request('/sync', { method: 'POST', body: { full }, token })
  },
  adminOrders(token) {
    return request('/admin/orders', { token })
  },
  setOrderStatus(id, status, token) {
    return request(`/admin/orders/${id}`, { method: 'PATCH', body: { status }, token })
  },
  deleteOrder(id, token) {
    return request(`/admin/orders/${id}`, { method: 'DELETE', token })
  },
  reset(token) {
    return request('/products/reset', { method: 'POST', token })
  },
}
