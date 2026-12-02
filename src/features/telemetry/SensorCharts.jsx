import React, { useEffect, useMemo, useRef, useState } from 'react'
import { SENSORS, downsample, formatDuration, formatNumber, getSampleAt } from './telemetryMath.js'

const ROW_HEIGHT = 84
const PAD = { top: 10, bottom: 10, left: 52, right: 10 }

/** @returns {[React.MutableRefObject<any>, number]} */
function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(220, Math.round(entry.contentRect.width))))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

function SensorRow({ sensor, samples, range, cursor, width }) {
  const { key, digits } = sensor
  const { points, min, max } = useMemo(() => {
    const inRange = samples.filter((s) => s.t >= range.start && s.t <= range.end)
    const values = inRange.map((s) => s[key])
    return {
      points: downsample(inRange, key),
      min: values.length ? Math.min(...values) : 0,
      max: values.length ? Math.max(...values) : 1,
    }
  }, [samples, range.start, range.end, key])

  const plotWidth = width - PAD.left - PAD.right
  const plotHeight = ROW_HEIGHT - PAD.top - PAD.bottom
  const span = range.end - range.start || 1
  const x = (t) => PAD.left + ((t - range.start) / span) * plotWidth
  const y = (v) => PAD.top + (1 - (v - min) / (max - min || 1)) * plotHeight
  const path = points.map((s, i) => `${i ? 'L' : 'M'}${x(s.t).toFixed(1)},${y(s[key]).toFixed(1)}`).join('')
  const sample = getSampleAt(samples, cursor)

  return (
    <div className={`tm-sensor tm-sensor-${key.toLowerCase()}`}>
      <div className="tm-sensor-label">
        <strong>{sensor.label}</strong>
        <span>{sensor.unit}</span>
      </div>
      <svg width={width} height={ROW_HEIGHT} className="tm-sensor-chart" aria-hidden="true">
        {[max, min].map((tick, i) => (
          <g key={i}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className="tm-grid" />
            <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="tm-axis">
              {formatNumber(tick, digits)}
            </text>
          </g>
        ))}
        <path d={path} className="tm-line" />
        <line x1={x(cursor)} x2={x(cursor)} y1={0} y2={ROW_HEIGHT} className="tm-cursor" />
        {sample && <circle cx={x(sample.t)} cy={y(sample[key])} r="4" className="tm-dot" />}
      </svg>
      <div className="tm-sensor-value">{sample ? formatNumber(sample[key], digits) : '-'}</div>
    </div>
  )
}

/**
 * Satu grafik per sensor dengan skala masing-masing. Kursor waktunya sama untuk
 * semua grafik dan bisa digeser dengan mouse, sentuhan, atau tombol panah.
 */
export default function SensorCharts({ samples, range, cursor, onCursorChange }) {
  const [measureRef, width] = useWidth()
  const clamp = (t) => Math.min(range.end, Math.max(range.start, t))
  const tickCount = width < 420 ? 3 : 5
  const ticks = Array.from({ length: tickCount }, (_, i) => range.start + (i / (tickCount - 1)) * (range.end - range.start))
  const sample = getSampleAt(samples, cursor)

  const moveTo = (event) => {
    const chart = event.currentTarget.querySelector('.tm-sensor-chart')
    if (!chart) return
    const ratio = (event.clientX - chart.getBoundingClientRect().left - PAD.left) / (width - PAD.left - PAD.right)
    if (ratio >= -0.02 && ratio <= 1.02) onCursorChange(clamp(range.start + ratio * (range.end - range.start)))
  }

  return (
    <div
      className="tm-sensors"
      role="slider"
      tabIndex={0}
      aria-label="Kursor waktu semua grafik"
      aria-valuemin={Math.round(range.start)}
      aria-valuemax={Math.round(range.end)}
      aria-valuenow={Math.round(cursor)}
      aria-valuetext={`${formatDuration(cursor)}. ${SENSORS.map(
        (s) => `${s.label} ${sample ? formatNumber(sample[s.key], s.digits) : '-'} ${s.unit}`
      ).join(', ')}`}
      onPointerMove={moveTo}
      onPointerDown={moveTo}
      onKeyDown={(e) => {
        const step = Math.max(1, (range.end - range.start) / 100)
        const next = { ArrowLeft: cursor - step, ArrowRight: cursor + step, Home: range.start, End: range.end }[e.key]
        if (next === undefined) return
        e.preventDefault()
        onCursorChange(clamp(next))
      }}
    >
      <div className="tm-sensor tm-measure" aria-hidden="true">
        <span />
        <span ref={measureRef} />
        <span />
      </div>
      {SENSORS.map((sensor) => (
        <SensorRow key={sensor.key} sensor={sensor} samples={samples} range={range} cursor={cursor} width={width} />
      ))}
      <div className="tm-sensor tm-axis-row" aria-hidden="true">
        <span />
        <svg width={width} height={22}>
          {ticks.map((t, i) => (
            <text
              key={i}
              x={PAD.left + (i / (ticks.length - 1)) * (width - PAD.left - PAD.right)}
              y={15}
              textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}
              className="tm-axis"
            >
              {formatDuration(t)}
            </text>
          ))}
        </svg>
        <span />
      </div>
    </div>
  )
}
