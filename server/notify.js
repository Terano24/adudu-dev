/**
 * Notifikasi per pengguna (PBI-017). Dibuat di server dalam transaksi yang sama
 * dengan aksi pemicunya, jadi tidak bisa dipalsukan dari browser.
 * Pelaku aksi tidak pernah menerima notifikasi atas aksinya sendiri.
 */

const excerpt = (text, max = 120) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

/** Username yang disebut dengan @username dan memang terdaftar. */
export async function findMentions(client, text) {
  const names = [...new Set([...String(text).matchAll(/@([a-z0-9_.-]+)/gi)].map((m) => m[1].toLowerCase()))]
  if (names.length === 0) return []
  const { rows } = await client.query('select id from users where username = any($1)', [names])
  return rows.map((r) => r.id)
}

/** @param {any} client @param {number[]} userIds @param {{ id: number, name: string }} actor @param {{ type: string, title: string, body?: string, link: string }} notification */
async function insert(client, userIds, actor, { type, title, body, link }) {
  const recipients = [...new Set(userIds.filter((id) => id && id !== actor.id))]
  for (const userId of recipients) {
    await client.query(
      'insert into notifications (user_id, type, title, body, link, actor_name) values ($1, $2, $3, $4, $5, $6)',
      [userId, type, title, body ? excerpt(body) : null, link, actor.name]
    )
  }
  return recipients
}

/** Pembuat card, pengguna yang di-assign, dan semua yang pernah berkomentar. */
async function cardFollowers(client, cardId) {
  const { rows } = await client.query(
    `select created_by as id from cards where id = $1
     union select u.id from cards c join users u on u.assignee_name is not null and u.assignee_name = c.assignee where c.id = $1
     union select author_id from comments where target_type = 'card' and target_id = $1`,
    [cardId]
  )
  return rows.map((r) => r.id)
}

/** Pembuat run dan semua yang pernah berkomentar atau mereview run. */
async function runFollowers(client, runId) {
  const { rows } = await client.query(
    `select created_by as id from telemetry_runs where id = $1
     union select author_id from comments where target_type = 'run' and target_id = $1
     union select reviewer_id from reviews where target_type = 'run' and target_id = $1`,
    [runId]
  )
  return rows.map((r) => r.id)
}

async function cardOwners(client, cardId) {
  const { rows } = await client.query(
    `select created_by as id from cards where id = $1
     union select u.id from cards c join users u on u.assignee_name is not null and u.assignee_name = c.assignee where c.id = $1`,
    [cardId]
  )
  return rows.map((r) => r.id)
}

/**
 * Komentar baru di card atau run. Dipanggil sebelum komentar disimpan, supaya
 * penulis tidak terhitung sebagai pengikut dari komentarnya sendiri.
 */
/** @param {any} client @param {{ id: number, name: string }} actor @param {{ targetType: 'card' | 'run', targetId: string, text: string, commentId?: number, parentAuthorId?: number | null }} event */
export async function notifyComment(client, actor, { targetType, targetId, text, commentId, parentAuthorId }) {
  const mentioned = await findMentions(client, text)
  const followers = targetType === 'card' ? await cardFollowers(client, targetId) : await runFollowers(client, targetId)
  const link =
    targetType === 'card'
      ? `/board?card=${encodeURIComponent(targetId)}&tab=comments`
      : `/telemetry?run=${encodeURIComponent(targetId)}&comment=${commentId}`
  const label = targetType === 'card' ? targetId : `run ${targetId}`
  const sentMentions = await insert(client, mentioned, actor, {
    type: 'mention',
    title: `${actor.name} menyebut Anda di ${label}`,
    body: text,
    link,
  })
  const others = [...followers, parentAuthorId].filter((id) => !sentMentions.includes(id))
  await insert(client, others, actor, {
    type: 'comment',
    title: parentAuthorId ? `${actor.name} membalas di ${label}` : `${actor.name} mengomentari ${label}`,
    body: text,
    link,
  })
}

export async function notifyReview(client, actor, { targetType, targetId, rating }) {
  const recipients = targetType === 'card' ? await cardOwners(client, targetId) : await runFollowers(client, targetId)
  await insert(client, recipients, actor, {
    type: 'review',
    title: `${actor.name} mereview ${targetType === 'card' ? targetId : `run ${targetId}`} (${rating}/5)`,
    link:
      targetType === 'card'
        ? `/board?card=${encodeURIComponent(targetId)}&tab=review`
        : `/telemetry?run=${encodeURIComponent(targetId)}`,
  })
}

/** Pengguna yang nama assignee-nya cocok dengan assignee card. */
export async function notifyAssigned(client, actor, { cardId, title, assignee }) {
  const { rows } = await client.query('select id from users where assignee_name = $1', [assignee])
  await insert(
    client,
    rows.map((r) => r.id),
    actor,
    { type: 'assigned', title: `${actor.name} menugaskan ${cardId} kepada Anda`, body: title, link: `/board?card=${encodeURIComponent(cardId)}` }
  )
}

/** Card masuk Review: PO dan mitra (Alumni Reviewer) diminta memberi persetujuan. */
export async function notifyApprovalRequest(client, actor, { cardId, title }) {
  const { rows } = await client.query("select id from users where role in ('Admin/PO', 'Alumni Reviewer')")
  await insert(
    client,
    rows.map((r) => r.id),
    actor,
    { type: 'approval_request', title: `${cardId} menunggu persetujuan Anda`, body: title, link: `/board?card=${encodeURIComponent(cardId)}&tab=review` }
  )
}

/** Keputusan persetujuan dikirim ke pemilik card. */
export async function notifyApprovalDecision(client, actor, { cardId, decision, reason }) {
  await insert(client, await cardOwners(client, cardId), actor, {
    type: 'approval_decision',
    title: `${actor.name} ${decision === 'approved' ? 'menyetujui' : 'meminta revisi'} ${cardId}`,
    body: reason,
    link: `/board?card=${encodeURIComponent(cardId)}&tab=review`,
  })
}
