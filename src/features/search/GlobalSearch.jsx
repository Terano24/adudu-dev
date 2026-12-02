import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Modal from '../../components/common/Modal.jsx'
import { useData } from '../../context/DataContext.jsx'
import { api } from '../../services/api.js'

const IS_APPLE = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const normalize = (text) => String(text || '').toLowerCase()

/** Semua kata harus ditemukan; kecocokan di ID/judul diurutkan lebih dulu. */
function score(words, primary, secondary) {
  const main = normalize(primary.join(' '))
  const all = `${main} ${normalize(secondary.join(' '))}`
  if (!words.every((w) => all.includes(w))) return 0
  return words.every((w) => main.includes(w)) ? 2 : 1
}

export function searchEverything(query, { cards, backlogItems, docs }, limit = 6) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const pick = (list, toEntry) =>
    list
      .map((source) => {
        const { primary, secondary, ...rest } = toEntry(source)
        return { ...rest, score: score(words, primary, secondary) }
      })
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id, undefined, { numeric: true }))
      .slice(0, limit)
  return [
    {
      type: 'card',
      label: 'Card',
      results: pick(cards, (c) => ({
        id: c.id,
        title: c.title,
        meta: `${c.column} · ${c.assignee}`,
        to: `/board?card=${encodeURIComponent(c.id)}`,
        primary: [c.id, c.title],
        secondary: [c.description, c.assignee, c.division],
      })),
    },
    {
      type: 'story',
      label: 'Story Backlog',
      results: pick(backlogItems, (i) => ({
        id: i.id,
        title: i.title,
        meta: `${i.priority} · ${i.points} SP · Sprint ${i.sprint ?? '-'}`,
        to: `/backlog?story=${encodeURIComponent(i.id)}`,
        primary: [i.id, i.title],
        secondary: [i.owner, i.epic, ...(i.acceptance || [])],
      })),
    },
    {
      type: 'doc',
      label: 'Dokumen Vault',
      results: pick(docs, (d) => ({
        id: d.id,
        title: d.title,
        meta: `${d.category} · ${d.year} · ${d.author}`,
        to: `/vault?doc=${encodeURIComponent(d.id)}`,
        primary: [d.id, d.title],
        secondary: [d.abstract, d.author, d.category, ...(d.tags || [])],
      })),
    },
  ].filter((group) => group.results.length > 0)
}

function SearchDialog({ onClose }) {
  const { boardCards, backlogItems } = useData()
  const navigate = useNavigate()
  const [docs, setDocs] = useState(/** @type {any[] | null} */ (null))
  const [docsError, setDocsError] = useState(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    api('/vault/docs').then((result) => (result.success ? setDocs(result.docs) : setDocsError(result.error)))
  }, [])

  const groups = useMemo(
    () => searchEverything(query, { cards: boardCards, backlogItems, docs: docs || [] }),
    [query, boardCards, backlogItems, docs]
  )
  const results = groups.flatMap((g) => g.results)

  const open = (result) => {
    onClose()
    navigate(result.to)
  }

  const onKeyDown = (e) => {
    if (results.length === 0 || e.nativeEvent.isComposing) return
    const move = (index) => {
      const next = (index + results.length) % results.length
      setActive(next)
      document.getElementById(`gs-option-${next}`)?.scrollIntoView({ block: 'nearest' })
    }
    if (e.key === 'ArrowDown') move(active + 1)
    else if (e.key === 'ArrowUp') move(active - 1)
    else if (e.key === 'Enter') open(results[active])
    else return
    e.preventDefault()
  }

  let index = -1
  return (
    <Modal labelledBy="gs-label" onClose={onClose} className="gs-modal" align="top">
      <div className="gs-input-row">
        <label id="gs-label" htmlFor="gs-input" className="visually-hidden">
          Cari card, story, atau dokumen
        </label>
        <input
          id="gs-input"
          data-autofocus
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="gs-results"
          aria-autocomplete="list"
          aria-activedescendant={results.length ? `gs-option-${active}` : undefined}
          autoComplete="off"
          placeholder="Cari card, story, dokumen…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
        />
        <button type="button" className="vt-close" onClick={onClose} aria-label="Tutup pencarian">
          ×
        </button>
      </div>
      <div id="gs-results" role="listbox" aria-label="Hasil pencarian" className="gs-results">
        {groups.map((group) => (
          <div key={group.type} role="group" aria-labelledby={`gs-group-${group.type}`}>
            <div id={`gs-group-${group.type}`} className="gs-group">
              {group.label}
            </div>
            {group.results.map((result) => {
              index += 1
              const position = index
              return (
                <div
                  key={result.id}
                  id={`gs-option-${position}`}
                  role="option"
                  aria-selected={position === active}
                  className="gs-option"
                  onMouseMove={() => setActive(position)}
                  onClick={() => open(result)}
                >
                  <span className="gs-option-id">{result.id}</span>
                  <span className="gs-option-title">{result.title}</span>
                  <span className="gs-option-meta">{result.meta}</span>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <p className="gs-hint" role="status">
        {!query.trim()
          ? 'Ketik ID, judul, nama, atau tag.'
          : results.length === 0
            ? `Tidak ada hasil untuk “${query.trim()}”.`
            : `${results.length} hasil · ↑ ↓ untuk memilih, Enter untuk membuka`}
        {docsError ? ' Dokumen Vault gagal dimuat.' : docs === null ? ' Memuat dokumen Vault…' : ''}
      </p>
    </Modal>
  )
}

/** Tombol pencarian di topbar dan pintasan Ctrl K (Windows/Linux) atau ⌘K (Mac). */
export default function GlobalSearch() {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((IS_APPLE ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <>
      <button
        type="button"
        className="gs-trigger"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts={IS_APPLE ? 'Meta+K' : 'Control+K'}
        aria-label="Cari card, story, atau dokumen"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <span>Cari card, story, dokumen…</span>
        <kbd>{IS_APPLE ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>
      {open && <SearchDialog onClose={() => setOpen(false)} />}
    </>
  )
}
