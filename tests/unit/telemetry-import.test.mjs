import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { prepareRun, readRunFile } from '../../db/telemetry.mjs'

const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'senaflow-sim-'))
const simulate = (file) =>
  execFileSync('python3', ['simulator/sim.py', '--offline', '--seed', '5', '--laps', '2', '--run', 'RUN-T', '--output', file])

test('hasil simulator JSON dan CSV terbaca sama', () => {
  const jsonFile = path.join(folder, 'run.json')
  const csvFile = path.join(folder, 'run.csv')
  simulate(jsonFile)
  simulate(csvFile)
  const fromJson = prepareRun(readRunFile(jsonFile))
  const fromCsv = prepareRun(readRunFile(csvFile))
  assert.equal(fromJson.id, 'RUN-T')
  assert.equal(fromJson.source, 'simulation')
  assert.equal(fromJson.lapCount, 2)
  assert.equal(fromCsv.sampleCount, fromJson.sampleCount)
  assert.deepEqual(fromCsv.samples[10].status, fromJson.samples[10].status)
  assert.equal(fromCsv.samples[10].speed, fromJson.samples[10].speed)
})

test('file run yang rusak ditolak', () => {
  assert.throws(() => prepareRun({ run: { runId: 'X' }, samples: [] }), /Meta run/)
  assert.throws(
    () => prepareRun({ run: { runId: 'X', vehicleId: 'V', lapLengthKm: 1 }, samples: [{ t: 1 }, { t: 2 }] }),
    /speed/
  )
})
