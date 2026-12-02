import { isAdmin, requirePermission } from '../access.js'
import { nextId, query, transaction } from '../db.js'
import { badRequest, conflict, forbidden, notFound, optionalText, requireText } from '../http.js'
import { route } from '../router.js'

// ---------------- Onboarding ----------------

async function loadOnboarding(db, userId) {
  const [steps, progress] = await Promise.all([
    db.query(
      `select s.id, s.title, s.description, s.link_path as "linkPath", s.doc_id as "docId", d.title as "docTitle", s.position
       from onboarding_steps s left join vault_documents d on d.id = s.doc_id order by s.position, s.id`
    ),
    db.query('select step_id as "stepId", completed_at as "completedAt" from onboarding_progress where user_id = $1', [userId]),
  ])
  return { steps: steps.rows, progress: progress.rows }
}

async function validateStep(db, data, partial) {
  const out = {}
  if (!partial || data.title !== undefined) out.title = requireText(data.title, 'Judul langkah', 200)
  if (!partial || data.description !== undefined) out.description = optionalText(data.description, 1000)
  if (data.linkPath !== undefined) {
    const path = optionalText(data.linkPath, 300)
    // Hanya tautan di dalam aplikasi, supaya langkah tidak mengarah ke situs lain.
    if (path && (!path.startsWith('/') || path.startsWith('//'))) throw badRequest('Tautan harus diawali "/" (halaman di aplikasi).')
    out.link_path = path || null
  }
  if (data.docId !== undefined) {
    if (data.docId) {
      const { rows } = await db.query('select id from vault_documents where id = $1', [data.docId])
      if (!rows[0]) throw badRequest('Dokumen Vault tidak ditemukan.')
    }
    out.doc_id = data.docId || null
  }
  return out
}

route('GET', '/onboarding', async ({ user }) => {
  requirePermission(user, 'view', 'onboarding')
  return loadOnboarding({ query }, user.id)
})

/** Progres tersimpan per pengguna. */
route('PUT', '/onboarding/steps/:id/progress', async ({ user, params, body }) => {
  requirePermission(user, 'progress', 'onboarding')
  const { done } = await body()
  const { rows } = await query('select id from onboarding_steps where id = $1', [params.id])
  if (!rows[0]) throw notFound('Langkah')
  if (done) {
    await query('insert into onboarding_progress (user_id, step_id) values ($1, $2) on conflict do nothing', [user.id, params.id])
  } else {
    await query('delete from onboarding_progress where user_id = $1 and step_id = $2', [user.id, params.id])
  }
  return loadOnboarding({ query }, user.id)
})

route('POST', '/onboarding/steps', async ({ user, body }) => {
  requirePermission(user, 'manage', 'onboarding')
  return transaction(async (client) => {
    const fields = await validateStep(client, await body(), false)
    const { rows } = await client.query('select coalesce(max(position), 0) + 1 as next from onboarding_steps')
    await client.query(
      'insert into onboarding_steps (title, description, link_path, doc_id, position) values ($1,$2,$3,$4,$5)',
      [fields.title, fields.description, fields.link_path ?? null, fields.doc_id ?? null, rows[0].next]
    )
    return loadOnboarding(client, user.id)
  })
})

route('PATCH', '/onboarding/steps/:id', async ({ user, params, body }) => {
  requirePermission(user, 'manage', 'onboarding')
  return transaction(async (client) => {
    const fields = await validateStep(client, await body(), true)
    const entries = Object.entries(fields)
    if (entries.length > 0) {
      const sets = entries.map(([column], i) => `${column} = $${i + 2}`).join(', ')
      const { rowCount } = await client.query(`update onboarding_steps set ${sets} where id = $1`, [
        params.id,
        ...entries.map(([, v]) => v),
      ])
      if (!rowCount) throw notFound('Langkah')
    }
    return loadOnboarding(client, user.id)
  })
})

route('DELETE', '/onboarding/steps/:id', async ({ user, params }) => {
  requirePermission(user, 'manage', 'onboarding')
  const { rowCount } = await query('delete from onboarding_steps where id = $1', [params.id])
  if (!rowCount) throw notFound('Langkah')
  return loadOnboarding({ query }, user.id)
})

/** Urutan baru: daftar ID lengkap dari atas ke bawah. */
route('POST', '/onboarding/steps/reorder', async ({ user, body }) => {
  requirePermission(user, 'manage', 'onboarding')
  const { ids } = await body()
  return transaction(async (client) => {
    const { rows } = await client.query('select id from onboarding_steps')
    const known = rows.map((r) => r.id).sort((a, b) => a - b)
    const given = Array.isArray(ids) ? ids.map(Number) : []
    if (given.length !== known.length || [...given].sort((a, b) => a - b).some((id, i) => id !== known[i])) {
      throw badRequest('Urutan harus memuat semua langkah tepat satu kali.')
    }
    for (const [index, id] of given.entries()) {
      await client.query('update onboarding_steps set position = $2 where id = $1', [id, index + 1])
    }
    return loadOnboarding(client, user.id)
  })
})

// ---------------- Arsip evaluasi ----------------

