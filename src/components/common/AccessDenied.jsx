import React, { useId } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext.jsx'
import Modal from './Modal.jsx'

/**
 * Pesan akses ditolak. Dengan `asDialog`, tampil sebagai pop-up di tengah layar
 * (dipakai saat sebuah aksi ditolak); tanpa itu, tampil sebagai halaman penuh.
 * @param {{ title?: string, message?: string, requiredPermission?: string, onClose?: () => void, asDialog?: boolean }} props
 */
export default function AccessDenied({
  title = 'Akses Ditolak (403 Forbidden)',
  message = 'Peran Anda saat ini tidak memiliki izin untuk melakukan aksi atau membuka halaman ini.',
  requiredPermission,
  onClose,
  asDialog = false,
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const titleId = useId()

  if (asDialog && onClose) {
    return (
      <Modal labelledBy={titleId} onClose={onClose} className="access-denied-dialog">
        <div className="access-denied-box" role="alert">
          <div className="access-denied-icon">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
            </svg>
          </div>
          <h2 id={titleId} className="access-denied-title">{title}</h2>
          <p className="access-denied-desc">{message}</p>
          {user && (
            <p className="access-denied-meta">
              Masuk sebagai <strong>{user.name}</strong> · Peran: <span className="badge badge-yellow">{user.role}</span>
            </p>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose} data-autofocus>
            Mengerti
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <div className="access-denied-box" role="alert">
      <div className="access-denied-icon">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
        </svg>
      </div>
      <h2 className="access-denied-title">{title}</h2>
      <p className="access-denied-desc">{message}</p>
      
      {user && (
        <div style={{ marginBottom: '16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Akun aktif: <strong>{user.name}</strong> | Peran: <span className="badge badge-yellow">{user.role}</span>
        </div>
      )}

      {requiredPermission && (
        <div style={{ marginBottom: '20px', fontSize: '0.775rem', fontFamily: 'var(--font-mono)' }}>
          Kebutuhan izin: <code>{requiredPermission}</code>
        </div>
      )}

      <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
        {onClose ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Tutup Pesan
          </button>
        ) : (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(-1)}>
            Kembali
          </button>
        )}
        <Link to="/board" className="btn btn-primary btn-sm">
          Kembali ke Kanban Board
        </Link>
      </div>
    </div>
  )
}
