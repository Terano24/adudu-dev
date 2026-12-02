import fs from 'node:fs'

const NUMBER_FIELDS = ['t', 'lap', 'distanceKm', 'speed', 'voltage', 'current', 'power', 'h2Flow', 'fuelCellTempC']

/** Membaca file hasil simulator (.json, atau .csv dengan baris meta "# {...}" di awal). */
export function readRunFile(path) {
  const text = fs.readFileSync(path, 'utf8')
  if (path.endsWith('.json')) return JSON.parse(text)

  const lines = text.split(/\r?\n/).filter(Boolean)
  if (!lines[0]?.startsWith('# ')) throw new Error('CSV harus diawali baris meta "# {...}" dari simulator.')
  const run = JSON.parse(lines[0].slice(2))
  const headers = lines[1].split(',')
  const samples = lines.slice(2).map((line) => {
    const values = Object.fromEntries(line.split(',').map((value, i) => [headers[i], value]))
    const number = (key) => Number(values[key])
    return {
      ...Object.fromEntries(NUMBER_FIELDS.filter((key) => key in values && key !== 'fuelCellTempC').map((key) => [key, number(key)])),
      anomaly: values.anomaly || null,
      status: {
        motorController: values.motorController,
        fuelCell: values.fuelCell,
        fuelCellTempC: number('fuelCellTempC'),
        cooling: values.cooling,
      },
    }
  })
  return { run, samples }
}

/** Validasi lalu ringkas data run untuk disimpan. */
export function prepareRun({ run, samples }) {
  if (!run?.runId || !run?.vehicleId) throw new Error('Meta run tidak lengkap (runId, vehicleId).')
  if (!Array.isArray(samples) || samples.length < 2) throw new Error('Run minimal berisi 2 sampel.')
  for (const sample of samples) {
    for (const key of ['t', 'speed', 'voltage', 'current', 'power', 'h2Flow']) {
      if (!Number.isFinite(sample[key])) throw new Error(`Sampel detik ${sample.t} tidak punya ${key} yang valid.`)
    }
  }
  const lapLength = Number(run.lapLengthKm)
  const last = samples[samples.length - 1]
  const compact = samples.map(({ timestamp: _timestamp, ...rest }) => rest)
  return {
    id: String(run.runId),
    name: run.name || run.runId,
    vehicleId: String(run.vehicleId),
    circuit: run.circuit || null,
    driver: run.driver || null,
    lapLengthKm: lapLength,
    startedAt: run.startedAt,
    durationSec: last.t - samples[0].t + (samples[1].t - samples[0].t),
    lapCount: Math.floor((last.distanceKm ?? 0) / lapLength + 1e-9),
    sampleCount: samples.length,
    rateHz: run.rateHz ?? null,
    source: run.source === 'recorded' ? 'recorded' : 'simulation',
    samples: compact,
  }
}

export async function saveRun(client, prepared, { replace = false } = {}) {
  const exists = await client.query('select 1 from telemetry_runs where id = $1', [prepared.id])
  if (exists.rows[0] && !replace) throw new Error(`Run ${prepared.id} sudah ada. Pakai --replace untuk menimpa.`)
  if (exists.rows[0]) await client.query('delete from telemetry_runs where id = $1', [prepared.id])
  await client.query(
    `insert into telemetry_runs (id, name, vehicle_id, circuit, driver, lap_length_km, started_at, duration_sec, lap_count, sample_count, rate_hz, source)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      prepared.id, prepared.name, prepared.vehicleId, prepared.circuit, prepared.driver, prepared.lapLengthKm,
      prepared.startedAt, prepared.durationSec, prepared.lapCount, prepared.sampleCount, prepared.rateHz, prepared.source,
    ]
  )
  await client.query('insert into telemetry_samples (run_id, samples) values ($1, $2)', [prepared.id, JSON.stringify(prepared.samples)])
}
