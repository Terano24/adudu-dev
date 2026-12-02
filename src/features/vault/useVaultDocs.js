import { useCallback, useEffect, useState } from 'react'
import { api } from '../../services/api.js'

/** Dokumen Vault dari server, dengan aksi tambah/ubah/hapus/unggah berkas. */
export function useVaultDocs() {
  const [docs, setDocs] = useState(/** @type {any[] | null} */ (null))
  const [error, setError] = useState(null)

  const load = useCallback(async () => {
    const result = await api('/vault/docs')
    if (result.success) {
      setDocs(result.docs)
      setError(null)
    } else setError(result.error)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const replace = (doc) =>
    setDocs((current) => {
      const rest = (current || []).filter((d) => d.id !== doc.id)
      return [doc, ...rest]
    })

  /** Simpan metadata lalu (opsional) unggah PDF. */
  const save = useCallback(async (id, fields, file) => {
    const result = id
      ? await api(`/vault/docs/${encodeURIComponent(id)}`, { method: 'PATCH', body: fields })
      : await api('/vault/docs', { method: 'POST', body: fields })
    if (!result.success) return result
    replace(result.doc)
    if (!file) return result
    const upload = await api(
      `/vault/docs/${encodeURIComponent(result.doc.id)}/file?name=${encodeURIComponent(file.name)}`,
      { method: 'PUT', body: file, raw: 'application/pdf' }
    )
    if (!upload.success) return { ...upload, doc: result.doc, partial: true }
    replace(upload.doc)
    return upload
  }, [])

  const update = useCallback(async (id, fields) => {
    const result = await api(`/vault/docs/${encodeURIComponent(id)}`, { method: 'PATCH', body: fields })
    if (result.success) replace(result.doc)
    return result
  }, [])

  const removeFile = useCallback(async (id) => {
    const result = await api(`/vault/docs/${encodeURIComponent(id)}/file`, { method: 'DELETE' })
    if (result.success) replace(result.doc)
    return result
  }, [])

  const remove = useCallback(async (id) => {
    const result = await api(`/vault/docs/${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (result.success) setDocs((current) => (current || []).filter((d) => d.id !== id))
    return result
  }, [])

  const removeSamples = useCallback(async () => {
    const result = await api('/vault/samples', { method: 'DELETE' })
    if (result.success) setDocs((current) => (current || []).filter((d) => !d.isSample))
    return result
  }, [])

  return { docs, error, reload: load, save, update, remove, removeFile, removeSamples, setDocs }
}
