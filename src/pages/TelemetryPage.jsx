import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import LapTable from '../features/telemetry/LapTable.jsx'
import RunFeedback from '../features/telemetry/RunFeedback.jsx'
import SensorCharts from '../features/telemetry/SensorCharts.jsx'
import {
  ANOMALY_LABELS,
  DC_BUS_RANGE,
  buildRunCsv,
  computeLaps,
  computeRunStats,
  formatDuration,
  formatNumber,
  getPreviousRun,
  getSampleAt,
  listAnomalies,
} from '../features/telemetry/telemetryMath.js'
import { useLiveTelemetry, useReplayRuns } from '../features/telemetry/useTelemetry.js'

const WINDOWS = [
  { value: 60, label: '1 mnt' },
  { value: 300, label: '5 mnt' },
  { value: null, label: 'Seluruh run' },
]

const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })

const KPIS = [
  { key: 'speed', label: 'Kecepatan rata-rata', unit: 'km/h', digits: 1, value: (s) => s.speed.avg, note: (s) => `maks ${formatNumber(s.speed.max)}` },
  { key: 'voltage', label: 'Tegangan rata-rata', unit: 'V', digits: 1, value: (s) => s.voltage.avg, note: (s) => `min ${formatNumber(s.voltage.min)} · maks ${formatNumber(s.voltage.max)}` },
  { key: 'current', label: 'Arus rata-rata', unit: 'A', digits: 2, value: (s) => s.current.avg, note: (s) => `puncak ${formatNumber(s.current.max)} A` },
  { key: 'power', label: 'Daya rata-rata', unit: 'W', digits: 0, value: (s) => s.power.avg, note: (s) => `puncak ${formatNumber(s.power.max, 0)} W`, lowerIsBetter: true },
  { key: 'h2', label: 'Total aliran H₂', unit: 'NL', digits: 1, value: (s) => s.h2TotalNl, note: (s) => `rata-rata ${formatNumber(s.h2Flow.avg, 2)} NL/min`, lowerIsBetter: true },
  { key: 'efficiency', label: 'Efisiensi', unit: 'km/m³ H₂', digits: 0, value: (s) => s.efficiency, note: (s) => `${formatNumber(s.distanceKm, 2)} km ditempuh`, primary: true },
]

function Delta({ value, previous, previousId, digits, lowerIsBetter }) {
  const diff = Number((value - previous).toFixed(digits))
  if (diff === 0) return <span className="tm-delta">sama dengan {previousId}</span>
  const isGood = diff > 0 !== Boolean(lowerIsBetter)
  return (
    <span className={`tm-delta ${isGood ? 'is-good' : 'is-bad'}`}>
      <span aria-hidden="true">{diff > 0 ? '▲' : '▼'}</span>
      <span className="visually-hidden">{diff > 0 ? 'naik' : 'turun'}</span> {formatNumber(Math.abs(diff), digits)} vs{' '}
      {previousId}
    </span>
  )
}

