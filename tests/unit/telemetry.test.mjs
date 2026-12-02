import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { call, closePool, login, resetDatabase } from './helpers.mjs'
import {
  buildRunCsv,
  computeLaps,
  computeRunStats,
  getPreviousRun,
  getSampleAt,
  listAnomalies,
} from '../../src/features/telemetry/telemetryMath.js'

let cookie
before(async () => {
  resetDatabase()
  cookie = await login('anggota')
})
after(closePool)

test('daftar run butuh login dan berisi metadata lengkap', async () => {
  assert.equal((await call('GET', '/telemetry/runs')).status, 401)
  const { status, data } = await call('GET', '/telemetry/runs', { cookie })
  assert.equal(status, 200)
  assert.deepEqual(data.runs.map((r) => r.id), ['RUN-2026-003', 'RUN-2026-002', 'RUN-2026-001'])
  for (const key of ['name', 'circuit', 'startedAt', 'durationSec', 'lapCount', 'driver']) assert.ok(key in data.runs[0], key)
})

test('detail run memuat sampel; run tidak dikenal 404', async () => {
  const { data } = await call('GET', '/telemetry/runs/RUN-2026-003', { cookie })
  assert.equal(data.run.samples.length, data.run.sampleCount)
  assert.equal((await call('GET', '/telemetry/runs/RUN-X', { cookie })).status, 404)
})

test('KPI, lap, dan efisiensi dihitung konsisten dari sampel', async () => {
  const { data } = await call('GET', '/telemetry/runs/RUN-2026-001', { cookie })
  const { samples, lapLengthKm } = data.run
  const stats = computeRunStats(samples)
  assert.ok(stats.speed.avg > 20 && stats.speed.avg < 35, `kecepatan ${stats.speed.avg}`)
  assert.ok(Math.abs(stats.efficiency - stats.distanceKm / (stats.h2TotalNl / 1000)) < 1e-9)
  const laps = computeLaps(samples, lapLengthKm)
  assert.equal(laps.length, data.run.lapCount)
  assert.equal(laps.filter((l) => l.isBest).length, 1)
  assert.ok(laps.every((l) => Math.abs((lapLengthKm / l.timeSec) * 3600 - l.avgSpeed) < 1e-9))
})

test('delta hanya punya pembanding jika ada run sebelumnya', async () => {
  const { data } = await call('GET', '/telemetry/runs', { cookie })
  const [latest, , oldest] = data.runs
  assert.equal(getPreviousRun(latest, data.runs).id, 'RUN-2026-002')
  assert.equal(getPreviousRun(oldest, data.runs), null)
})

test('anomali, kursor, dan CSV', async () => {
  const { data } = await call('GET', '/telemetry/runs/RUN-2026-003', { cookie })
  const { samples } = data.run
  assert.ok(listAnomalies(samples).length > 0)
  assert.equal(getSampleAt(samples, 100.2).t, 100)
  assert.equal(getSampleAt(samples, 999999), null)
  const csv = buildRunCsv(data.run, samples).trim().split('\n')
  assert.equal(csv.length, samples.length + 1)
  assert.match(csv[1], /^RUN-2026-003,simulasi,/)
})
