import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../services/api.js'

const EMPTY_STEP = { title: '', description: '', linkPath: '', docId: '' }

/** @param {{ initial: any, docs: any[], onSubmit: (form: any) => Promise<any>, onCancel?: () => void, submitLabel: string }} props */
function StepForm({ initial, docs, onSubmit, onCancel, submitLabel }) {
  const [form, setForm] = useState(initial)
  const [error, setError] = useState(null)
  const set = (key) => (e) => setForm((current) => ({ ...current, [key]: e.target.value }))
  return (
    <form
      className="tw-step-form"
      onSubmit={async (e) => {
        e.preventDefault()
        const result = await onSubmit(form)
        if (!result.success) setError(result.error)
      }}
    >
      <label className="tw-field">
        <span>Judul langkah</span>
        <input className="modern-input" required maxLength={200} value={form.title} onChange={set('title')} />
      </label>
      <label className="tw-field">
        <span>Keterangan</span>
        <textarea className="modern-input" rows={2} maxLength={1000} value={form.description} onChange={set('description')} />
      </label>
      <div className="tw-grid">
        <label className="tw-field">
          <span>Tautan halaman (opsional)</span>
          <input className="modern-input" placeholder="/board" value={form.linkPath || ''} onChange={set('linkPath')} />
        </label>
        <label className="tw-field">
          <span>Dokumen Vault (opsional)</span>
          <select className="modern-input" value={form.docId || ''} onChange={set('docId')}>
            <option value="">Tidak ada</option>
            {docs.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.id} · {doc.title.slice(0, 60)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p className="tw-error" role="alert">
          {error}
        </p>
      )}
      <div className="tw-actions">
        {onCancel && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
            Batal
          </button>
        )}
        <button type="submit" className="btn btn-primary btn-sm">
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

