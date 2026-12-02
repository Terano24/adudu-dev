import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useData } from '../../context/DataContext.jsx'
import { buildBurndown, pickCurrentSprint } from '../../utils/burndown.js'

const HEIGHT = 200
const PAD = { top: 16, right: 14, bottom: 28, left: 36 }

const formatDay = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
const formatPoints = (value) => (Number.isInteger(value) ? String(value) : value.toLocaleString('id-ID', { maximumFractionDigits: 1 }))

/** Burndown sprint: sisa SP per hari, garis ideal putus-putus vs aktual (PBI-016). */
export default function BurndownChart() {
  const { sprints, boardCards, backlogItems } = useData()
  const [selectedId, setSelectedId] = useState(/** @type {number | null} */ (null))
  const [activeDay, setActiveDay] = useState(/** @type {number | null} */ (null))
  const wrapRef = useRef(null)
  const [width, setWidth] = useState(480)

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))))
    observer.observe(wrapRef.current)
    return () => observer.disconnect()
  }, [])

  const sprint = sprints.find((s) => s.id === selectedId) || pickCurrentSprint(sprints)
  const chart = useMemo(
    () => (sprint ? buildBurndown({ sprint, cards: boardCards, backlogItems }) : null),
    [sprint, boardCards, backlogItems]
  )
  const unlinked = boardCards.filter((card) => !card.pbiId).length

  if (!sprint || !chart) {
    return (
      <div ref={wrapRef} className="bd-empty">
        Belum ada data sprint.
      </div>
    )
  }

  const plotWidth = width - PAD.left - PAD.right
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const maxY = Math.max(1, chart.total)
  const x = (day) => PAD.left + ((day - 1) / Math.max(1, chart.totalDays - 1)) * plotWidth
  const y = (value) => PAD.top + (1 - value / maxY) * plotHeight
  const actual = chart.days.filter((d) => d.remaining !== null)
  const path = (points, key) => points.map((d, i) => `${i ? 'L' : 'M'}${x(d.day).toFixed(1)},${y(d[key]).toFixed(1)}`).join('')
  const yTicks = [...new Set([chart.total, Math.round(chart.total / 2), 0])]
  const xTicks = [...new Set([1, Math.ceil(chart.totalDays / 2), chart.totalDays])]
  const focusDay = activeDay ?? chart.lastDay ?? null
  const focus = focusDay ? chart.days[focusDay - 1] : null

  const moveTo = (clientX, element) => {
    const ratio = (clientX - element.getBoundingClientRect().left - PAD.left) / plotWidth
    setActiveDay(Math.min(chart.totalDays, Math.max(1, Math.round(ratio * (chart.totalDays - 1)) + 1)))
  }

  return (
    <div className="bd-widget">
      <div className="bd-head">
        <div>
          <h3 className="subcard-title">Burndown {sprint.name}</h3>
          <p className="bd-meta">
            {formatDay(sprint.startDate)} – {formatDay(sprint.endDate)} · {chart.storyCount} story · {chart.cardCount} card ·{' '}
            {chart.total} SP
          </p>
        </div>
        <label className="bd-select">
          <span className="visually-hidden">Pilih sprint</span>
          <select
            className="modern-select-input-sm"
            value={sprint.id}
            onChange={(e) => {
              setSelectedId(Number(e.target.value))
              setActiveDay(null)
            }}
          >
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div ref={wrapRef} className="bd-chart-wrap">
        {chart.total === 0 ? (
          <div className="bd-empty">
            Belum ada card yang terhubung ke story {sprint.name}. Hubungkan card ke story (PBI) agar burndown terhitung.
          </div>
        ) : (
          <svg
            width={width}
            height={HEIGHT}
            className="bd-svg"
            role="img"
            tabIndex={0}
            aria-label={
              chart.lastDay
                ? `Burndown ${sprint.name}: tersisa ${chart.days[chart.lastDay - 1].remaining} dari ${chart.total} SP pada hari ${chart.lastDay} dari ${chart.totalDays}. Gunakan panah kiri dan kanan untuk melihat per hari.`
                : `Burndown ${sprint.name}: ${chart.total} SP, sprint belum dimulai.`
            }
            onPointerMove={(e) => moveTo(e.clientX, e.currentTarget)}
            onPointerDown={(e) => moveTo(e.clientX, e.currentTarget)}
            onPointerLeave={() => setActiveDay(null)}
            onKeyDown={(e) => {
              const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
              if (!step) return
              e.preventDefault()
              setActiveDay((day) => Math.min(chart.totalDays, Math.max(1, (day ?? chart.lastDay ?? 1) + step)))
            }}
          >
            {yTicks.map((tick) => (
              <g key={tick}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className="bd-grid" />
                <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="bd-axis">
                  {tick}
                </text>
              </g>
            ))}
            {xTicks.map((tick, i) => (
              <text
                key={tick}
                x={x(tick)}
                y={HEIGHT - 8}
                textAnchor={i === 0 ? 'start' : i === xTicks.length - 1 ? 'end' : 'middle'}
                className="bd-axis"
              >
                H{tick}
              </text>
            ))}
            <path d={path(chart.days, 'ideal')} className="bd-ideal" />
            {focus && <line x1={x(focus.day)} x2={x(focus.day)} y1={PAD.top} y2={PAD.top + plotHeight} className="bd-cursor" />}
            {actual.length > 0 && <path d={path(actual, 'remaining')} className="bd-actual" />}
            {actual.map((d) =>
              d.completedCards.length > 0 ? <circle key={d.day} cx={x(d.day)} cy={y(d.remaining)} r="3.5" className="bd-dot" /> : null
            )}
            {focus?.remaining !== null && focus && <circle cx={x(focus.day)} cy={y(focus.remaining)} r="5" className="bd-dot is-focus" />}
          </svg>
        )}
      </div>

      {chart.total > 0 && (
        <div className="bd-tooltip" aria-live="polite">
          {focus ? (
            <>
              <strong>
                Hari {focus.day} · {formatDay(focus.date)}
              </strong>
              <span>
                Sisa: {focus.remaining === null ? 'belum ada data' : `${focus.remaining} SP`} · ideal {formatPoints(focus.ideal)} SP
              </span>
              <span>
                Selesai hari itu:{' '}
                {focus.completedCards.length > 0
                  ? focus.completedCards.map((c) => `${c.id} (${c.points} SP)`).join(', ')
                  : 'tidak ada'}
              </span>
            </>
          ) : (
            <span>Sprint belum dimulai. Garis aktual muncul setelah {formatDay(sprint.startDate)}.</span>
          )}
        </div>
      )}

      <div className="bd-legend">
        <span>
          <span className="bd-key is-ideal" aria-hidden="true" /> Ideal
        </span>
        <span>
          <span className="bd-key" aria-hidden="true" /> Aktual
        </span>
      </div>
      {unlinked > 0 && <p className="bd-note">{unlinked} card tanpa story tidak dihitung di sprint mana pun.</p>}

      {chart.total > 0 && chart.lastDay > 0 && (
        <details className="bd-table">
          <summary>Tampilkan data per hari</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">Hari</th>
                <th scope="col">Tanggal</th>
                <th scope="col">Sisa SP</th>
                <th scope="col">Card selesai</th>
              </tr>
            </thead>
            <tbody>
              {chart.days.slice(0, chart.lastDay).map((d) => (
                <tr key={d.day}>
                  <td>H{d.day}</td>
                  <td>{formatDay(d.date)}</td>
                  <td>{d.remaining}</td>
                  <td>{d.completedCards.map((c) => c.id).join(', ') || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  )
}
