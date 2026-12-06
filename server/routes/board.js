import { canMoveToDone, MIN_DOD_ITEMS, nextApproval, wouldCreateCycle } from '../../src/utils/cardRules.js'
import { isAdmin, requirePermission } from '../access.js'
import { isProduction } from '../auth.js'
import { loadBoard, loadCard } from '../board.js'
import { nextId, transaction } from '../db.js'
import { badRequest, conflict, forbidden, notFound, optionalText, requireText } from '../http.js'
import { route } from '../router.js'
import { notifyApprovalDecision, notifyApprovalRequest, notifyAssigned, notifyComment, notifyReview } from '../notify.js'
import { seedBase, seedDemoBoard } from '../../db/seed/core.mjs'

const COLUMNS = ['To Do', 'In Progress', 'Review', 'Done']
const PRIORITIES = ['Must', 'Should', 'Could', "Won't"]
const POINTS = [1, 2, 3, 5, 8, 13, 21]

const fail = (message, extra) => conflict(message, extra)

function validateCardFields(data, { partial }) {
  const out = {}
  if (!partial || data.title !== undefined) out.title = requireText(data.title, 'Judul card', 200)
  if (data.description !== undefined) out.description = optionalText(data.description, 4000)
  if (data.column !== undefined) {
    if (!COLUMNS.includes(data.column)) throw badRequest('Status card tidak dikenal.')
    out.column = data.column
  }
  if (data.priority !== undefined) {
    if (!PRIORITIES.includes(data.priority)) throw badRequest('Prioritas tidak dikenal.')
    out.priority = data.priority
  }
  if (data.points !== undefined) {
    if (!POINTS.includes(Number(data.points))) throw badRequest('Story Point harus memakai skala Fibonacci.')
    out.points = Number(data.points)
  }
  if (data.division !== undefined) out.division = requireText(data.division, 'Divisi', 60)
  if (data.assignee !== undefined) out.assignee = optionalText(data.assignee, 80) || 'Belum Ditugaskan'
  if (data.deadline !== undefined) {
    if (data.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(data.deadline)) throw badRequest('Tanggal deadline tidak valid.')
    out.deadline = data.deadline || null
  }
  return out
}

/** Gatekeeper Done (PBI-011 & PBI-009) di server: berlaku untuk drag, menu, dan form. */
function assertCanMove(card, target, template) {
  if (target !== 'Done' || card.column === 'Done') return
  const gate = canMoveToDone(card, template)
  if (!gate.allowed) {
    throw fail(`Card tidak dapat dipindahkan ke Done. ${gate.reasons.join(' ')}`, {
      gate: true,
      reasons: gate.reasons,
    })
  }
}

async function recordMove(client, card, target, user) {
  if (target === 'Review') await notifyApprovalRequest(client, user, { cardId: card.id, title: card.title })
  await client.query(
    'insert into card_events (card_id, from_column, to_column, actor_id, actor_name) values ($1,$2,$3,$4,$5)',
    [card.id, card.column, target, user.id, user.name]
  )
  await client.query('update cards set column_name = $2, updated_at = now() where id = $1', [card.id, target])
  // Persetujuan hanya berlaku untuk satu siklus Review -> Done (nextApproval); transisi lain mengulangnya.
  if (!nextApproval(card, target)) {
    await client.query('update approvals set is_current = false where card_id = $1', [card.id])
  }
}

async function getCardOr404(client, cardId) {
  const { board, card } = await loadCard(client, cardId)
  if (!card) throw notFound('Card')
  return { board, card }
}

const withBoard = async (client, extra = {}) => ({ success: true, ...extra, board: await loadBoard(client) })

route('GET', '/board', async () => loadBoard())

