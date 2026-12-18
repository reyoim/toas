const rawBase = String(import.meta.env.VITE_API_BASE || '').trim()
const API_BASE = rawBase.replace(/\/+$/, '')

async function request(path) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal
    })
    if (!response.ok) {
      throw new Error(`请求失败（${response.status}）`)
    }
    return await response.json()
  } finally {
    clearTimeout(timer)
  }
}

export function fetchSiteConfig() {
  return request('/api/site/config')
}

export function fetchReleases() {
  return request('/api/site/releases')
}

export function fetchShownRelease() {
  return request('/api/site/releases/show')
}

export function fetchCurrentRelease() {
  return request('/api/site/releases/current')
}

export function fetchReleaseDetail(versionName) {
  return request(`/api/site/releases/${encodeURIComponent(versionName)}`)
}

export function fetchTechFeatures() {
  return request('/api/site/tech')
}
