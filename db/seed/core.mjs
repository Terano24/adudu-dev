import { SEED_BACKLOG, SEED_BOARD_CARDS } from '../../src/data/seedData.js'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { hashPassword } from '../../server/passwords.js'
import { prepareRun, saveRun } from '../telemetry.mjs'
import { seedVaultSamples } from './vaultSamples.mjs'

const TELEMETRY_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'telemetry')

/** Sprint 14 hari berurutan. */
export const SEED_SPRINTS = [
  { id: 1, start: '2026-11-24', end: '2026-12-07' },
  { id: 2, start: '2026-12-08', end: '2026-12-21' },
  { id: 3, start: '2026-12-22', end: '2027-01-04' },
  { id: 4, start: '2027-01-05', end: '2027-01-18' },
]

/** Akun demo, hanya dibuat saat SEED_DEMO=true (lokal, test, E2E). */
export const DEMO_USERS = [
  { username: 'admin', name: 'Admin SenaFlow (PO)', role: 'Admin/PO', division: 'Management & Operations', assignee: 'Product Owner' },
  { username: 'anggota', name: 'Dian Permana (Developer)', role: 'Anggota Tim', division: 'Programming & Electrical', assignee: 'Dian Permana' },
  { username: 'alumni', name: 'Ir. Ahmad Reza (Alumni)', role: 'Alumni Reviewer', division: 'Alumni Reviewer', assignee: null },
]

/** Riwayat, checklist DoD, dan persetujuan contoh untuk card demo. */
const CARD_STORY = {
  'CARD-001': { moves: [['To Do', 'In Progress', '2026-11-24T02:10:00Z', 'Dian Permana']], dod: [1, 4] },
  'CARD-002': { moves: [['To Do', 'In Progress', '2026-11-25T01:30:00Z', 'Budi Santoso']], dod: [1, 2, 4] },
  'CARD-005': {
    moves: [
      ['To Do', 'In Progress', '2026-11-26T02:00:00Z', 'Product Owner'],
      ['In Progress', 'Review', '2026-12-01T06:45:00Z', 'Product Owner'],
    ],
    dod: [1, 2, 3, 4],
  },
  'CARD-006': {
    moves: [
      ['To Do', 'In Progress', '2026-11-24T01:45:00Z', 'Siti Nurhaliza'],
      ['In Progress', 'Review', '2026-11-25T09:00:00Z', 'Siti Nurhaliza'],
      ['Review', 'Done', '2026-11-26T04:00:00Z', 'Siti Nurhaliza'],
    ],
    dod: [1, 2, 3, 4, 5],
    approval: { reason: 'Detail card lengkap dan filter divisi berfungsi sesuai acceptance criteria.', at: '2026-11-26T03:20:00Z' },
  },
}

/** PBI Sprint 1 dan 2 sudah dikerjakan (commit "sprint 2"). */
const DONE_ITEMS = new Set(Array.from({ length: 12 }, (_, i) => `PBI-${String(i + 1).padStart(3, '0')}`))