async function loadEvaluations(db) {
  const [retros, actions, lessons] = await Promise.all([
    db.query(
      `select r.id, r.title, r.sprint_id as "sprintId", s.name as "sprintName", r.event_date as "eventDate",
              r.went_well as "wentWell", r.to_improve as "toImprove", r.created_by as "createdById",
              u.name as "createdByName", r.created_at as "createdAt"
       from retrospectives r left join sprints s on s.id = r.sprint_id left join users u on u.id = r.created_by
       order by r.event_date desc, r.id desc`
    ),
    db.query(
      `select a.id, a.retro_id as "retroId", a.text, a.card_id as "cardId", c.column_name as "cardColumn"
       from retro_actions a left join cards c on c.id = a.card_id order by a.position, a.id`
    ),
    db.query(
      `select l.id, l.title, l.body, l.tags, l.created_by as "createdById", u.name as "createdByName", l.created_at as "createdAt"
       from lessons l left join users u on u.id = l.created_by order by l.created_at desc, l.id desc`
    ),
  ])
  return {
    retrospectives: retros.rows.map((r) => ({ ...r, actions: actions.rows.filter((a) => a.retroId === r.id) })),
    lessons: lessons.rows,
  }
}

const requireOwner = (user, row) => {
  if (!isAdmin(user) && row.created_by !== user.id) throw forbidden('Hanya pembuat entri atau Admin/PO yang dapat menghapusnya.')
}

route('GET', '/evaluations', async ({ user }) => {
  requirePermission(user, 'view', 'evaluation')
  return loadEvaluations({ query })
})

route('POST', '/retrospectives', async ({ user, body }) => {
  requirePermission(user, 'create', 'evaluation')
  const data = await body()
  const title = requireText(data.title, 'Judul retrospective', 200)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.eventDate || ''))) throw badRequest('Tanggal wajib diisi.')
  const actions = (Array.isArray(data.actions) ? data.actions : []).map((a) => optionalText(a, 300)).filter(Boolean)
  return transaction(async (client) => {
    if (data.sprintId) {
      const { rows } = await client.query('select id from sprints where id = $1', [data.sprintId])
      if (!rows[0]) throw badRequest('Sprint tidak ditemukan.')
    }
    const { rows } = await client.query(
      `insert into retrospectives (title, sprint_id, event_date, went_well, to_improve, created_by)
       values ($1,$2,$3,$4,$5,$6) returning id`,
      [title, data.sprintId || null, data.eventDate, optionalText(data.wentWell, 4000), optionalText(data.toImprove, 4000), user.id]
    )
    for (const [index, text] of actions.entries()) {
      await client.query('insert into retro_actions (retro_id, text, position) values ($1,$2,$3)', [rows[0].id, text, index])
    }
    return loadEvaluations(client)
  })
})

route('DELETE', '/retrospectives/:id', async ({ user, params }) => {
  requirePermission(user, 'create', 'evaluation')
  const { rows } = await query('select created_by from retrospectives where id = $1', [params.id])
  if (!rows[0]) throw notFound('Retrospective')
  requireOwner(user, rows[0])
  await query('delete from retrospectives where id = $1', [params.id])
  return loadEvaluations({ query })
})

/** Satu klik: aksi retrospective menjadi card To Do di Board. */
route('POST', '/retrospectives/:id/actions/:actionId/card', async ({ user, params }) => {
  requirePermission(user, 'create', 'card')
  return transaction(async (client) => {
    const { rows } = await client.query(
      `select a.id, a.text, a.card_id, r.title from retro_actions a join retrospectives r on r.id = a.retro_id
       where a.id = $1 and a.retro_id = $2 for update of a`,
      [params.actionId, params.id]
    )
    const action = rows[0]
    if (!action) throw notFound('Aksi')
    if (action.card_id) throw conflict(`Aksi ini sudah menjadi ${action.card_id}.`)
    const cardId = await nextId(client, 'cards', 'CARD')
    await client.query(
      `insert into cards (id, title, description, column_name, division, assignee, points, priority, created_by)
       values ($1, $2, $3, 'To Do', 'Programming', 'Belum Ditugaskan', 3, 'Should', $4)`,
      [cardId, action.text.slice(0, 200), `Aksi dari retrospective "${action.title}".`, user.id]
    )
    await client.query('update retro_actions set card_id = $2 where id = $1', [action.id, cardId])
    return { ...(await loadEvaluations(client)), cardId }
  })
})

route('POST', '/lessons', async ({ user, body }) => {
  requirePermission(user, 'create', 'evaluation')
  const data = await body()
  const tags = (Array.isArray(data.tags) ? data.tags : String(data.tags || '').split(','))
    .map((t) => String(t).trim().replace(/^#/, ''))
    .filter(Boolean)
  await query('insert into lessons (title, body, tags, created_by) values ($1,$2,$3,$4)', [
    requireText(data.title, 'Judul lesson learned', 200),
    requireText(data.body, 'Isi lesson learned', 4000),
    [...new Set(tags)].slice(0, 10),
    user.id,
  ])
  return loadEvaluations({ query })
})

route('DELETE', '/lessons/:id', async ({ user, params }) => {
  requirePermission(user, 'create', 'evaluation')
  const { rows } = await query('select created_by from lessons where id = $1', [params.id])
  if (!rows[0]) throw notFound('Lesson learned')
  requireOwner(user, rows[0])
  await query('delete from lessons where id = $1', [params.id])
  return loadEvaluations({ query })
})