/** Checklist anggota baru (PBI-020). Progres per pengguna; Admin/PO mengatur langkahnya. */
export default function OnboardingPage() {
  const { can } = useAuth()
  const canManage = can('manage', 'onboarding')
  const [data, setData] = useState(/** @type {{ steps: any[], progress: any[] } | null} */ (null))
  const [docs, setDocs] = useState([])
  const [error, setError] = useState(null)
  const [managing, setManaging] = useState(false)
  const [editingId, setEditingId] = useState(null)

  const run = useCallback(async (promise) => {
    const result = await promise
    if (result.success) {
      setData({ steps: result.steps, progress: result.progress })
      setError(null)
    } else setError(result.error)
    return result
  }, [])

  useEffect(() => {
    run(api('/onboarding'))
  }, [run])

  useEffect(() => {
    if (managing && docs.length === 0) api('/vault/docs').then((r) => r.success && setDocs(r.docs))
  }, [managing, docs.length])

  const done = new Set((data?.progress || []).map((p) => p.stepId))
  const steps = data?.steps || []
  const percent = steps.length ? Math.round((steps.filter((s) => done.has(s.id)).length / steps.length) * 100) : 0

  // Centang langsung tampil; dikembalikan jika server menolak.
  const toggle = async (stepId, checked) => {
    const previous = data
    setData((current) => ({
      ...current,
      progress: checked
        ? [...current.progress, { stepId, completedAt: new Date().toISOString() }]
        : current.progress.filter((p) => p.stepId !== stepId),
    }))
    const result = await run(api(`/onboarding/steps/${stepId}/progress`, { method: 'PUT', body: { done: checked } }))
    if (!result.success) setData(previous)
  }

  const move = (index, delta) => {
    const ids = steps.map((s) => s.id)
    const target = index + delta
    if (target < 0 || target >= ids.length) return
    ;[ids[index], ids[target]] = [ids[target], ids[index]]
    run(api('/onboarding/steps/reorder', { method: 'POST', body: { ids } }))
  }

  return (
    <div className="tw-page">
      <header className="tw-head">
        <div>
          <h1>Onboarding anggota baru</h1>
          <p>Langkah awal agar anggota baru cepat memahami cara kerja tim dan platform SenaFlow.</p>
        </div>
        {canManage && (
          <button type="button" className="btn btn-secondary" aria-pressed={managing} onClick={() => setManaging((v) => !v)}>
            {managing ? 'Selesai mengatur' : 'Atur langkah'}
          </button>
        )}
      </header>

      {error && (
        <p className="tw-error" role="alert">
          {error}
        </p>
      )}

      {!data ? (
        <p className="tw-muted" role="status">
          Memuat checklist…
        </p>
      ) : (
        <section className="tw-card" aria-labelledby="onboarding-progress">
          <div className="tw-progress-head">
            <h2 id="onboarding-progress">Progres Anda</h2>
            <span>
              {steps.filter((s) => done.has(s.id)).length} dari {steps.length} langkah · {percent}%
            </span>
          </div>
          <div className="tw-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Progres onboarding">
            <span style={{ width: `${percent}%` }} />
          </div>

          {steps.length === 0 ? (
            <p className="tw-muted">Belum ada langkah onboarding.</p>
          ) : (
            <ol className="tw-steps">
              {steps.map((step, index) => (
                <li key={step.id} className={`tw-step ${done.has(step.id) ? 'is-done' : ''}`}>
                  {editingId === step.id ? (
                    <StepForm
                      initial={{ title: step.title, description: step.description, linkPath: step.linkPath || '', docId: step.docId || '' }}
                      docs={docs}
                      submitLabel="Simpan"
                      onCancel={() => setEditingId(null)}
                      onSubmit={async (form) => {
                        const result = await run(api(`/onboarding/steps/${step.id}`, { method: 'PATCH', body: form }))
                        if (result.success) setEditingId(null)
                        return result
                      }}
                    />
                  ) : (
                    <>
                      <label className="tw-check">
                        <input
                          type="checkbox"
                          checked={done.has(step.id)}
                          onChange={(e) => toggle(step.id, e.target.checked)}
                        />
                        <span className="tw-step-title">
                          {index + 1}. {step.title}
                        </span>
                      </label>
                      {step.description && <p className="tw-step-desc">{step.description}</p>}
                      <div className="tw-step-links">
                        {step.linkPath && (
                          <Link className="tw-link" to={step.linkPath}>
                            Buka halaman →
                          </Link>
                        )}
                        {step.docId && (
                          <Link className="tw-link" to={`/vault?doc=${encodeURIComponent(step.docId)}`}>
                            Baca: {step.docTitle || step.docId}
                          </Link>
                        )}
                      </div>
                      {managing && (
                        <div className="tw-manage">
                          <button type="button" className="tw-icon-btn" onClick={() => move(index, -1)} disabled={index === 0} aria-label={`Naikkan langkah ${step.title}`}>
                            ↑
                          </button>
                          <button
                            type="button"
                            className="tw-icon-btn"
                            onClick={() => move(index, 1)}
                            disabled={index === steps.length - 1}
                            aria-label={`Turunkan langkah ${step.title}`}
                          >
                            ↓
                          </button>
                          <button type="button" className="tw-link" onClick={() => setEditingId(step.id)}>
                            Ubah
                          </button>
                          <button
                            type="button"
                            className="tw-link is-danger"
                            onClick={() => {
                              if (window.confirm(`Hapus langkah "${step.title}"? Progres semua anggota untuk langkah ini ikut terhapus.`)) {
                                run(api(`/onboarding/steps/${step.id}`, { method: 'DELETE' }))
                              }
                            }}
                          >
                            Hapus
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ol>
          )}

          {managing && (
            <div className="tw-add">
              <h3>Tambah langkah</h3>
              <StepForm
                key={steps.length}
                initial={EMPTY_STEP}
                docs={docs}
                submitLabel="Tambah langkah"
                onSubmit={(form) => run(api('/onboarding/steps', { method: 'POST', body: form }))}
              />
            </div>
          )}
        </section>
      )}
    </div>
  )
}