/** Data dasar: epic, sprint, backlog, dan template DoD. Aman untuk production. */
export async function seedBase(client) {
  const { epics, items, dod, sprintGoals } = SEED_BACKLOG

  for (const [index, epic] of epics.entries()) {
    await client.query('insert into epics (id, title, goal, sprint, position) values ($1,$2,$3,$4,$5)', [
      epic.id, epic.title, epic.goal, epic.sprint, index,
    ])
  }
  for (const sprint of SEED_SPRINTS) {
    await client.query('insert into sprints (id, name, start_date, end_date, goal) values ($1,$2,$3,$4,$5)', [
      sprint.id, `Sprint ${sprint.id}`, sprint.start, sprint.end, sprintGoals[String(sprint.id)],
    ])
  }
  for (const item of items) {
    await client.query(
      `insert into backlog_items (id, epic_id, title, priority, points, sprint_id, status, owner, division, acceptance, depends_on, rank)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        item.id, item.epic, item.title, item.priority, item.points, item.sprint,
        DONE_ITEMS.has(item.id) ? 'Done' : item.status, item.owner, /** @type {any} */ (item).division || 'Tim Product',
        JSON.stringify(item.acceptance || []), JSON.stringify(item.dependsOn || []), item.rank,
      ]
    )
  }
  for (const [index, text] of dod.entries()) {
    await client.query('insert into dod_items (id, text, position) values ($1,$2,$3)', [`dod-${index + 1}`, text, index])
  }
}

/** Akun demo (password = username). Hanya untuk lokal, test, dan E2E. */
export async function seedDemoUsers(client) {
  for (const user of DEMO_USERS) {
    await client.query(
      `insert into users (username, name, role, division, assignee_name, password_hash)
       values ($1,$2,$3,$4,$5,$6) on conflict (username) do nothing`,
      [user.username, user.name, user.role, user.division, user.assignee, await hashPassword(user.username)]
    )
  }
}

/** Card contoh beserta riwayat, checklist DoD, dan persetujuannya. */
export async function seedDemoBoard(client) {
  const { rows } = await client.query("select id, username from users where username in ('admin', 'alumni')")
  const userIds = Object.fromEntries(rows.map((r) => [r.username, r.id]))

  for (const card of SEED_BOARD_CARDS) {
    await client.query(
      `insert into cards (id, pbi_id, title, description, column_name, division, assignee, points, priority, deadline, created_by, created_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        card.id, card.pbiId, card.title, card.description, card.column, card.division, card.assignee,
        card.points, card.priority, card.deadline, userIds.admin ?? null, card.createdAt,
      ]
    )
    const story = CARD_STORY[card.id]
    if (!story) continue
    for (const [from, to, at, by] of story.moves) {
      await client.query('insert into card_events (card_id, from_column, to_column, actor_name, at) values ($1,$2,$3,$4,$5)', [
        card.id, from, to, by, at,
      ])
    }
    for (const n of story.dod) {
      await client.query(
        'insert into dod_checks (card_id, item_id, checked_by_name, checked_by_role, at) values ($1,$2,$3,$4,$5)',
        [card.id, `dod-${n}`, card.assignee, 'Anggota Tim', story.moves.at(-1)[2]]
      )
    }
    if (story.approval) {
      await client.query(
        `insert into approvals (card_id, decision, reason, actor_id, actor_username, actor_name, actor_role, at)
         values ($1,'approved',$2,$3,'alumni','Ir. Ahmad Reza (Alumni)','Alumni Reviewer',$4)`,
        [card.id, story.approval.reason, userIds.alumni ?? null, story.approval.at]
      )
    }
  }
}

/** Run telemetri contoh (hasil simulator, data palsu) untuk mode Replay. */
export async function seedDemoTelemetry(client) {
  for (const file of fs.readdirSync(TELEMETRY_DIR).filter((f) => f.endsWith('.json')).sort()) {
    const data = JSON.parse(fs.readFileSync(path.join(TELEMETRY_DIR, file), 'utf8'))
    await saveRun(client, prepareRun(data), { replace: true })
  }
}

/** Contoh retrospective dan lessons learned (demo). */
export async function seedDemoEvaluations(client) {
  const { rows } = await client.query("select id, username from users where username in ('admin', 'anggota')")
  const ids = Object.fromEntries(rows.map((r) => [r.username, r.id]))
  const retro = await client.query(
    `insert into retrospectives (title, sprint_id, event_date, went_well, to_improve, created_by)
     values ($1, 1, '2026-12-07', $2, $3, $4) returning id`,
    [
      'Retrospective Sprint 1',
      'Papan Kanban dan login tiga peran selesai tepat waktu. Review alumni membantu menemukan bug lebih awal.',
      'Card sering lewat deadline karena estimasi terlalu optimis. Checklist DoD baru diisi di akhir.',
      ids.admin ?? null,
    ]
  )
  const actions = ['Pecah story 8 SP menjadi card maksimal 3 SP', 'Centang DoD setiap selesai satu poin, bukan di akhir']
  for (const [index, text] of actions.entries()) {
    await client.query('insert into retro_actions (retro_id, text, position) values ($1, $2, $3)', [retro.rows[0].id, text, index])
  }
  const lessons = [
    ['Uji coastdown sebelum lomba', 'Lakukan uji coastdown minimal dua kali di lintasan lurus untuk memisahkan hambatan gulir dan aerodinamika.', ['Vehicle Dynamics', 'Testing']],
    ['Simpan log telemetri mentah', 'Selalu simpan data mentah selain ringkasan; analisis ulang sering butuh sampel per detik.', ['Telemetry', 'Data']],
  ]
  for (const [title, body, tags] of lessons) {
    await client.query('insert into lessons (title, body, tags, created_by) values ($1, $2, $3, $4)', [title, body, tags, ids.anggota ?? null])
  }
}

/** Seed awal. Akun dan data demo hanya dibuat jika SEED_DEMO=true. */
export async function seedCore(client, { demo = process.env.SEED_DEMO === 'true' } = {}) {
  await seedBase(client)
  if (!demo) return
  await seedDemoUsers(client)
  await seedDemoBoard(client)
  await seedDemoTelemetry(client)
  await seedVaultSamples(client)
  await seedDemoEvaluations(client)
}
