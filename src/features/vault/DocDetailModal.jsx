import React from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import Modal from '../../components/common/Modal.jsx'
import { STATUS_LABELS } from './vaultConfig.js'

const CATEGORY_CLASS = {
  'Vehicle Dynamics': 'vault-cat-blue',
  'Body & Frame (CFD)': 'vault-cat-purple',
  'Fuel Cell Hydrogen': 'vault-cat-green',
  Powertrain: 'vault-cat-orange',
  'Thermal Management': 'vault-cat-teal',
  'Control System': 'vault-cat-indigo',
}
export const categoryClass = (category) => CATEGORY_CLASS[category] || 'vault-cat-blue'

const formatDate = (iso) => new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`)

export function StatusBadgeVault({ status }) {
  return <span className={`vt-status is-${status.replace(' ', '-').toLowerCase()}`}>{STATUS_LABELS[status] || status}</span>
}

/** Detail dokumen: abstrak lengkap, metadata, berkas/tautan, dan dokumen terkait. */
export default function DocDetailModal({ doc, related, onOpenDoc, onEdit, onDelete, onVerify, onClose }) {
  const { user, can } = useAuth()
  const isOwner = doc.createdById === user?.id
  const isAdmin = user?.role === 'Admin/PO'
  const canEdit = can('edit', 'vault') && (isOwner || isAdmin)
  const canDelete = can('delete', 'vault') && (isOwner || isAdmin)
  const fileUrl = `/api/vault/docs/${encodeURIComponent(doc.id)}/file`

  return (
    <Modal labelledBy="doc-detail-title" onClose={onClose} className="vt-modal">
      <div className="vt-modal-head">
        <div className="vt-badges">
          <span className="vt-id">{doc.id}</span>
          <span className={`doc-category-badge ${categoryClass(doc.category)}`}>{doc.category}</span>
          <StatusBadgeVault status={doc.status} />
          {doc.isSample && <span className="vt-sample">Contoh</span>}
        </div>
        <button type="button" className="vt-close" onClick={onClose} aria-label="Tutup">
          ×
        </button>
      </div>
      <h2 id="doc-detail-title" className="vt-detail-title">
        {doc.title}
      </h2>

      <dl className="vt-meta">
        <div>
          <dt>Penulis</dt>
          <dd>{doc.author}</dd>
        </div>
        <div>
          <dt>Tahun</dt>
          <dd>{doc.year}</dd>
        </div>
        <div>
          <dt>Ditambahkan</dt>
          <dd>
            {formatDate(doc.createdAt)}
            {doc.createdByName ? ` oleh ${doc.createdByName}` : ''}
          </dd>
        </div>
        <div>
          <dt>Terakhir diubah</dt>
          <dd>{formatDate(doc.updatedAt)}</dd>
        </div>
      </dl>

      <h3 className="vt-section">Abstrak</h3>
      <p className="vt-abstract">{doc.abstract || 'Belum ada abstrak.'}</p>

      {doc.tags.length > 0 && (
        <>
          <h3 className="vt-section">Tag</h3>
          <ul className="vt-tags">
            {doc.tags.map((tag) => (
              <li key={tag}>#{tag}</li>
            ))}
          </ul>
        </>
      )}

      <h3 className="vt-section">Berkas</h3>
      <div className="vt-file-actions">
        {doc.fileName ? (
          <>
            <a className="btn btn-primary btn-sm" href={fileUrl} target="_blank" rel="noopener noreferrer">
              Buka PDF
            </a>
            <a className="btn btn-secondary btn-sm" href={`${fileUrl}?download=1`} download={doc.fileName}>
              Unduh ({formatSize(doc.fileSize)})
            </a>
          </>
        ) : null}
        {doc.linkUrl && (
          <a className="btn btn-secondary btn-sm" href={doc.linkUrl} target="_blank" rel="noopener noreferrer">
            Buka tautan ↗
          </a>
        )}
        {!doc.fileName && !doc.linkUrl && <p className="vt-hint">Dokumen ini belum punya berkas atau tautan.</p>}
      </div>

      <h3 className="vt-section">Dokumen terkait</h3>
      {related.length === 0 ? (
        <p className="vt-hint">Belum ada dokumen lain dengan tag yang sama.</p>
      ) : (
        <ul className="vt-related">
          {related.map((item) => (
            <li key={item.id}>
              <button type="button" className="vt-link" onClick={() => onOpenDoc(item.id)}>
                {item.title}
              </button>
              <span>
                {item.year} · {item.sharedTags.map((t) => `#${t}`).join(' ')}
              </span>
            </li>
          ))}
        </ul>
      )}

      {(canEdit || canDelete || (isAdmin && doc.status !== 'Verified')) && (
        <div className="vt-actions">
          {canDelete && (
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              Hapus
            </button>
          )}
          {isAdmin && doc.status !== 'Verified' && (
            <button type="button" className="btn btn-secondary" onClick={onVerify}>
              Tandai terverifikasi
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn btn-primary" onClick={onEdit}>
              Ubah dokumen
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}
