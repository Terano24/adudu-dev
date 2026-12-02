import React, { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../services/api.js'

const POLL_MS = 20_000

const ICONS = {
  comment: '💬',
  mention: '@',
  review: '★',
  assigned: '👤',
  approval_request: '⏳',
  approval_decision: '✓',
}

function relative(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 1) return 'baru saja'
  if (minutes < 60) return `${minutes} menit lalu`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} jam lalu`
  return `${Math.floor(hours / 24)} hari lalu`
}

/**
 * Lonceng notifikasi (PBI-017). Notifikasi tersimpan di server per pengguna dan
 * diperbarui dengan polling ringan setiap 20 detik dan saat tab kembali aktif.
 */
export default function NotificationMenu() {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState({ items: [], unreadCount: 0 })
  const [error, setError] = useState(null)
  const wrapRef = useRef(null)
  const buttonRef = useRef(null)

  const load = useCallback(async () => {
    const result = await api('/notifications')
    if (result.success) {
      setData({ items: result.items, unreadCount: result.unreadCount })
      setError(null)
    } else if (!result.offline) setError(result.error)
  }, [])

  useEffect(() => {
    load()
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  useEffect(() => {
    if (!open) return undefined
    load()
    const onClick = (e) => !wrapRef.current?.contains(e.target) && setOpen(false)
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      buttonRef.current?.focus()
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, load])

  const openItem = async (item) => {
    setOpen(false)
    if (!item.readAt) {
      setData((current) => ({
        unreadCount: Math.max(0, current.unreadCount - 1),
        items: current.items.map((n) => (n.id === item.id ? { ...n, readAt: new Date().toISOString() } : n)),
      }))
      await api(`/notifications/${item.id}/read`, { method: 'POST' })
    }
    navigate(item.link)
  }

  const markAll = async () => {
    const result = await api('/notifications/read-all', { method: 'POST' })
    if (result.success) load()
  }

  return (
    <div className="nt-wrap" ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="notif-btn"
        aria-expanded={open}
        aria-controls="notification-panel"
        aria-label={data.unreadCount ? `Notifikasi, ${data.unreadCount} belum dibaca` : 'Notifikasi'}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        {data.unreadCount > 0 && (
          <span className="nt-count" aria-hidden="true">
            {data.unreadCount > 99 ? '99+' : data.unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section id="notification-panel" className="nt-panel" aria-label="Notifikasi">
          <div className="nt-head">
            <h2>Notifikasi</h2>
            {data.unreadCount > 0 && (
              <button type="button" className="nt-link" onClick={markAll}>
                Tandai semua dibaca
              </button>
            )}
          </div>
          {error && (
            <p className="nt-error" role="alert">
              {error}
            </p>
          )}
          {data.items.length === 0 ? (
            <p className="nt-empty">Belum ada notifikasi. Komentar, review, penugasan, dan permintaan persetujuan akan muncul di sini.</p>
          ) : (
            <ul className="nt-list">
              {data.items.map((item) => (
                <li key={item.id}>
                  <button type="button" className={`nt-item ${item.readAt ? '' : 'is-unread'}`} onClick={() => openItem(item)}>
                    <span className={`nt-icon is-${item.type}`} aria-hidden="true">
                      {ICONS[item.type] || '•'}
                    </span>
                    <span className="nt-text">
                      <strong>{item.title}</strong>
                      {item.body && <span>{item.body}</span>}
                      <time dateTime={item.createdAt}>{relative(item.createdAt)}</time>
                    </span>
                    {!item.readAt && <span className="nt-dot"><span className="visually-hidden">Belum dibaca</span></span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}