function downloadCsv(run, samples) {
  const url = URL.createObjectURL(new Blob([buildRunCsv(run, samples)], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${run.id}${run.source === 'simulation' ? '-simulasi' : ''}.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function TelemetryPage() {
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('run')
  const { runs, listError, details, detailErrors, retry, loadDetail } = useReplayRuns()
  const live = useLiveTelemetry()
  const [windowSize, setWindowSize] = useState(/** @type {number | null} */ (null))
  const [windowStart, setWindowStart] = useState(0)
  const [cursorTime, setCursorTime] = useState(/** @type {number | null} */ (null))
  const [followLive, setFollowLive] = useState(true)

  const replayRuns = useMemo(() => runs || [], [runs])
  // Run Live yang punya ID sama dengan run tersimpan tetap ditampilkan sebagai Live selama stream aktif.
  const activeId = selectedId || live.liveRuns[0]?.id || replayRuns[0]?.id || null
  const activeLive = live.liveRuns.find((r) => r.id === activeId)
  const replayMeta = replayRuns.find((r) => r.id === activeId)
  const replayDetail = details[activeId]
  const run = activeLive || replayDetail || replayMeta || null
  const samples = activeLive ? activeLive.samples : replayDetail?.samples || null
  const detailError = activeLive ? null : detailErrors[activeId]

  useEffect(() => {
    if (!activeLive && replayMeta) loadDetail(replayMeta.id)
  }, [activeLive, replayMeta, loadDetail])

  const selectRun = (id) => {
    setParams(id ? { run: id } : {}, { replace: false })
    setCursorTime(null)
    setWindowStart(0)
    setFollowLive(true)
  }

  // Lompat ke detik tertentu dari URL (?t=…), dipakai oleh komentar di PBI-015.
  const urlTime = params.get('t')
  useEffect(() => {
    if (urlTime !== null && Number.isFinite(Number(urlTime))) setCursorTime(Number(urlTime))
  }, [urlTime, activeId])

  const highlightComment = Number(params.get('comment')) || null
  const onFeedbackLoaded = useCallback(
    (feedback) => {
      const target = feedback.comments.find((c) => c.id === highlightComment)
      if (!target) return
      if (target.timeSec !== null) setCursorTime(Number(target.timeSec))
      requestAnimationFrame(() => document.getElementById(`run-comment-${target.id}`)?.scrollIntoView({ block: 'center' }))
    },
    [highlightComment]
  )

  const stats = useMemo(() => (samples ? computeRunStats(samples) : null), [samples])
  const laps = useMemo(() => (samples && run ? computeLaps(samples, Number(run.lapLengthKm)) : []), [samples, run])
  const anomalies = useMemo(() => (samples ? listAnomalies(samples) : []), [samples])

  // Run Live belum selesai, jadi belum sebanding dengan run tersimpan: delta hanya untuk Replay.
  const previousRun = run && !activeLive ? getPreviousRun(run, replayRuns) : null
  useEffect(() => {
    if (previousRun) loadDetail(previousRun.id)
  }, [previousRun, loadDetail])
  const previousStats = useMemo(
    () => (previousRun && details[previousRun.id] ? computeRunStats(details[previousRun.id].samples) : null),
    [previousRun, details]
  )

  // Rentang waktu grafik
  const firstT = samples?.[0]?.t ?? 0
  const lastT = samples?.[samples.length - 1]?.t ?? 0
  const duration = lastT - firstT
  const size = windowSize === null ? duration : Math.min(windowSize, duration)
  const start = activeLive && followLive ? lastT - size : Math.min(firstT + windowStart, lastT - size)
  const range = { start, end: start + size }
  const cursor =
    activeLive && followLive ? lastT : Math.min(range.end, Math.max(range.start, cursorTime ?? (range.start + range.end) / 2))
  const sampleAtCursor = samples ? getSampleAt(samples, cursor) : null

  const moveCursor = (t) => {
    setFollowLive(false)
    setCursorTime(t)
  }
  const jumpTo = (t) => {
    setFollowLive(false)
    if (windowSize !== null && (t < range.start || t > range.end)) setWindowStart(Math.max(0, t - firstT - size / 2))
    setCursorTime(t)
  }

  const isLoadingList = runs === null && !listError
  const hasAnyRun = replayRuns.length > 0 || live.liveRuns.length > 0
  const busOk = stats && stats.voltage.avg >= DC_BUS_RANGE.min && stats.voltage.avg <= DC_BUS_RANGE.max
  const status = sampleAtCursor?.status
  // Butuh minimal dua sampel (stats) karena DC bus memakai rata-rata run yang sama dengan KPI.
  const systems = status && stats
    ? [
        { label: 'DC bus (rata-rata run)', value: `${formatNumber(stats.voltage.avg)} V`, ok: busOk },
        { label: 'Motor controller', value: status.motorController, ok: status.motorController === 'OK' },
        { label: 'Fuel cell H₂', value: `${status.fuelCell} · ${formatNumber(status.fuelCellTempC)} °C`, ok: status.fuelCell === 'OK' },
        { label: 'Pendingin', value: status.cooling, ok: status.cooling === 'OK' },
      ]
    : []

  return (
    <div className="tm-page">
      <header className="tm-head">
        <div>
          <h1 className="tm-title">Telemetry</h1>
          <p className="tm-subtitle">Hasil run kendaraan per sensor. Semua angka dihitung dari data run.</p>
        </div>
        {run && (
          <div className="tm-head-badges">
            {activeLive ? (
              <span className="tm-mode is-live">
                <span className="tm-live-dot" aria-hidden="true" /> Live
              </span>
            ) : (
              <span className="tm-mode">Replay · data rekaman</span>
            )}
            {run.source === 'simulation' && <span className="tm-mode is-muted">Data simulasi</span>}
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!samples?.length}
              onClick={() => downloadCsv(run, samples)}
            >
              Export CSV
            </button>
          </div>
        )}
      </header>

      {live.connection === 'error' && (
        <p className="tm-alert" role="alert">
          Koneksi ke broker MQTT gagal, jadi mode Live tidak tersedia. Run tersimpan (Replay) tetap bisa dibuka.
        </p>
      )}
      {live.connection === 'connecting' && (
        <p className="tm-info" role="status">
          Menghubungkan ke broker MQTT…
        </p>
      )}
      {live.connection === 'connected' && live.liveRuns.length === 0 && (
        <p className="tm-info" role="status">
          Terhubung ke broker. Belum ada run yang sedang dikirim simulator.
        </p>
      )}

      {listError ? (
        <div className="tm-state is-error" role="alert">
          <p className="tm-state-title">Daftar run gagal dimuat</p>
          <p>{listError}</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
            Coba lagi
          </button>
        </div>
      ) : isLoadingList ? (
        <div className="tm-skeleton-list" role="status">
          <span className="visually-hidden">Memuat daftar run…</span>
          {[1, 2, 3].map((n) => (
            <span key={n} className="tm-skeleton" />
          ))}
        </div>
      ) : !hasAnyRun ? (
        <div className="tm-state">
          <p className="tm-state-title">Belum ada run</p>
          <p>
            Jalankan simulator lalu impor hasilnya dengan <code>npm run telemetry:import</code>, atau kirim data Live lewat
            broker MQTT.
          </p>
        </div>
      ) : (
        <>
          <section className="tm-card" aria-labelledby="tm-runs-title">
            <h2 id="tm-runs-title" className="tm-card-title">
              Daftar run
            </h2>
            <div className="tm-table-scroll">
              <table className="tm-run-table">
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Nama</th>
                    <th scope="col">Sirkuit</th>
                    <th scope="col">Tanggal</th>
                    <th scope="col">Durasi</th>
                    <th scope="col">Lap</th>
                    <th scope="col">Driver</th>
                    <th scope="col">Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {[...live.liveRuns.map((r) => ({ ...r, isLive: true })), ...replayRuns].map((r) => {
                    const isActive = r.id === activeId && Boolean(r.isLive) === Boolean(activeLive)
                    const runLaps = r.isLive ? computeLaps(r.samples, Number(r.lapLengthKm)).length : r.lapCount
                    return (
                      <tr key={`${r.isLive ? 'live' : 'replay'}-${r.id}`} className={isActive ? 'is-active' : undefined}>
                        <th scope="row">
                          <button
                            type="button"
                            className="tm-link"
                            aria-current={isActive ? 'true' : undefined}
                            onClick={() => selectRun(r.id)}
                          >
                            {r.id}
                          </button>
                          {r.isLive && <span className="tm-chip-live">Live</span>}
                        </th>
                        <td data-label="Nama">{r.name}</td>
                        <td data-label="Sirkuit">{r.circuit || '-'}</td>
                        <td data-label="Tanggal">{formatDate(r.startedAt)}</td>
                        <td data-label="Durasi">{formatDuration(r.isLive ? r.samples.at(-1).t : r.durationSec)}</td>
                        <td data-label="Lap">{runLaps}</td>
                        <td data-label="Driver">{r.driver || '-'}</td>
                        <td data-label="Rating">
                          {r.avgRating ? `★ ${formatNumber(r.avgRating)} (${r.reviewCount})` : r.isLive ? '-' : 'Belum ada'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {selectedId && !run && (
            <p className="tm-alert" role="alert">
              Run {selectedId} tidak ditemukan atau stream Live-nya sudah berakhir.
            </p>
          )}

          {run && (
            <>
              <section className="tm-card tm-run-bar" aria-label={`Informasi ${run.id}`}>
                <dl className="tm-meta">
                  {[
                    ['Run', `${run.id} · ${run.name}`],
                    ['Sirkuit', run.circuit || '-'],
                    ['Tanggal', formatDate(run.startedAt)],
                    ['Durasi', formatDuration(activeLive ? duration : run.durationSec ?? duration)],
                    ['Lap penuh', laps.length],
                    ['Driver', run.driver || '-'],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="tm-window">
                  <div className="tm-segmented" role="group" aria-label="Rentang waktu grafik">
                    {WINDOWS.map((option) => (
                      <button
                        key={option.label}
                        type="button"
                        aria-pressed={windowSize === option.value}
                        onClick={() => {
                          setWindowSize(option.value)
                          setWindowStart(0)
                        }}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                  {size < duration && !(activeLive && followLive) && (
                    <label className="tm-slider">
                      <span>
                        {formatDuration(range.start)} – {formatDuration(range.end)}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={Math.max(0, duration - size)}
                        step={1}
                        value={Math.max(0, start - firstT)}
                        aria-label="Geser rentang waktu grafik"
                        onChange={(e) => setWindowStart(Number(e.target.value))}
                      />
                    </label>
                  )}
                  {activeLive && !followLive && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setFollowLive(true)}>
                      Ikuti data terbaru
                    </button>
                  )}
                </div>
              </section>

              {detailError && !samples ? (
                <div className="tm-state is-error" role="alert">
                  <p className="tm-state-title">Data sensor gagal dimuat</p>
                  <p>{detailError}</p>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
                    Coba lagi
                  </button>
                </div>
              ) : !samples ? (
                <div className="tm-skeleton-list" role="status">
                  <span className="visually-hidden">Memuat data sensor…</span>
                  <span className="tm-skeleton is-tall" />
                </div>
              ) : !stats ? (
                <div className="tm-state">
                  <p className="tm-state-title">Data sensor belum cukup</p>
                  <p>Menunggu sampel berikutnya dari simulator.</p>
                </div>
              ) : (
                <>
                  <section className="tm-kpis" aria-label={`Ringkasan ${run.id}`}>
                    {KPIS.map((kpi) => {
                      const value = kpi.value(stats)
                      return (
                        <div key={kpi.key} className={`tm-kpi ${kpi.primary ? 'is-primary' : ''}`}>
                          <span className="tm-kpi-label">{kpi.label}</span>
                          <span className="tm-kpi-value">
                            {formatNumber(value, kpi.digits)} <small>{kpi.unit}</small>
                          </span>
                          <span className="tm-kpi-note">
                            {previousStats ? (
                              <Delta
                                value={value}
                                previous={kpi.value(previousStats)}
                                previousId={previousRun.id}
                                digits={kpi.digits}
                                lowerIsBetter={kpi.lowerIsBetter}
                              />
                            ) : (
                              kpi.note(stats)
                            )}
                          </span>
                        </div>
                      )
                    })}
                  </section>

                  <div className="tm-layout">
                    <section className="tm-card" aria-labelledby="tm-chart-title">
                      <div className="tm-card-head">
                        <h2 id="tm-chart-title" className="tm-card-title">
                          Grafik per sensor
                        </h2>
                        <span>
                          Kursor <strong>{formatDuration(cursor)}</strong>
                          {sampleAtCursor ? ` · lap ${sampleAtCursor.lap}` : ''}
                        </span>
                      </div>
                      <p className="tm-hint">Setiap grafik punya skala sendiri. Geser kursor dengan mouse, sentuhan, atau tombol panah.</p>
                      <SensorCharts samples={samples} range={range} cursor={cursor} onCursorChange={moveCursor} />
                    </section>

                    <div className="tm-side">
                      <section className="tm-card" aria-labelledby="tm-status-title">
                        <div className="tm-card-head">
                          <h2 id="tm-status-title" className="tm-card-title">
                            Status sistem
                          </h2>
                          <span className={`tm-status-pill ${systems.every((s) => s.ok) ? 'is-ok' : 'is-bad'}`}>
                            {systems.every((s) => s.ok) ? 'Normal' : 'Perlu diperiksa'}
                          </span>
                        </div>
                        <p className="tm-hint">Kondisi pada posisi kursor ({formatDuration(cursor)}).</p>
                        <dl className="tm-systems">
                          {systems.map((row) => (
                            <div key={row.label}>
                              <dt>{row.label}</dt>
                              <dd className={row.ok ? 'is-ok' : 'is-bad'}>
                                <span aria-hidden="true">{row.ok ? '✓' : '!'}</span> {row.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                        <h3 className="tm-subtitle-small">Anomali tercatat ({anomalies.length})</h3>
                        {anomalies.length === 0 ? (
                          <p className="tm-empty-note">Tidak ada anomali pada run ini.</p>
                        ) : (
                          <ul className="tm-anomalies">
                            {anomalies.map((a) => (
                              <li key={`${a.type}-${a.t}`}>
                                <button type="button" className="tm-link" onClick={() => jumpTo(a.t)}>
                                  {formatDuration(a.t)}
                                </button>{' '}
                                {ANOMALY_LABELS[a.type] || a.type} · lap {a.lap}
                              </li>
                            ))}
                          </ul>
                        )}
                      </section>

                      <section className="tm-card" aria-labelledby="tm-lap-title">
                        <h2 id="tm-lap-title" className="tm-card-title">
                          Waktu per lap
                        </h2>
                        <LapTable key={run.id} laps={laps} onSelectLap={(lap) => jumpTo(lap.startSec)} />
                      </section>
                    </div>
                  </div>

                  {activeLive ? (
                    <p className="tm-info">Review dan komentar tersedia setelah run Live disimpan dan diimpor sebagai Replay.</p>
                  ) : (
                    <RunFeedback
                      run={run}
                      anchor={{ time: cursor, lap: sampleAtCursor?.lap }}
                      highlightId={highlightComment}
                      onLoaded={onFeedbackLoaded}
                      onJump={(t) => {
                        jumpTo(Number(t))
                        document.getElementById('tm-chart-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                      onJumpLap={(lapNumber) => {
                        const lap = laps.find((l) => l.lap === lapNumber)
                        const firstSample = samples.find((s) => s.lap === lapNumber)
                        jumpTo(lap ? lap.startSec : firstSample?.t ?? 0)
                        document.getElementById('tm-chart-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                    />
                  )}
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
