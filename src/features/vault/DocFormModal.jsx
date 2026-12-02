import React, { useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import Modal from '../../components/common/Modal.jsx'
import { MAX_FILE_BYTES, STATUS_LABELS, VAULT_CATEGORIES, VAULT_STATUSES } from './vaultConfig.js'

/** Form tambah/ubah dokumen dengan unggah PDF atau tautan (PBI-018). */
export default function DocFormModal({ doc, onSave, onClose }) {
  const { user } = useAuth()
  const isAdmin = user?.role === 'Admin/PO'
  const [form, setForm] = useState({
    title: doc?.title || '',
    abstract: doc?.abstract || '',
    category: doc?.category || VAULT_CATEGORIES[0],
    year: doc?.year || new Date().getFullYear(),
    author: doc?.author || user?.name || '',
    tags: (doc?.tags || []).join(', '),
    status: doc?.status || 'Draft',
    linkUrl: doc?.linkUrl || '',
  })
  const [file, setFile] = useState(/** @type {File | null} */ (null))
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)
  const set = (key) => (e) => setForm((current) => ({ ...current, [key]: e.target.value }))

  // Status Verified hanya bisa dipilih Admin/PO; selain itu tetap tampil jika sudah Verified.
  const statusOptions = VAULT_STATUSES.filter((s) => isAdmin || s !== 'Verified' || doc?.status === 'Verified')

  const submit = async (e) => {
    e.preventDefault()
    if (file && file.size > MAX_FILE_BYTES) {
      setError('Ukuran PDF maksimal 4 MB.')
      return
    }
    setSaving(true)
    const fields = { ...form, year: Number(form.year) }
    if (doc && !isAdmin && fields.status === doc.status) delete fields.status
    const result = await onSave(doc?.id, fields, file)
    setSaving(false)
    if (result.success) onClose(result.doc)
    else setError(result.partial ? `Data tersimpan, tetapi berkas gagal diunggah: ${result.error}` : result.error)
  }

  return (
    <Modal labelledBy="doc-form-title" onClose={() => onClose(null)} className="vt-modal">
      <form onSubmit={submit} className="vt-form">
        <div className="vt-modal-head">
          <h2 id="doc-form-title">{doc ? `Ubah ${doc.id}` : 'Tambah dokumen'}</h2>
          <button type="button" className="vt-close" onClick={() => onClose(null)} aria-label="Tutup">
            ×
          </button>
        </div>

        <label className="vt-field">
          <span>Judul</span>
          <input className="modern-input" required maxLength={300} value={form.title} onChange={set('title')} data-autofocus />
        </label>
        <label className="vt-field">
          <span>Abstrak</span>
          <textarea className="modern-input" rows={5} maxLength={6000} value={form.abstract} onChange={set('abstract')} />
        </label>
        <div className="vt-grid">
          <label className="vt-field">
            <span>Bidang</span>
            <select className="modern-input" value={form.category} onChange={set('category')}>
              {VAULT_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label className="vt-field">
            <span>Tahun</span>
            <input className="modern-input" type="number" min={1990} max={2100} required value={form.year} onChange={set('year')} />
          </label>
          <label className="vt-field">
            <span>Status</span>
            <select className="modern-input" value={form.status} onChange={set('status')}>
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!isAdmin && <p className="vt-hint">Hanya Admin/PO yang dapat memberi status Terverifikasi.</p>}
        <label className="vt-field">
          <span>Penulis</span>
          <input className="modern-input" required maxLength={200} value={form.author} onChange={set('author')} />
        </label>
        <label className="vt-field">
          <span>Tag (pisahkan dengan koma)</span>
          <input className="modern-input" value={form.tags} onChange={set('tags')} placeholder="CFD, Aerodinamika" />
        </label>
        <div className="vt-grid is-two">
          <label className="vt-field">
            <span>Berkas PDF (maks. 4 MB)</span>
            <input
              className="modern-input"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            {doc?.fileName && !file && <small>Berkas sekarang: {doc.fileName}</small>}
          </label>
          <label className="vt-field">
            <span>Atau tautan dokumen</span>
            <input className="modern-input" type="url" placeholder="https://" value={form.linkUrl} onChange={set('linkUrl')} />
          </label>
        </div>

        {error && (
          <p className="vt-error" role="alert">
            {error}
          </p>
        )}
        <div className="vt-actions">
          <button type="button" className="btn btn-secondary" onClick={() => onClose(null)}>
            Batal
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Menyimpan…' : 'Simpan dokumen'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