// ---------------- Card ----------------
route('POST', '/cards', async ({ user, body }) => {
  requirePermission(user, 'create', 'card')
  const data = await body()
  const fields = validateCardFields({ column: 'To Do', ...data }, { partial: false })
  if (fields.column === 'Done') {
    throw fail('Card baru tidak bisa langsung masuk Done karena checklist DoD belum dicentang.', { gate: true })
  }
  return transaction(async (client) => {
    if (data.pbiId) {
      const { rows } = await client.query('select id from backlog_items where id = $1', [data.pbiId])
      if (!rows[0]) throw badRequest('PBI tidak ditemukan.')
    }
    const id = await nextId(client, 'cards', 'CARD')
    await client.query(
      `insert into cards (id, pbi_id, title, description, column_name, division, assignee, points, priority, deadline, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      [
        id, data.pbiId || null, fields.title, fields.description || '', fields.column, fields.division || 'Programming',
        fields.assignee || 'Belum Ditugaskan', fields.points || 5, fields.priority || 'Must', fields.deadline || null, user.id,
      ]
    )
    if (fields.assignee) await notifyAssigned(client, user, { cardId: id, title: fields.title, assignee: fields.assignee })
    if (fields.column === 'Review') await notifyApprovalRequest(client, user, { cardId: id, title: fields.title })
    return withBoard(client, { cardId: id })
  })
})

route('PATCH', '/cards/:id', async ({ user, params, body }) => {
  requirePermission(user, 'edit', 'card')
  const fields = validateCardFields(await body(), { partial: true })
  return transaction(async (client) => {
    const { board, card } = await getCardOr404(client, params.id)
    if (fields.column && fields.column !== card.column) {
      requirePermission(user, 'move', 'card')
      assertCanMove(card, fields.column, board.dodTemplate)
      await recordMove(client, card, fields.column, user)
    }
    // Hanya kolom yang diizinkan; DoD, persetujuan, dan riwayat punya endpoint sendiri.
    const map = { title: 'title', description: 'description', division: 'division', assignee: 'assignee', points: 'points', priority: 'priority', deadline: 'deadline' }
    if (fields.assignee !== undefined && fields.assignee !== card.assignee) {
      await notifyAssigned(client, user, { cardId: card.id, title: fields.title || card.title, assignee: fields.assignee })
    }
    const entries = Object.entries(map).filter(([key]) => fields[key] !== undefined)
    if (entries.length > 0) {
      const sets = entries.map(([, column], i) => `${column} = $${i + 2}`).join(', ')
      await client.query(`update cards set ${sets}, updated_at = now() where id = $1`, [
        card.id,
        ...entries.map(([key]) => fields[key]),
      ])
    }
    return withBoard(client)
  })
})

route('POST', '/cards/:id/move', async ({ user, params, body }) => {
  requirePermission(user, 'move', 'card')
  const { to } = await body()
  if (!COLUMNS.includes(to)) throw badRequest('Status card tidak dikenal.')
  return transaction(async (client) => {
    const { board, card } = await getCardOr404(client, params.id)
    if (card.column === to) return { success: true, board }
    assertCanMove(card, to, board.dodTemplate)
    await recordMove(client, card, to, user)
    return withBoard(client)
  })
})

route('DELETE', '/cards/:id', async ({ user, params }) => {
  requirePermission(user, 'delete', 'card')
  return transaction(async (client) => {
    const { rows } = await client.query('select created_by from cards where id = $1 for update', [params.id])
    if (!rows[0]) throw notFound('Card')
    // Anggota Tim hanya boleh menghapus card buatannya sendiri; Admin/PO semua card.
    if (!isAdmin(user) && rows[0].created_by !== user.id) {
      throw forbidden('Anda hanya dapat menghapus card buatan sendiri.')
    }
    await client.query('delete from cards where id = $1', [params.id])
    await client.query("delete from comments where target_type = 'card' and target_id = $1", [params.id])
    await client.query("delete from reviews where target_type = 'card' and target_id = $1", [params.id])
    return withBoard(client)
  })
})

// ---------------- PBI-007: Komentar ----------------
route('POST', '/cards/:id/comments', async ({ user, params, body }) => {
  requirePermission(user, 'comment', 'card')
  const { text, parentId } = await body()
  const content = requireText(text, 'Komentar', 4000)
  return transaction(async (client) => {
    await getCardOr404(client, params.id)
    let parentAuthorId = null
    if (parentId) {
      const { rows } = await client.query(
        "select id, author_id from comments where id = $1 and target_type = 'card' and target_id = $2",
        [parentId, params.id]
      )
      if (!rows[0]) throw badRequest('Komentar yang dibalas tidak ditemukan.')
      parentAuthorId = rows[0].author_id
    }
    await notifyComment(client, user, { targetType: 'card', targetId: params.id, text: content, parentAuthorId })
    await client.query(
      `insert into comments (target_type, target_id, parent_id, body, author_id, author_username, author_name, author_role)
       values ('card', $1, $2, $3, $4, $5, $6, $7)`,
      [params.id, parentId || null, content, user.id, user.username, user.name, user.role]
    )
    return withBoard(client)
  })
})

route('DELETE', '/comments/:id', async ({ user, params }) => {
  return transaction(async (client) => {
    const { rows } = await client.query('select author_id, target_type, target_id from comments where id = $1', [params.id])
    if (!rows[0]) throw notFound('Komentar')
    if (rows[0].author_id !== user.id) throw forbidden('Anda hanya dapat menghapus komentar milik sendiri.')
    await client.query('delete from comments where id = $1', [params.id])
    if (rows[0].target_type === 'run') {
      const { loadFeedback } = await import('./telemetry.js')
      return { success: true, feedback: await loadFeedback(client, rows[0].target_id) }
    }
    return withBoard(client)
  })
})

// ---------------- PBI-008: Review ----------------
route('PUT', '/cards/:id/review', async ({ user, params, body }) => {
  requirePermission(user, 'review', 'card')
  const { rating, note } = await body()
  const value = Number(rating)
  if (!Number.isInteger(value) || value < 1 || value > 5) throw badRequest('Rating wajib dipilih (1-5).')
  const content = requireText(note, 'Catatan review', 2000)
  return transaction(async (client) => {
    const { card } = await getCardOr404(client, params.id)
    if (!['Review', 'Done'].includes(card.column)) {
      throw fail('Review hanya dapat dibuat pada card berstatus Review atau Done.')
    }
    const { rows } = await client.query(
      `insert into reviews (target_type, target_id, reviewer_id, rating, note) values ('card', $1, $2, $3, $4)
       on conflict (target_type, target_id, reviewer_id)
       do update set rating = excluded.rating, note = excluded.note, updated_at = now()
       returning (xmax <> 0) as updated`,
      [card.id, user.id, value, content]
    )
    await notifyReview(client, user, { targetType: 'card', targetId: card.id, rating: value })
    return withBoard(client, { updated: rows[0].updated })
  })
})

// ---------------- PBI-009: Persetujuan ----------------
route('POST', '/cards/:id/approval', async ({ user, params, body }) => {
  requirePermission(user, 'approve', 'card')
  const { decision, reason } = await body()
  if (!['approved', 'revision'].includes(decision)) throw badRequest('Keputusan tidak dikenal.')
  const content = requireText(reason, 'Alasan keputusan', 2000)
  return transaction(async (client) => {
    const { card } = await getCardOr404(client, params.id)
    if (card.column !== 'Review') throw fail('Persetujuan hanya dapat diberikan pada card di kolom Review.')
    await client.query('update approvals set is_current = false where card_id = $1', [card.id])
    await client.query(
      `insert into approvals (card_id, decision, reason, actor_id, actor_username, actor_name, actor_role)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [card.id, decision, content, user.id, user.username, user.name, user.role]
    )
    await notifyApprovalDecision(client, user, { cardId: card.id, decision, reason: content })
    return withBoard(client)
  })
})

