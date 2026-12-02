/** Perhitungan telemetri. KPI, tabel lap, grafik, dan CSV memakai sampel yang sama. */

export const SENSORS = [
  { key: 'speed', label: 'Kecepatan', unit: 'km/h', digits: 1 },
  { key: 'voltage', label: 'Tegangan', unit: 'V', digits: 1 },
  { key: 'current', label: 'Arus', unit: 'A', digits: 1 },
  { key: 'power', label: 'Daya', unit: 'W', digits: 0 },
  { key: 'h2Flow', label: 'Aliran H₂', unit: 'NL/min', digits: 2 },
]

/** Batas normal DC bus untuk sistem 48 V (±10%). */
export const DC_BUS_RANGE = { min: 43.2, max: 52.8 }

/** Jarak (km) dan H2 (NL) kumulatif di setiap sampel, metode trapesium. */
function accumulate(samples) {
  let km = 0
  let nl = 0
  return samples.map((s, i) => {
    if (i > 0) {
      const prev = samples[i - 1]
      const dt = s.t - prev.t
      km += (((prev.speed + s.speed) / 2) * dt) / 3600
      nl += (((prev.h2Flow + s.h2Flow) / 2) * dt) / 60
    }
    return { t: s.t, km, nl }
  })
}

export function computeRunStats(samples) {
  if (!samples || samples.length < 2) return null
  const totals = accumulate(samples)
  const { km, nl } = totals[totals.length - 1]
  const duration = samples[samples.length - 1].t - samples[0].t

  const summarize = (key) => {
    let area = 0
    let min = Infinity
    let max = -Infinity
    samples.forEach((s, i) => {
      min = Math.min(min, s[key])
      max = Math.max(max, s[key])
      if (i > 0) area += ((samples[i - 1][key] + s[key]) / 2) * (s.t - samples[i - 1].t)
    })
    return { avg: duration > 0 ? area / duration : samples[0][key], min, max }
  }

  return {
    durationSec: duration,
    distanceKm: km,
    speed: summarize('speed'),
    voltage: summarize('voltage'),
    current: summarize('current'),
    power: summarize('power'),
    h2Flow: summarize('h2Flow'),
    h2TotalNl: nl,
    efficiency: nl > 0 ? km / (nl / 1000) : null,
  }
}

/** Lap penuh saja; sisa jarak setelah lap terakhir tidak dihitung. */
export function computeLaps(samples, lapLengthKm) {
  if (!samples || samples.length < 2 || !(lapLengthKm > 0)) return []
  const totals = accumulate(samples)
  const laps = []
  let start = { t: totals[0].t, nl: 0 }
  for (let i = 1; i < totals.length; i++) {
    const target = (laps.length + 1) * lapLengthKm
    const prev = totals[i - 1]
    const point = totals[i]
    if (point.km < target) continue
    const ratio = (target - prev.km) / (point.km - prev.km)
    const end = { t: prev.t + ratio * (point.t - prev.t), nl: prev.nl + ratio * (point.nl - prev.nl) }
    const timeSec = end.t - start.t
    const usedNl = end.nl - start.nl
    laps.push({
      lap: laps.length + 1,
      startSec: start.t,
      endSec: end.t,
      timeSec,
      avgSpeed: (lapLengthKm / timeSec) * 3600,
      efficiency: usedNl > 0 ? lapLengthKm / (usedNl / 1000) : null,
    })
    start = end
  }
  const best = Math.min(...laps.map((l) => l.timeSec))
  return laps.map((l) => ({ ...l, isBest: l.timeSec === best }))
}

/** Run tersimpan sebelum run ini (berdasarkan waktu mulai), untuk delta KPI. */
export function getPreviousRun(run, runs) {
  return (
    runs
      .filter((r) => r.id !== run.id && new Date(r.startedAt) < new Date(run.startedAt))
      .sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime())[0] || null
  )
}

/** Sampel terdekat dengan detik tertentu (null jika di luar run). */
export function getSampleAt(samples, time) {
  if (!samples?.length || time < samples[0].t - 1 || time > samples[samples.length - 1].t + 1) return null
  let low = 0
  let high = samples.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (samples[mid].t <= time) low = mid
    else high = mid
  }
  return Math.abs(time - samples[low].t) <= Math.abs(samples[high].t - time) ? samples[low] : samples[high]
}

/** Mengurangi titik grafik tanpa menghilangkan puncak: simpan min dan maks tiap kelompok. */
export function downsample(samples, key, maxPoints = 400) {
  if (samples.length <= maxPoints) return samples
  const size = Math.ceil(samples.length / (maxPoints / 2))
  const points = [samples[0]]
  for (let i = 0; i < samples.length; i += size) {
    const bucket = samples.slice(i, i + size)
    const min = bucket.reduce((a, b) => (b[key] < a[key] ? b : a))
    const max = bucket.reduce((a, b) => (b[key] > a[key] ? b : a))
    points.push(...(min.t <= max.t ? [min, max] : [max, min]))
  }
  points.push(samples[samples.length - 1])
  return points.filter((p, i) => i === 0 || p.t > points[i - 1].t)
}

/** Anomali yang tercatat: awal setiap kejadian beruntun. */
export function listAnomalies(samples) {
  const events = []
  samples.forEach((s, i) => {
    if (s.anomaly && s.anomaly !== samples[i - 1]?.anomaly) events.push({ type: s.anomaly, t: s.t, lap: s.lap })
  })
  return events
}

export const ANOMALY_LABELS = {
  voltage_sag: 'Tegangan turun',
  overheat: 'Fuel cell terlalu panas',
  controller_fault: 'Motor controller mati',
  sensor_spike: 'Lonjakan sensor',
}

export function formatNumber(value, digits = 1) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '-'
  return value.toLocaleString('id-ID', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

/** Detik -> "m:ss" atau "m:ss,d". */
export function formatDuration(totalSeconds, withTenths = false) {
  const factor = withTenths ? 10 : 1
  const units = Math.round(Math.max(0, totalSeconds) * factor)
  const minutes = Math.floor(units / (60 * factor))
  const seconds = Math.floor((units % (60 * factor)) / factor)
  const base = `${minutes}:${String(seconds).padStart(2, '0')}`
  return withTenths ? `${base},${units % 10}` : base
}

export function buildRunCsv(run, samples) {
  const header =
    'run_id,sumber_data,detik,lap,kecepatan_kmh,tegangan_v,arus_a,daya_w,aliran_h2_nl_per_menit,motor_controller,fuel_cell,suhu_fuel_cell_c,pendingin,anomali'
  const source = run.source === 'simulation' ? 'simulasi' : 'rekaman'
  const rows = samples.map((s) =>
    [
      run.id, source, s.t, s.lap ?? '', s.speed, s.voltage, s.current, s.power, s.h2Flow,
      s.status?.motorController ?? '', s.status?.fuelCell ?? '', s.status?.fuelCellTempC ?? '', s.status?.cooling ?? '',
      s.anomaly ?? '',
    ].join(',')
  )
  return `${[header, ...rows].join('\n')}\n`
}
