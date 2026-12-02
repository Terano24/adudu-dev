/**
 * Klien API. Semua request membawa cookie sesi dan header keamanan X-SenaFlow.
 * Hasil gagal dikembalikan sebagai { success: false, error, ... }, bukan dilempar,
 * supaya UI bisa menampilkan alasannya.
 */
/**
 * @param {string} path
 * @param {{ method?: string, body?: any, raw?: string }} [options] `raw` = Content-Type untuk body biner.
 * @returns {Promise<Record<string, any> & { success: boolean, error?: string }>}
 */
export async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = { 'X-SenaFlow': '1' }
  if (body !== undefined && !raw) headers['Content-Type'] = 'application/json'
  if (raw) headers['Content-Type'] = raw
  try {
    const response = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'same-origin',
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    })
    const isJson = response.headers.get('content-type')?.includes('application/json')
    const data = isJson ? await response.json() : {}
    if (response.status === 401 && path !== '/auth/me' && path !== '/auth/login') {
      window.dispatchEvent(new CustomEvent('senaflow:unauthorized'))
    }
    if (!response.ok) {
      return { success: false, status: response.status, error: data.error || `Permintaan gagal (${response.status}).`, ...data }
    }
    return { success: true, ...data }
  } catch {
    return { success: false, offline: true, error: 'Tidak dapat terhubung ke server. Periksa koneksi Anda.' }
  }
}