// ---------------- PBI-010/011: Checklist DoD ----------------
route('POST', '/cards/:id/dod/:itemId', async ({ user, params }) => {
  requirePermission(user, 'check', 'dod')
  return transaction(async (client) => {
    const { card } = await getCardOr404(client, params.id)
    if (card.column === 'Done') throw fail('Checklist card Done terkunci. Pindahkan card dari Done untuk mengubahnya.')
    const removed = await client.query('delete from dod_checks where card_id = $1 and item_id = $2', [card.id, params.itemId])
    if (!removed.rowCount) {
      const item = await client.query('select id from dod_items where id = $1', [params.itemId])
      if (!item.rows[0]) throw notFound('Poin DoD')
      await client.query(
        'insert into dod_checks (card_id, item_id, checked_by_name, checked_by_role) values ($1,$2,$3,$4)',
        [card.id, params.itemId, user.name, user.role]
      )
    }
    return withBoard(client)
  })
})

route('POST', '/dod-items', async ({ user, body }) => {
  requirePermission(user, 'manage', 'dod')
  const text = requireText((await body()).text, 'Teks poin DoD', 300)
  return transaction(async (client) => {
    const { rows } = await client.query('select coalesce(max(position), -1) + 1 as next from dod_items')
    await client.query('insert into dod_items (id, text, position) values ($1,$2,$3)', [
      `dod-${Date.now().toString(36)}`, text, rows[0].next,
    ])
    return withBoard(client)
  })
})

route('PATCH', '/dod-items/:id', async ({ user, params, body }) => {
  requirePermission(user, 'manage', 'dod')
  const text = requireText((await body()).text, 'Teks poin DoD', 300)
  return transaction(async (client) => {
    const { rowCount } = await client.query('update dod_items set text = $2 where id = $1', [params.id, text])
    if (!rowCount) throw notFound('Poin DoD')
    return withBoard(client)
  })
})

