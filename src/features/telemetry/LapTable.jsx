import React, { useState } from 'react'
import { formatDuration, formatNumber } from './telemetryMath.js'

const PREVIEW = 5

export default function LapTable({ laps, onSelectLap }) {
  const [showAll, setShowAll] = useState(false)
  if (laps.length === 0) return <p className="tm-empty-note">Belum ada lap penuh pada run ini.</p>
  const rows = showAll ? laps : laps.slice(0, PREVIEW)
  return (
    <>
      <table className="tm-lap-table">
        <thead>
          <tr>
            <th scope="col">Lap</th>
            <th scope="col">Waktu</th>
            <th scope="col">km/h</th>
            <th scope="col">km/m³</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((lap) => (
            <tr key={lap.lap} className={lap.isBest ? 'is-best' : undefined}>
              <th scope="row">
                <button type="button" className="tm-link" onClick={() => onSelectLap(lap)} title="Lompat ke lap ini di grafik">
                  {lap.lap}
                </button>
                {lap.isBest && (
                  <span className="tm-best" title="Lap tercepat">
                    ★<span className="visually-hidden"> lap tercepat</span>
                  </span>
                )}
              </th>
              <td>{formatDuration(lap.timeSec, true)}</td>
              <td>{formatNumber(lap.avgSpeed)}</td>
              <td>{formatNumber(lap.efficiency, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="tm-lap-foot">
        <span>★ lap tercepat</span>
        {laps.length > PREVIEW && (
          <button type="button" className="tm-link" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
            {showAll ? 'Tampilkan lebih sedikit' : `Lihat semua ${laps.length} lap`}
          </button>
        )}
      </div>
    </>
  )
}
