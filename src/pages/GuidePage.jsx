import React from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { GUIDE_FAQ, GUIDE_ROLES, GUIDE_SECTIONS } from '../features/guide/guideContent.js'

const normalize = (text) => text.toLowerCase()

/** Langkah untuk satu peran: langkah "semua" ditambah langkah khusus peran itu. */
const stepsFor = (section, role) => [...(section.steps.semua || []), ...(section.steps[role] || [])]

/** Panduan pengguna per peran yang bisa dicari (PBI-022). */
export default function GuidePage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const role = GUIDE_ROLES.some((r) => r.id === params.get('peran')) ? params.get('peran') : user?.role || GUIDE_ROLES[0].id
  const query = params.get('q') || ''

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

  const words = normalize(query).split(/\s+/).filter(Boolean)
  const matches = (text) => words.every((w) => normalize(text).includes(w))

  const sections = GUIDE_SECTIONS.map((section) => {
    const steps = stepsFor(section, role)
    const headerMatch = matches(`${section.title} ${section.summary}`)
    return { ...section, steps: headerMatch ? steps : steps.filter(matches), headerMatch }
  }).filter((s) => s.headerMatch || s.steps.length > 0)
  const faq = GUIDE_FAQ.filter((item) => matches(`${item.q} ${item.a}`))

  return (
    <div className="tw-page gd-page">
      <header className="tw-head">
        <div>
          <h1>Panduan pengguna</h1>
          <p>Cara memakai SenaFlow sesuai peran Anda. Gunakan pencarian untuk menemukan topik dengan cepat.</p>
        </div>
      </header>

      <div className="gd-controls">
        <label className="gd-search">
          <span className="visually-hidden">Cari di panduan</span>
          <input
            type="search"
            className="modern-input"
            placeholder="Cari topik, mis. DoD, CSV, notifikasi"
            value={query}
            onChange={(e) => setParam('q', e.target.value)}
          />
        </label>
        <div className="tw-tags" role="group" aria-label="Pilih peran">
          {GUIDE_ROLES.map((r) => (
            <button key={r.id} type="button" className="tw-tag" aria-pressed={role === r.id} onClick={() => setParam('peran', r.id)}>
              {r.label}
              {user?.role === r.id ? ' (Anda)' : ''}
            </button>
          ))}
        </div>
      </div>

      {sections.length === 0 && faq.length === 0 && (
        <p className="tw-muted" role="status">
          Tidak ada topik yang cocok dengan “{query}”.
        </p>
      )}

      <div className="gd-sections">
        {sections.map((section) => (
          <section key={section.id} className="tw-card" aria-labelledby={`guide-${section.id}`}>
            <div className="tw-retro-head">
              <h2 id={`guide-${section.id}`}>{section.title}</h2>
              {section.link && (
                <Link className="tw-link" to={section.link}>
                  Buka {section.title} →
                </Link>
              )}
            </div>
            <p className="tw-muted">{section.summary}</p>
            {section.steps.length > 0 && (
              <ol className="gd-steps">
                {section.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            )}
          </section>
        ))}
      </div>

      {faq.length > 0 && (
        <section className="tw-section" aria-labelledby="guide-faq">
          <h2 id="guide-faq">Pertanyaan umum (FAQ)</h2>
          {faq.map((item) => (
            <details key={item.q} className="tw-card gd-faq" open={words.length > 0}>
              <summary>{item.q}</summary>
              <p>{item.a}</p>
            </details>
          ))}
        </section>
      )}
    </div>
  )
}
