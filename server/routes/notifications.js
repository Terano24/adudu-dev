import { query } from '../db.js'
import { notFound } from '../http.js'
import { route } from '../router.js'

/** Notifikasi milik pengguna yang sedang login saja. */
route('GET', '/notifications', async ({ user }) => {
  const [items, unread] = await Promise.all([
    query(
      `select id, type, title, body, link, actor_name as "actorName", created_at as "createdAt", read_at as "readAt"
       from notifications where user_id = $1 order by created_at desc, id desc limit 50`,
      [user.id]
    ),
    query('select count(*)::int as n from notifications where user_id = $1 and read_at is null', [user.id]),
  ])
  return { items: items.rows, unreadCount: unread.rows[0].n }
})

route('POST', '/notifications/:id/read', async ({ user, params }) => {
  const { rowCount } = await query(
    'update notifications set read_at = coalesce(read_at, now()) where id = $1 and user_id = $2',
    [params.id, user.id]
  )
  if (!rowCount) throw notFound('Notifikasi')
  return { success: true }
})

route('POST', '/notifications/read-all', async ({ user }) => {
  await query('update notifications set read_at = now() where user_id = $1 and read_at is null', [user.id])
  return { success: true }
})
