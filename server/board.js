import { query } from './db.js'

const COLUMNS_SQL = `
  id, pbi_id as "pbiId", title, description, column_name as "column", division, assignee, points, priority,
  deadline, created_at as "createdAt", updated_at as "updatedAt", created_by as "createdById"`

/**
 * Seluruh data Board dalam bentuk yang dipakai UI: card beserta riwayat, komentar,
 * review, checklist DoD, persetujuan, dan dependensinya.
 * @param {{ query: typeof query }} db
 */
export async function loadBoard(db = { query }) {
  const [cards, events, comments, reviews, checks, approvals, deps, items, epics, sprints, dod, users] =
    await Promise.all([
      db.query(`select ${COLUMNS_SQL} from cards order by created_at desc, id desc`),
      db.query('select card_id, from_column, to_column, actor_name, at from card_events order by at, id'),
      db.query(
        `select id, target_id, parent_id, body, author_username, author_name, author_role, created_at
         from comments where target_type = 'card' order by created_at, id`
      ),
      db.query(
        `select r.target_id, u.username, u.name, u.role, r.rating, r.note, r.created_at, r.updated_at
         from reviews r join users u on u.id = r.reviewer_id where r.target_type = 'card' order by r.created_at`
      ),
      db.query('select card_id, item_id, checked_by_name, checked_by_role, at from dod_checks'),
      db.query('select * from approvals order by at, id'),
      db.query('select card_id, depends_on_id from card_dependencies'),
      db.query(
        `select id, epic_id as epic, title, priority, points, sprint_id as sprint, status, owner, division,
                acceptance, depends_on as "dependsOn", rank
         from backlog_items order by rank nulls last, id`
      ),
      db.query('select id, title, goal, sprint from epics order by position, id'),
      db.query('select id, name, start_date as "startDate", end_date as "endDate", goal from sprints order by id'),
      db.query('select id, text from dod_items order by position, id'),
      db.query('select id, username, name, role, assignee_name as "assigneeName" from users order by name'),
    ])

  const group = (rows, key) => {
    const map = new Map()
    rows.forEach((row) => map.set(row[key], [...(map.get(row[key]) || []), row]))
    return map
  }
  const eventsByCard = group(events.rows, 'card_id')
  const commentsByCard = group(comments.rows, 'target_id')
  const reviewsByCard = group(reviews.rows, 'target_id')
  const checksByCard = group(checks.rows, 'card_id')
  const approvalsByCard = group(approvals.rows, 'card_id')
  const depsByCard = group(deps.rows, 'card_id')

  const toApproval = (a) => ({
    decision: a.decision,
    reason: a.reason,
    username: a.actor_username,
    name: a.actor_name,
    role: a.actor_role,
    at: a.at,
  })

  return {
    cards: cards.rows.map((card) => {
      const log = approvalsByCard.get(card.id) || []
      const current = [...log].reverse().find((a) => a.is_current)
      return {
        ...card,
        history: (eventsByCard.get(card.id) || []).map((e) => ({
          from: e.from_column,
          to: e.to_column,
          movedAt: e.at,
          by: e.actor_name,
        })),
        comments: (commentsByCard.get(card.id) || []).map((c) => ({
          id: c.id,
          parentId: c.parent_id,
          username: c.author_username,
          name: c.author_name,
          role: c.author_role,
          text: c.body,
          createdAt: c.created_at,
        })),
        reviews: (reviewsByCard.get(card.id) || []).map((r) => ({
          username: r.username,
          name: r.name,
          role: r.role,
          rating: r.rating,
          note: r.note,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        })),
        dodChecks: Object.fromEntries(
          (checksByCard.get(card.id) || []).map((c) => [
            c.item_id,
            { by: c.checked_by_name, role: c.checked_by_role, at: c.at },
          ])
        ),
        approval: current ? toApproval(current) : null,
        approvalLog: log.map(toApproval),
        dependsOn: (depsByCard.get(card.id) || []).map((d) => d.depends_on_id),
      }
    }),
    backlogItems: items.rows,
    epics: epics.rows,
    sprints: sprints.rows,
    dodTemplate: dod.rows,
    users: users.rows,
  }
}

export async function loadCard(db, cardId) {
  const board = await loadBoard(db)
  return { board, card: board.cards.find((c) => c.id === cardId) || null }
}
