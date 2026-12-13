const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/$/, '')

function errorText(value) {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return value.map(errorText).filter(Boolean).join('. ')
  if (typeof value?.msg !== 'string') return ''
  const field = Array.isArray(value.loc) ? value.loc.at(-1) : null
  return typeof field === 'string' ? `${field.replaceAll('_', ' ')}: ${value.msg}` : value.msg
}

export async function apiRequest(path, options = {}, fallbackMessage = 'The request could not be completed.') {
  const headers = new Headers(options.headers || {})

  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json')
  }

  const token = window.localStorage.getItem('access_token')
  if (token) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })

  const contentType = response.headers.get('content-type') || ''
  let data = null
  if (contentType.includes('application/json') || contentType.includes('+json')) {
    try {
      data = await response.json()
    } catch (error) {
      if (response.ok) throw error
    }
  } else if (!response.ok && contentType.includes('text/plain')) {
    data = await response.text()
  }

  if (!response.ok) {
    const detail = errorText(data?.detail ?? data?.message ?? data) || fallbackMessage
    const error = new Error(detail)
    const fields = data && typeof data === 'object' ? data : {}
    error.response = { data: { ...fields, detail } }
    error.status = response.status
    throw error
  }

  return data
}
