import { requirePermission } from '../access.js'
import { query } from '../db.js'
import { notFound } from '../http.js'
import { route } from '../router.js'

const RUN_COLUMNS = `
  r.id, r.name, r.vehicle_id as "vehicleId", r.circuit, r.driver, r.lap_length_km as "lapLengthKm",
  r.started_at as "startedAt", r.duration_sec as "durationSec", r.lap_count as "lapCount",
  r.sample_count as "sampleCount", r.rate_hz as "rateHz", r.source`

/** Daftar run tersimpan (Replay), terbaru dulu. */
route('GET', '/telemetry/runs', async ({ user }) => {
  requirePermission(user, 'view', 'run')
  const { rows } = await query(`select ${RUN_COLUMNS} from telemetry_runs r order by r.started_at desc`)
  return { runs: rows }
})

/** Satu run beserta seluruh sampelnya. */
route('GET', '/telemetry/runs/:id', async ({ user, params }) => {
  requirePermission(user, 'view', 'run')
  const { rows } = await query(
    `select ${RUN_COLUMNS}, s.samples from telemetry_runs r join telemetry_samples s on s.run_id = r.id where r.id = $1`,
    [params.id]
  )
  if (!rows[0]) throw notFound('Run')
  return { run: rows[0] }
})
