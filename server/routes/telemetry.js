import { requirePermission } from '../access.js'
import { query, transaction } from '../db.js'
import { badRequest, notFound, requireText } from '../http.js'
import { route } from '../router.js'
import { notifyComment, notifyReview } from '../notify.js'

const RUN_COLUMNS = `
  r.id, r.name, r.vehicle_id as "vehicleId", r.circuit, r.driver, r.lap_length_km as "lapLengthKm",
  r.started_at as "startedAt", r.duration_sec as "durationSec", r.lap_count as "lapCount",
  r.sample_count as "sampleCount", r.rate_hz as "rateHz", r.source`

/** Daftar run tersimpan (Replay), terbaru dulu. */
route('GET', '/telemetry/runs', async ({ user }) => {
  requirePermission(user, 'view', 'run')
  const { rows } = await query(
    `select ${RUN_COLUMNS},
            (select round(avg(rating)::numeric, 1) from reviews where target_type = 'run' and target_id = r.id) as "avgRating",
            (select count(*)::int from reviews where target_type = 'run' and target_id = r.id) as "reviewCount",
            (select count(*)::int from comments where target_type = 'run' and target_id = r.id) as "commentCount"
     from telemetry_runs r order by r.started_at desc`
  )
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

/** Review dan komentar satu run. */
export async function loadFeedback(db, runId) {
  const [reviews, comments] = await Promise.all([
    db.query(
      `select r.id, u.username, u.name, u.role, r.rating, r.note, r.created_at as "createdAt", r.updated_at as "updatedAt"
       from reviews r join users u on u.id = r.reviewer_id
       where r.target_type = 'run' and r.target_id = $1 order by r.created_at`,
      [runId]
    ),
    db.query(
      `select id, parent_id as "parentId", body as text, time_sec as "timeSec", lap,
              author_username as username, author_name as name, author_role as role, created_at as "createdAt"
       from comments where target_type = 'run' and target_id = $1 order by created_at, id`,
      [runId]
    ),
  ])
  return { reviews: reviews.rows, comments: comments.rows }
}

async function requireRun(db, runId) {
  const { rows } = await db.query('select id, duration_sec, lap_count from telemetry_runs where id = $1', [runId])
  if (!rows[0]) throw notFound('Run')
  return rows[0]
}

route('GET', '/telemetry/runs/:id/feedback', async ({ user, params }) => {
  requirePermission(user, 'view', 'run')
  await requireRun({ query }, params.id)
  return loadFeedback({ query }, params.id)
})

/** Komentar berthread; bisa ditautkan ke detik (timeSec) atau lap tertentu. */
route('POST', '/telemetry/runs/:id/comments', async ({ user, params, body }) => {
  requirePermission(user, 'comment', 'run')
  const data = await body()
  const text = requireText(data.text, 'Komentar', 4000)
  return transaction(async (client) => {
    const run = await requireRun(client, params.id)
    let timeSec = null
    let lap = null
    if (data.timeSec !== undefined && data.timeSec !== null) {
      timeSec = Number(data.timeSec)
      if (!Number.isFinite(timeSec) || timeSec < 0 || timeSec > Number(run.duration_sec) + 1) {
        throw badRequest('Titik waktu berada di luar durasi run.')
      }
    }
    if (data.lap !== undefined && data.lap !== null) {
      lap = Number(data.lap)
      if (!Number.isInteger(lap) || lap < 1 || lap > Math.max(1, run.lap_count + 1)) throw badRequest('Lap tidak ada di run ini.')
    }
    let parentAuthorId = null
    if (data.parentId) {
      const { rows } = await client.query(
        "select id, author_id from comments where id = $1 and target_type = 'run' and target_id = $2",
        [data.parentId, run.id]
      )
      if (!rows[0]) throw badRequest('Komentar yang dibalas tidak ditemukan.')
      parentAuthorId = rows[0].author_id
    }
    const { rows } = await client.query(
      `insert into comments (target_type, target_id, parent_id, body, time_sec, lap, author_id, author_username, author_name, author_role)
       values ('run', $1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [run.id, data.parentId || null, text, timeSec, lap, user.id, user.username, user.name, user.role]
    )
    await notifyComment(client, user, { targetType: 'run', targetId: run.id, text, commentId: rows[0].id, parentAuthorId })
    return { success: true, commentId: rows[0].id, feedback: await loadFeedback(client, run.id) }
  })
})

/** Satu reviewer satu review per run; mengirim ulang memperbarui review. */
route('PUT', '/telemetry/runs/:id/review', async ({ user, params, body }) => {
  requirePermission(user, 'review', 'run')
  const { rating, note } = await body()
  const value = Number(rating)
  if (!Number.isInteger(value) || value < 1 || value > 5) throw badRequest('Rating wajib dipilih (1-5).')
  const content = requireText(note, 'Catatan review', 2000)
  return transaction(async (client) => {
    const run = await requireRun(client, params.id)
    const { rows } = await client.query(
      `insert into reviews (target_type, target_id, reviewer_id, rating, note) values ('run', $1, $2, $3, $4)
       on conflict (target_type, target_id, reviewer_id)
       do update set rating = excluded.rating, note = excluded.note, updated_at = now()
       returning (xmax <> 0) as updated`,
      [run.id, user.id, value, content]
    )
    await notifyReview(client, user, { targetType: 'run', targetId: run.id, rating: value })
    return { success: true, updated: rows[0].updated, feedback: await loadFeedback(client, run.id) }
  })
})

