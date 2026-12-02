import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useData } from '../context/DataContext.jsx'
import { api } from '../services/api.js'

const formatDate = (date) => new Date(`${String(date).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

function RetroForm({ sprints, onSubmit }) {
  const [form, setForm] = useState({ title: '', sprintId: '', eventDate: new Date().toISOString().slice(0, 10), wentWell: '', toImprove: '', actions: '' })
  const [error, setError] = useState(null)
  const set = (key) => (e) => setForm((current) => ({ ...current, [key]: e.target.value }))
  return (
    <form
      className="tw-card tw-form"
      onSubmit={async (e) => {
        e.preventDefault()
        const result = await onSubmit({
          ...form,
          sprintId: form.sprintId ? Number(form.sprintId) : null,
          actions: form.actions.split('\n').map((a) => a.trim()).filter(Boolean),
        })
        if (result.success) setForm((current) => ({ ...current, title: '', wentWell: '', toImprove: '', actions: '' }))
        else setError(result.error)
      }}
    >
      <h3>Tambah retrospective</h3>
      <div className="tw-grid">
        <label className="tw-field">
          <span>Judul</span>
          <input className="modern-input" required maxLength={200} value={form.title} onChange={set('title')} placeholder="Retrospective Sprint 2" />
        </label>
        <label className="tw-field">
          <span>Sprint / event</span>
          <select className="modern-input" value={form.sprintId} onChange={set('sprintId')}>
            <option value="">Event lain</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className="tw-field">
          <span>Tanggal</span>
          <input className="modern-input" type="date" required value={form.eventDate} onChange={set('eventDate')} />
        </label>
      </div>
      <div className="tw-grid is-two">
        <label className="tw-field">
          <span>Apa yang berjalan baik</span>
          <textarea className="modern-input" rows={3} value={form.wentWell} onChange={set('wentWell')} />
        </label>
        <label className="tw-field">
          <span>Yang perlu diperbaiki</span>
          <textarea className="modern-input" rows={3} value={form.toImprove} onChange={set('toImprove')} />
        </label>
      </div>
      <label className="tw-field">
        <span>Aksi (satu per baris)</span>
        <textarea className="modern-input" rows={3} value={form.actions} onChange={set('actions')} />
      </label>
      {error && (
        <p className="tw-error" role="alert">
          {error}
        </p>
      )}
      <div className="tw-actions">
        <button type="submit" className="btn btn-primary btn-sm">
          Simpan retrospective
        </button>
      </div>
    </form>
  )
}

function LessonForm({ onSubmit }) {
  const [form, setForm] = useState({ title: '', body: '', tags: '' })
  const [error, setError] = useState(null)
  const set = (key) => (e) => setForm((current) => ({ ...current, [key]: e.target.value }))
  return (
    <form
      className="tw-card tw-form"
      onSubmit={async (e) => {
        e.preventDefault()
        const result = await onSubmit(form)
        if (result.success) setForm({ title: '', body: '', tags: '' })
        else setError(result.error)
      }}
    >
      <h3>Tambah lesson learned</h3>
      <label className="tw-field">
        <span>Judul</span>
        <input className="modern-input" required maxLength={200} value={form.title} onChange={set('title')} />
      </label>
      <label className="tw-field">
        <span>Isi</span>
        <textarea className="modern-input" required rows={3} value={form.body} onChange={set('body')} />
      </label>
      <label className="tw-field">
        <span>Tag (pisahkan dengan koma)</span>
        <input className="modern-input" value={form.tags} onChange={set('tags')} placeholder="Telemetry, Testing" />
      </label>
      {error && (
        <p className="tw-error" role="alert">
          {error}
        </p>
      )}
      <div className="tw-actions">
        <button type="submit" className="btn btn-primary btn-sm">
          Simpan lesson learned
        </button>
      </div>
    </form>
  )
}

/** Arsip evaluasi: retrospective per sprint/event dan lessons learned (PBI-020). */
export default function EvaluationPage() {
  const { user, can } = useAuth()
  const { sprints, reload: reloadBoard } = useData()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(/** @type {{ retrospectives: any[], lessons: any[] } | null} */ (null))
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const canCreate = can('create', 'evaluation')
  const isAdmin = user?.role === 'Admin/PO'
  const query = params.get('q') || ''
  const activeTag = params.get('tag') || ''

  const run = useCallback(async (promise) => {
    const result = await promise
    if (result.success) {
      setData({ retrospectives: result.retrospectives, lessons: result.lessons })
      setError(null)
    } else setError(result.error)
    return result
  }, [])

  useEffect(() => {
    run(api('/evaluations'))
  }, [run])

  const setParam = (key, value) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true }
    )

  const allTags = useMemo(() => [...new Set((data?.lessons || []).flatMap((l) => l.tags))].sort(), [data])
  const lessons = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return (data?.lessons || []).filter((lesson) => {
      if (activeTag && !lesson.tags.includes(activeTag)) return false
      const text = `${lesson.title} ${lesson.body} ${lesson.tags.join(' ')}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
  }, [data, query, activeTag])

  const canDelete = (row) => isAdmin || row.createdById === user?.id

  return (
    <div className="tw-page">
      <header className="tw-head">
        <div>
          <h1>Arsip evaluasi</h1>
          <p>Retrospective tiap sprint atau event dan lessons learned agar pelajaran tidak hilang saat regenerasi.</p>
        </div>
      </header>

      {error && (
        <p className="tw-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="tw-notice" role="status">
          {notice}
        </p>
      )}

      <section aria-labelledby="retro-title" className="tw-section">
        <h2 id="retro-title">Retrospective</h2>
        {!data ? (
          <p className="tw-muted" role="status">
            Memuat arsip…
          </p>
        ) : data.retrospectives.length === 0 ? (
          <p className="tw-muted">Belum ada retrospective.</p>
        ) : (
          <div className="tw-retro-list">
            {data.retrospectives.map((retro) => (
              <article key={retro.id} className="tw-card tw-retro">
                <header className="tw-retro-head">
                  <div>
                    <h3>{retro.title}</h3>
                    <p className="tw-muted">
                      {retro.sprintName || 'Event'} · {formatDate(retro.eventDate)}
                      {retro.createdByName ? ` · ${retro.createdByName}` : ''}
                    </p>
                  </div>
                  {canCreate && canDelete(retro) && (
                    <button
                      type="button"
                      className="tw-link is-danger"
                      onClick={() => {
                        if (window.confirm(`Hapus "${retro.title}" beserta aksinya?`)) run(api(`/retrospectives/${retro.id}`, { method: 'DELETE' }))
                      }}
                    >
                      Hapus
                    </button>
                  )}
                </header>
                <div className="tw-retro-cols">
                  <div>
                    <h4>Apa yang berjalan baik</h4>
                    <p>{retro.wentWell || '-'}</p>
                  </div>
                  <div>
                    <h4>Yang perlu diperbaiki</h4>
                    <p>{retro.toImprove || '-'}</p>
                  </div>
                </div>
                <h4>Aksi</h4>
                {retro.actions.length === 0 ? (
                  <p className="tw-muted">Tidak ada aksi.</p>
                ) : (
                  <ul className="tw-actions-list">
                    {retro.actions.map((action) => (
                      <li key={action.id}>
                        <span>{action.text}</span>
                        {action.cardId ? (
                          <Link className="tw-link" to={`/board?card=${encodeURIComponent(action.cardId)}`}>
                            {action.cardId}
                            {action.cardColumn ? ` · ${action.cardColumn}` : ''}
                          </Link>
                        ) : (
                          can('create', 'card') && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={async () => {
                                const result = await run(api(`/retrospectives/${retro.id}/actions/${action.id}/card`, { method: 'POST' }))
                                if (result.success) {
                                  setNotice(`${result.cardId} dibuat di Board (To Do).`)
                                  reloadBoard()
                                }
                              }}
                            >
                              Jadikan card
                            </button>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
          </div>
        )}
        {canCreate && <RetroForm sprints={sprints} onSubmit={(body) => run(api('/retrospectives', { method: 'POST', body }))} />}
      </section>

      <section aria-labelledby="lessons-title" className="tw-section">
        <h2 id="lessons-title">Lessons learned</h2>
        <div className="tw-filters">
          <label className="tw-search">
            <span className="visually-hidden">Cari lessons learned</span>
            <input type="search" className="modern-input" placeholder="Cari judul, isi, atau tag" value={query} onChange={(e) => setParam('q', e.target.value)} />
          </label>
          <div className="tw-tags" role="group" aria-label="Saring berdasarkan tag">
            <button type="button" className="tw-tag" aria-pressed={!activeTag} onClick={() => setParam('tag', '')}>
              Semua
            </button>
            {allTags.map((tag) => (
              <button key={tag} type="button" className="tw-tag" aria-pressed={activeTag === tag} onClick={() => setParam('tag', activeTag === tag ? '' : tag)}>
                #{tag}
              </button>
            ))}
          </div>
        </div>
        {data && lessons.length === 0 ? (
          <p className="tw-muted">{query || activeTag ? 'Tidak ada lessons learned yang cocok.' : 'Belum ada lessons learned.'}</p>
        ) : (
          <ul className="tw-lessons">
            {lessons.map((lesson) => (
              <li key={lesson.id} className="tw-card">
                <div className="tw-retro-head">
                  <h3>{lesson.title}</h3>
                  {canCreate && canDelete(lesson) && (
                    <button
                      type="button"
                      className="tw-link is-danger"
                      onClick={() => {
                        if (window.confirm(`Hapus "${lesson.title}"?`)) run(api(`/lessons/${lesson.id}`, { method: 'DELETE' }))
                      }}
                    >
                      Hapus
                    </button>
                  )}
                </div>
                <p>{lesson.body}</p>
                <p className="tw-muted">
                  {lesson.tags.map((t) => `#${t}`).join(' ')}
                  {lesson.createdByName ? ` · ${lesson.createdByName}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
        {canCreate && <LessonForm onSubmit={(body) => run(api('/lessons', { method: 'POST', body }))} />}
      </section>
    </div>
  )
}