route('DELETE', '/dod-items/:id', async ({ user, params }) => {
  requirePermission(user, 'manage', 'dod')
  return transaction(async (client) => {
    const { rows } = await client.query('select count(*)::int as n from dod_items')
    if (rows[0].n <= MIN_DOD_ITEMS) {
      throw fail(`Checklist DoD minimal ${MIN_DOD_ITEMS} poin. Tambahkan poin pengganti sebelum menghapus poin lama.`)
    }
    await client.query('delete from dod_items where id = $1', [params.id])
    return withBoard(client)
  })
})

// ---------------- PBI-012: Dependensi ----------------
route('POST', '/cards/:id/dependencies', async ({ user, params, body }) => {
  requirePermission(user, 'edit', 'card')
  const { dependsOnId } = await body()
  return transaction(async (client) => {
    const { board, card } = await getCardOr404(client, params.id)
    if (!board.cards.some((c) => c.id === dependsOnId)) throw badRequest('Card dependensi tidak ditemukan.')
    if (card.dependsOn.includes(dependsOnId)) throw fail(`${card.id} sudah bergantung pada ${dependsOnId}.`)
    if (wouldCreateCycle(card.id, dependsOnId, board.cards)) {
      throw fail(`Dependensi melingkar ditolak: ${dependsOnId} sudah (langsung atau tidak langsung) bergantung pada ${card.id}.`)
    }
    await client.query('insert into card_dependencies (card_id, depends_on_id) values ($1,$2)', [card.id, dependsOnId])
    return withBoard(client)
  })
})

route('DELETE', '/cards/:id/dependencies/:depId', async ({ user, params }) => {
  requirePermission(user, 'edit', 'card')
  return transaction(async (client) => {
    await client.query('delete from card_dependencies where card_id = $1 and depends_on_id = $2', [params.id, params.depId])
    return withBoard(client)
  })
})

// ---------------- Backlog ----------------
route('POST', '/backlog', async ({ user, body }) => {
  requirePermission(user, 'create', 'backlog')
  const data = await body()
  const title = requireText(data.title, 'User Story', 600)
  if (!PRIORITIES.includes(data.priority || 'Must')) throw badRequest('Prioritas tidak dikenal.')
  if (!POINTS.includes(Number(data.points || 5))) throw badRequest('Story Point harus memakai skala Fibonacci.')
  const acceptance = Array.isArray(data.acceptance) ? data.acceptance.map((a) => optionalText(a, 500)).filter(Boolean) : []
  return transaction(async (client) => {
    const id = await nextId(client, 'backlog_items', 'PBI')
    const { rows } = await client.query('select coalesce(max(rank), 0) + 1 as next from backlog_items')
    await client.query(
      `insert into backlog_items (id, epic_id, title, priority, points, sprint_id, status, owner, division, acceptance, rank)
       values ($1,$2,$3,$4,$5,$6,'To Do',$7,$8,$9,$10)`,
      [
        id, data.epic || null, title, data.priority || 'Must', Number(data.points || 5), data.sprint ? Number(data.sprint) : null,
        optionalText(data.owner, 80) || user.name, optionalText(data.division, 60) || 'Programming', JSON.stringify(acceptance), rows[0].next,
      ]
    )
    return withBoard(client, { itemId: id })
  })
})

route('PATCH', '/backlog/:id/priority', async ({ user, params, body }) => {
  requirePermission(user, 'prioritize', 'backlog')
  const { priority } = await body()
  if (!PRIORITIES.includes(priority)) throw badRequest('Prioritas tidak dikenal.')
  return transaction(async (client) => {
    const { rowCount } = await client.query('update backlog_items set priority = $2 where id = $1', [params.id, priority])
    if (!rowCount) throw notFound('User Story')
    return withBoard(client)
  })
})

// ---------------- Alat development ----------------
export const devToolsEnabled = () => process.env.ENABLE_DEV_TOOLS === 'true' && !isProduction()

route('POST', '/dev/reset', async ({ user }) => {
  if (!devToolsEnabled()) throw forbidden('Reset data hanya tersedia di mode development.')
  requirePermission(user, 'manage', 'system')
  return transaction(async (client) => {
    await client.query(
      'truncate cards, card_events, card_dependencies, dod_checks, dod_items, approvals, backlog_items, sprints, epics restart identity cascade'
    )
    await client.query("delete from comments where target_type = 'card'")
    await client.query("delete from reviews where target_type = 'card'")
    // Akun pengguna dibiarkan agar sesi yang sedang dipakai tetap berlaku.
    await seedBase(client)
    await seedDemoBoard(client)
    return withBoard(client)
  })
})

