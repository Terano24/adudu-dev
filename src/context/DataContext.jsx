import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useLocalStorage } from '../hooks/index.js'
import { SEED_TELEMETRY_RUNS, SEED_VAULT_DOCUMENTS } from '../data/seedData.js'
import { api } from '../services/api.js'
import { useAuth } from './AuthContext.jsx'

const DataContext = createContext(null)

/** @type {Record<string, any[]>} */
const EMPTY_BOARD = { cards: [], backlogItems: [], epics: [], sprints: [], dodTemplate: [], users: [] }

/**
 * Data Board dan Backlog dari server (/api). Setiap aksi mengembalikan
 * { success, error?, reasons? } dan memperbarui data dengan snapshot terbaru dari server.
 * Izin dan aturan bisnis ditegakkan di server (server/routes/board.js).
 */
export function DataProvider({ children }) {
  const { user } = useAuth()
  const [board, setBoard] = useState(/** @type {Record<string, any>} */ (EMPTY_BOARD))
  const [status, setStatus] = useState('idle') // idle | loading | ready | error
  const [loadError, setLoadError] = useState(null)

  // Telemetry dan Vault masih memakai data lokal sampai PBI-014 dan PBI-018.
  const [telemetryRuns] = useState(SEED_TELEMETRY_RUNS)
  const [vaultDocs, setVaultDocs] = useLocalStorage('antasena_vault_docs', SEED_VAULT_DOCUMENTS)

  const reload = useCallback(async () => {
    const result = await api('/board')
    if (result.success) {
      const { success: _ok, ...data } = result
      setBoard(data)
      setStatus('ready')
      setLoadError(null)
    } else {
      setStatus((current) => (current === 'ready' ? current : 'error'))
      setLoadError(result.error)
    }
    return result
  }, [])

  useEffect(() => {
    if (!user) {
      setBoard(EMPTY_BOARD)
      setStatus('idle')
      return undefined
    }
    setStatus('loading')
    reload()
    // Ambil perubahan dari pengguna lain saat tab kembali aktif.
    const onFocus = () => document.visibilityState === 'visible' && reload()
    document.addEventListener('visibilitychange', onFocus)
    return () => document.removeEventListener('visibilitychange', onFocus)
  }, [user, reload])

  /** Menjalankan aksi ke server lalu memakai snapshot Board yang dikembalikan. */
  const mutate = useCallback(async (path, options) => {
    const result = await api(path, options)
    if (result.board) setBoard(result.board)
    return result
  }, [])

  const actions = useMemo(
    () => ({
      reload,
      addCard: (data) => mutate('/cards', { method: 'POST', body: data }),
      updateCard: (id, data) => mutate(`/cards/${encodeURIComponent(id)}`, { method: 'PATCH', body: data }),
      moveCard: (id, to) => mutate(`/cards/${encodeURIComponent(id)}/move`, { method: 'POST', body: { to } }),
      deleteCard: (id) => mutate(`/cards/${encodeURIComponent(id)}`, { method: 'DELETE' }),
      addComment: (id, text, parentId) =>
        mutate(`/cards/${encodeURIComponent(id)}/comments`, { method: 'POST', body: { text, parentId } }),
      deleteComment: (_cardId, commentId) => mutate(`/comments/${commentId}`, { method: 'DELETE' }),
      upsertReview: (id, rating, note) =>
        mutate(`/cards/${encodeURIComponent(id)}/review`, { method: 'PUT', body: { rating, note } }),
      decideApproval: (id, decision, reason) =>
        mutate(`/cards/${encodeURIComponent(id)}/approval`, { method: 'POST', body: { decision, reason } }),
      toggleDodItem: (id, itemId) =>
        mutate(`/cards/${encodeURIComponent(id)}/dod/${encodeURIComponent(itemId)}`, { method: 'POST' }),
      addDodItem: (text) => mutate('/dod-items', { method: 'POST', body: { text } }),
      updateDodItem: (id, text) => mutate(`/dod-items/${encodeURIComponent(id)}`, { method: 'PATCH', body: { text } }),
      removeDodItem: (id) => mutate(`/dod-items/${encodeURIComponent(id)}`, { method: 'DELETE' }),
      addDependency: (id, dependsOnId) =>
        mutate(`/cards/${encodeURIComponent(id)}/dependencies`, { method: 'POST', body: { dependsOnId } }),
      removeDependency: (id, depId) =>
        mutate(`/cards/${encodeURIComponent(id)}/dependencies/${encodeURIComponent(depId)}`, { method: 'DELETE' }),
      addBacklogItem: (data) => mutate('/backlog', { method: 'POST', body: data }),
      updateBacklogPriority: (id, priority) =>
        mutate(`/backlog/${encodeURIComponent(id)}/priority`, { method: 'PATCH', body: { priority } }),
      resetToSeed: () => mutate('/dev/reset', { method: 'POST' }),
    }),
    [mutate, reload]
  )

  // Vault lokal (dipindah ke server di PBI-018).
  const vaultActions = useMemo(
    () => ({
      addVaultDoc: (data) => {
        const nextNumber = Math.max(0, ...vaultDocs.map((d) => Number(String(d.id).split('-')[1]) || 0)) + 1
        const doc = { status: 'Verified', tags: [], ...data, id: `DOC-${String(nextNumber).padStart(3, '0')}` }
        setVaultDocs((prev) => [doc, ...prev])
        return { success: true, doc }
      },
      deleteVaultDoc: (id) => {
        setVaultDocs((prev) => prev.filter((d) => d.id !== id))
        return { success: true }
      },
    }),
    [vaultDocs, setVaultDocs]
  )

  const value = useMemo(
    () => ({
      ...board,
      boardCards: board.cards,
      backlogItems: board.backlogItems,
      status,
      loadError,
      telemetryRuns,
      vaultDocs,
      ...actions,
      ...vaultActions,
    }),
    [board, status, loadError, telemetryRuns, vaultDocs, actions, vaultActions]
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const context = useContext(DataContext)
  if (!context) throw new Error('useData must be used within a DataProvider')
  return context
}
