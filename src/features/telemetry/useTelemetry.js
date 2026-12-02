import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../../services/api.js'

/** Daftar run tersimpan dan detail per run (dengan cache). */
export function useReplayRuns() {
  const [runs, setRuns] = useState(/** @type {any[] | null} */ (null))
  const [listError, setListError] = useState(null)
  const [details, setDetails] = useState(/** @type {Record<string, any>} */ ({}))
  const [detailErrors, setDetailErrors] = useState(/** @type {Record<string, string>} */ ({}))
  const [attempt, setAttempt] = useState(0)
  const pending = useRef(new Set())

  useEffect(() => {
    let isCurrent = true
    api('/telemetry/runs').then((result) => {
      if (!isCurrent) return
      if (result.success) {
        setRuns(result.runs)
        setListError(null)
      } else setListError(result.error)
    })
    return () => {
      isCurrent = false
    }
  }, [attempt])

  /** Memuat sampel satu run sekali saja; dipanggil untuk run aktif dan run pembanding. */
  const loadDetail = useCallback(
    async (id) => {
      if (!id || details[id] || pending.current.has(id)) return
      pending.current.add(id)
      const result = await api(`/telemetry/runs/${encodeURIComponent(id)}`)
      pending.current.delete(id)
      if (result.success) setDetails((current) => ({ ...current, [id]: result.run }))
      else setDetailErrors((current) => ({ ...current, [id]: result.error }))
    },
    [details]
  )

  const retry = useCallback(() => {
    setListError(null)
    setDetailErrors({})
    setAttempt((n) => n + 1)
  }, [])

  return { runs, listError, details, detailErrors, retry, loadDetail }
}

const LIVE_TIMEOUT_MS = 5000
const MAX_LIVE_SAMPLES = 36_000

/**
 * Stream Live dari broker MQTT lewat WebSocket (VITE_MQTT_WS_URL).
 * Sebuah run dianggap Live hanya selama pesannya masih datang (< 5 detik) dan belum "end".
 */
export function useLiveTelemetry() {
  const url = import.meta.env.VITE_MQTT_WS_URL
  const [connection, setConnection] = useState(url ? 'connecting' : 'disabled') // disabled | connecting | connected | error
  const [streams, setStreams] = useState(/** @type {Record<string, any>} */ ({}))
  const [now, setNow] = useState(() => Date.now())
  const buffer = useRef(/** @type {Record<string, any>} */ ({}))

  useEffect(() => {
    if (!url) return undefined
    let client
    let isActive = true
    import('mqtt')
      .then(({ default: mqtt }) => {
        if (!isActive) return
        client = mqtt.connect(url, {
          username: import.meta.env.VITE_MQTT_USERNAME || undefined,
          password: import.meta.env.VITE_MQTT_PASSWORD || undefined,
          reconnectPeriod: 5000,
          connectTimeout: 8000,
        })
        client.on('connect', () => {
          setConnection('connected')
          client.subscribe('senaflow/telemetry/+/+')
        })
        client.on('error', () => setConnection('error'))
        client.on('offline', () => setConnection('error'))
        client.on('close', () => setConnection((current) => (current === 'connected' ? 'error' : current)))
        client.on('message', (_topic, payload) => {
          let message
          try {
            message = JSON.parse(payload.toString())
          } catch {
            return
          }
          if (!message?.runId) return
          const stream = buffer.current[message.runId] || { samples: [], meta: null, ended: false }
          if (message.event === 'end') stream.ended = true
          else if (Number.isFinite(message.t) && Number.isFinite(message.speed)) {
            const { event: _e, vehicleId, runId, lapLengthKm, circuit, driver, ...sample } = message
            stream.meta = { id: runId, vehicleId, lapLengthKm, circuit, driver, name: `Live ${runId}`, source: 'simulation' }
            if (stream.samples.length >= MAX_LIVE_SAMPLES) stream.samples.shift()
            stream.samples.push(sample)
            stream.ended = false
          }
          stream.lastAt = Date.now()
          buffer.current[message.runId] = stream
        })
      })
      .catch(() => setConnection('error'))

    // Gabungkan pesan yang masuk dua kali per detik supaya tidak me-render setiap pesan.
    const timer = setInterval(() => {
      setNow(Date.now())
      setStreams(
        Object.fromEntries(
          Object.entries(buffer.current).map(([id, s]) => [id, { ...s, samples: [...s.samples] }])
        )
      )
    }, 500)
    return () => {
      isActive = false
      clearInterval(timer)
      client?.end(true)
    }
  }, [url])

  const liveRuns = Object.values(streams)
    .filter((s) => s.meta && !s.ended && now - s.lastAt < LIVE_TIMEOUT_MS)
    .map((s) => ({ ...s.meta, startedAt: new Date(s.lastAt - s.samples.at(-1).t * 1000).toISOString(), samples: s.samples }))

  return { connection, liveRuns, isConfigured: Boolean(url) }
}
