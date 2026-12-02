import React, { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import VaultThumbnail from '../components/vault/VaultThumbnail.jsx'
import DocDetailModal, { StatusBadgeVault, categoryClass } from '../features/vault/DocDetailModal.jsx'
import DocFormModal from '../features/vault/DocFormModal.jsx'
import { useVaultDocs } from '../features/vault/useVaultDocs.js'
import { STATUS_LABELS, VAULT_CATEGORIES, VAULT_STATUSES } from '../features/vault/vaultConfig.js'

const THUMBS = {
  'Vehicle Dynamics': 'suspension',
  'Body & Frame (CFD)': 'cfd',
  'Fuel Cell Hydrogen': 'fuelcell',
  Powertrain: 'bldc',
  'Thermal Management': 'battery',
  'Control System': 'control',
}

const SORTS = { terbaru: 'Terbaru diubah', judul: 'Judul (A–Z)', tahun: 'Tahun riset (terbaru)' }
const FILTER_KEYS = ['q', 'bidang', 'tahun', 'status', 'urut']

const normalize = (text) => String(text || '').toLowerCase()

/** Dokumen lain yang berbagi tag, diurutkan dari tag sama terbanyak. */
function relatedDocs(doc, docs) {
  const tags = new Set(doc.tags.map(normalize))
  return docs
    .filter((d) => d.id !== doc.id)
    .map((d) => ({ ...d, sharedTags: d.tags.filter((t) => tags.has(normalize(t))) }))
    .filter((d) => d.sharedTags.length > 0)
    .sort((a, b) => b.sharedTags.length - a.sharedTags.length || b.year - a.year)
    .slice(0, 4)
}

export default function VaultPage() {
  const { can, user } = useAuth()
  const { docs, error, reload, save, update, remove, removeSamples } = useVaultDocs()
  const [params, setParams] = useSearchParams()
  const [formDoc, setFormDoc] = useState(/** @type {any} */ (null)) // null = tertutup, {} = baru, doc = ubah
  const [notice, setNotice] = useState(null)

  // Filter disimpan di URL query supaya bisa dibagikan dan bertahan saat dimuat ulang.
  const filter = {
    q: params.get('q') || '',
    bidang: params.get('bidang') || '',
    tahun: params.get('tahun') || '',
    status: params.get('status') || '',
    urut: SORTS[params.get('urut')] ? params.get('urut') : 'terbaru',
  }
  const setFilter = (key, value) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value && !(key === 'urut' && value === 'terbaru')) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true }
    )
  const resetFilter = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        FILTER_KEYS.forEach((key) => next.delete(key))
        return next
      },
      { replace: true }
    )
  const openDoc = (id) =>
    setParams((current) => {
      const next = new URLSearchParams(current)
      if (id) next.set('doc', id)
      else next.delete('doc')
      return next
    })

  const allDocs = useMemo(() => docs || [], [docs])
  const years = useMemo(() => [...new Set(allDocs.map((d) => d.year))].sort((a, b) => b - a), [allDocs])

  const visible = useMemo(() => {
    const words = normalize(filter.q).split(/\s+/).filter(Boolean)
    const list = allDocs.filter((doc) => {
      if (filter.bidang && doc.category !== filter.bidang) return false
      if (filter.tahun && String(doc.year) !== filter.tahun) return false
      if (filter.status && doc.status !== filter.status) return false
      const haystack = normalize([doc.title, doc.abstract, doc.author, ...doc.tags].join(' '))
      return words.every((w) => haystack.includes(w))
    })
    const sorters = {
      terbaru: (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      judul: (a, b) => a.title.localeCompare(b.title, 'id'),
      tahun: (a, b) => b.year - a.year || a.title.localeCompare(b.title, 'id'),
    }
    return [...list].sort(sorters[filter.urut])
  }, [allDocs, filter.q, filter.bidang, filter.tahun, filter.status, filter.urut])

  const isFiltered = FILTER_KEYS.some((key) => params.get(key))
  const openId = params.get('doc')
  const openedDoc = allDocs.find((d) => d.id === openId)
  const verified = allDocs.filter((d) => d.status === 'Verified').length
  const categoriesUsed = new Set(allDocs.map((d) => d.category)).size
  const sampleCount = allDocs.filter((d) => d.isSample).length

  const handleRemoveSamples = async () => {
    if (!window.confirm(`Hapus semua ${sampleCount} dokumen contoh (fiktif)? Dokumen asli tidak ikut terhapus.`)) return
    const result = await removeSamples()
    setNotice(result.success ? { ok: true, text: `${result.deleted} dokumen contoh dihapus.` } : { ok: false, text: result.error })
  }

  const handleDelete = async (doc) => {
    if (!window.confirm(`Hapus dokumen "${doc.title}"? Tindakan ini tidak bisa dibatalkan.`)) return
    const result = await remove(doc.id)
    if (result.success) {
      openDoc(null)
      setNotice({ ok: true, text: `${doc.id} dihapus.` })
    } else setNotice({ ok: false, text: result.error })
  }

  return (
    <div className="vault-page-wrapper vt-page">
      <section className="dashboard-hero-banner vault-hero-banner vt-hero" aria-label="Knowledge Vault">
        <div className="hero-banner-content">
          <h1 className="hero-main-title">Knowledge Vault</h1>
          <p className="hero-subtitle">
            Arsip riset, paper, dan dokumentasi teknis tim agar ilmu tidak hilang saat regenerasi.
          </p>
        </div>
        {can('create', 'vault') && (
          <button type="button" className="vt-hero-btn" onClick={() => setFormDoc({})}>
            + Tambah dokumen
          </button>
        )}
      </section>

      {sampleCount > 0 && (
        <div className="vt-sample-bar">
          <p>
            <strong>{sampleCount} dokumen contoh</strong> (fiktif, berlabel “Contoh”) dipakai untuk mencoba fitur Vault.
          </p>
          {user?.role === 'Admin/PO' && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleRemoveSamples}>
              Hapus semua contoh
            </button>
          )}
        </div>
      )}

      {notice && (
        <p className={notice.ok ? 'vt-notice' : 'vt-error'} role={notice.ok ? 'status' : 'alert'}>
          {notice.text}
        </p>
      )}

      {docs && (
        <section className="vt-stats" aria-label="Ringkasan Vault">
          <div className="vt-stat">
            <span className="vt-stat-label">Dokumen</span>
            <span className="vt-stat-value">{allDocs.length}</span>
          </div>
          <div className="vt-stat">
            <span className="vt-stat-label">Bidang tercakup</span>
            <span className="vt-stat-value">
              {categoriesUsed} <small>dari {VAULT_CATEGORIES.length}</small>
            </span>
          </div>
          <div className="vt-stat">
            <span className="vt-stat-label">Tahun riset terbaru</span>
            <span className="vt-stat-value">{years[0] ?? '-'}</span>
          </div>
          <div className="vt-stat">
            <span className="vt-stat-label">Terverifikasi</span>
            <span className="vt-stat-value">
              {verified} <small>dari {allDocs.length}</small>
            </span>
            <span className="vt-stat-note">
              {allDocs.length ? `${Math.round((verified / allDocs.length) * 100)}% dokumen` : 'Belum ada dokumen'}
            </span>
          </div>
        </section>
      )}

      <section className="vt-filters" aria-label="Cari dan saring dokumen">
        <label className="vt-search">
          <span className="visually-hidden">Cari dokumen</span>
          <input
            type="search"
            className="modern-input"
            placeholder="Cari judul, abstrak, tag, atau penulis"
            value={filter.q}
            onChange={(e) => setFilter('q', e.target.value)}
          />
        </label>
        <label className="vt-select">
          <span>Bidang</span>
          <select className="modern-input" value={filter.bidang} onChange={(e) => setFilter('bidang', e.target.value)}>
            <option value="">Semua</option>
            {VAULT_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="vt-select">
          <span>Tahun</span>
          <select className="modern-input" value={filter.tahun} onChange={(e) => setFilter('tahun', e.target.value)}>
            <option value="">Semua</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </label>
        <label className="vt-select">
          <span>Status</span>
          <select className="modern-input" value={filter.status} onChange={(e) => setFilter('status', e.target.value)}>
            <option value="">Semua</option>
            {VAULT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="vt-select">
          <span>Urutkan</span>
          <select className="modern-input" value={filter.urut} onChange={(e) => setFilter('urut', e.target.value)}>
            {Object.entries(SORTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <span className="vt-count" aria-live="polite">
          {docs ? `${visible.length} dari ${allDocs.length} dokumen` : ''}
        </span>
        {isFiltered && (
          <button type="button" className="vt-link" onClick={resetFilter}>
            Reset filter
          </button>
        )}
      </section>

      {error ? (
        <div className="vt-state is-error" role="alert">
          <p>Dokumen gagal dimuat: {error}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
            Coba lagi
          </button>
        </div>
      ) : !docs ? (
        <div className="vt-grid-cards" role="status">
          <span className="visually-hidden">Memuat dokumen…</span>
          {[1, 2, 3].map((n) => (
            <span key={n} className="vt-skeleton" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="vt-state">
          <p>{isFiltered ? 'Tidak ada dokumen yang cocok dengan pencarian atau filter.' : 'Vault masih kosong.'}</p>
          {isFiltered && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilter}>
              Reset filter
            </button>
          )}
        </div>
      ) : (
        <ul className="vt-grid-cards">
          {visible.map((doc) => (
            <li key={doc.id} className="vt-card">
              <div className="vt-card-top">
                <span className={`doc-category-badge ${categoryClass(doc.category)}`}>{doc.category}</span>
                <span className="vt-card-badges">
                  {doc.isSample && <span className="vt-sample">Contoh</span>}
                  <StatusBadgeVault status={doc.status} />
                </span>
              </div>
              <div className="vt-card-body">
                <div className="vt-card-text">
                  <h2 className="vt-card-title" title={doc.title}>
                    <button type="button" className="vt-card-open" onClick={() => openDoc(doc.id)}>
                      {doc.title}
                    </button>
                  </h2>
                  <p className="vt-card-abstract">{doc.abstract || 'Belum ada abstrak.'}</p>
                </div>
                <VaultThumbnail type={THUMBS[doc.category] || 'suspension'} title={doc.title} onOpen={() => openDoc(doc.id)} />
              </div>
              {doc.tags.length > 0 && (
                <ul className="vt-tags is-compact" aria-label="Tag">
                  {doc.tags.slice(0, 4).map((tag) => (
                    <li key={tag}>#{tag}</li>
                  ))}
                </ul>
              )}
              <p className="vt-card-foot">
                <span>{doc.author}</span>
                <span>
                  {doc.year}
                  {doc.fileName ? ' · PDF' : doc.linkUrl ? ' · Tautan' : ''}
                </span>
              </p>
            </li>
          ))}
        </ul>
      )}

      {openId && docs && !openedDoc && (
        <p className="vt-error" role="alert">
          Dokumen {openId} tidak ditemukan.{' '}
          <button type="button" className="vt-link" onClick={() => openDoc(null)}>
            Tutup
          </button>
        </p>
      )}

      {openedDoc && !formDoc && (
        <DocDetailModal
          doc={openedDoc}
          related={relatedDocs(openedDoc, allDocs)}
          onOpenDoc={openDoc}
          onClose={() => openDoc(null)}
          onEdit={() => setFormDoc(openedDoc)}
          onDelete={() => handleDelete(openedDoc)}
          onVerify={async () => {
            const result = await update(openedDoc.id, { status: 'Verified' })
            setNotice(result.success ? { ok: true, text: `${openedDoc.id} ditandai terverifikasi.` } : { ok: false, text: result.error })
          }}
        />
      )}

      {formDoc && (
        <DocFormModal
          doc={formDoc.id ? formDoc : null}
          onSave={save}
          onClose={(saved) => {
            setFormDoc(null)
            if (saved) {
              setNotice({ ok: true, text: `${saved.id} tersimpan.` })
              openDoc(saved.id)
            }
          }}
        />
      )}
    </div>
  )
}
