import { MAX_FILE_BYTES, VAULT_CATEGORIES, VAULT_STATUSES } from '../../src/features/vault/vaultConfig.js'
import { isAdmin, requirePermission } from '../access.js'
import { nextId, query, transaction } from '../db.js'
import { HttpError, badRequest, forbidden, notFound, optionalText, requireText } from '../http.js'
import { route } from '../router.js'

const DOC_COLUMNS = `
  d.id, d.title, d.abstract, d.category, d.year, d.author, d.tags, d.status, d.link_url as "linkUrl",
  d.file_name as "fileName", d.file_size as "fileSize", d.is_sample as "isSample",
  d.created_by as "createdById", u.name as "createdByName", d.created_at as "createdAt", d.updated_at as "updatedAt"`

const selectDocs = (where = '', params = []) =>
  query(
    `select ${DOC_COLUMNS} from vault_documents d left join users u on u.id = d.created_by ${where}
     order by d.updated_at desc, d.id`,
    params
  )

/** Hanya tautan http(s), supaya "javascript:" dan sejenisnya tidak tersimpan. */
function normalizeLink(value) {
  const text = optionalText(value, 1000)
  if (!text) return null
  const url = URL.canParse(text) ? new URL(text) : null
  if (url && ['http:', 'https:'].includes(url.protocol)) return url.href
  throw badRequest('Tautan harus diawali http:// atau https://.')
}

function validateDoc(data, user, { partial, current }) {
  const out = {}
  if (!partial || data.title !== undefined) out.title = requireText(data.title, 'Judul', 300)
  if (!partial || data.abstract !== undefined) out.abstract = optionalText(data.abstract, 6000)
  if (!partial || data.category !== undefined) {
    if (!VAULT_CATEGORIES.includes(data.category)) throw badRequest('Bidang dokumen tidak dikenal.')
    out.category = data.category
  }
  if (!partial || data.year !== undefined) {
    const year = Number(data.year)
    if (!Number.isInteger(year) || year < 1990 || year > 2100) throw badRequest('Tahun tidak valid.')
    out.year = year
  }
  if (!partial || data.author !== undefined) out.author = requireText(data.author, 'Penulis', 200)
  if (!partial || data.tags !== undefined) {
    const tags = Array.isArray(data.tags) ? data.tags : String(data.tags || '').split(',')
    out.tags = [...new Set(tags.map((t) => String(t).trim().replace(/^#/, '')).filter(Boolean))].slice(0, 12)
    if (out.tags.some((t) => t.length > 40)) throw badRequest('Setiap tag maksimal 40 karakter.')
  }
  if (data.linkUrl !== undefined) out.link_url = normalizeLink(data.linkUrl)

  if (data.status !== undefined) {
    if (!VAULT_STATUSES.includes(data.status)) throw badRequest('Status dokumen tidak dikenal.')
    if (data.status === 'Verified' && data.status !== current?.status && !isAdmin(user)) {
      throw forbidden('Hanya Admin/PO yang dapat mengubah status menjadi Verified.')
    }
    out.status = data.status
  } else if (!partial) {
    out.status = 'Draft'
  }
  // Isi dokumen terverifikasi yang diubah selain oleh PO harus direview ulang.
  if (partial && current?.status === 'Verified' && !isAdmin(user) && (!out.status || out.status === 'Verified')) {
    out.status = 'In Review'
  }
  return out
}

async function loadDocOr404(id) {
  const { rows } = await selectDocs('where d.id = $1', [id])
  if (!rows[0]) throw notFound('Dokumen')
  return rows[0]
}

/** Penulis entri atau Admin/PO yang boleh mengubah dan menghapus. */
function requireOwnerOrAdmin(user, doc, action) {
  requirePermission(user, action, 'vault')
  if (!isAdmin(user) && doc.createdById !== user.id) {
    throw forbidden('Anda hanya dapat mengubah atau menghapus dokumen yang Anda tambahkan.')
  }
}

route('GET', '/vault/docs', async ({ user }) => {
  requirePermission(user, 'view', 'vault')
  const { rows } = await selectDocs()
  return { docs: rows }
})

route('GET', '/vault/docs/:id', async ({ user, params }) => {
  requirePermission(user, 'view', 'vault')
  return { doc: await loadDocOr404(params.id) }
})

route('POST', '/vault/docs', async ({ user, body }) => {
  requirePermission(user, 'create', 'vault')
  const fields = validateDoc(await body(), user, { partial: false, current: null })
  const id = await transaction(async (client) => {
    const docId = await nextId(client, 'vault_documents', 'DOC')
    await client.query(
      `insert into vault_documents (id, title, abstract, category, year, author, tags, status, link_url, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        docId, fields.title, fields.abstract, fields.category, fields.year, fields.author, fields.tags,
        fields.status, fields.link_url ?? null, user.id,
      ]
    )
    return docId
  })
  return { success: true, doc: await loadDocOr404(id) }
})

route('PATCH', '/vault/docs/:id', async ({ user, params, body }) => {
  const current = await loadDocOr404(params.id)
  requireOwnerOrAdmin(user, current, 'edit')
  const fields = validateDoc(await body(), user, { partial: true, current })
  const entries = Object.entries(fields)
  if (entries.length > 0) {
    const sets = entries.map(([column], i) => `${column} = $${i + 2}`).join(', ')
    await query(`update vault_documents set ${sets}, updated_at = now() where id = $1`, [
      current.id,
      ...entries.map(([, value]) => value),
    ])
  }
  return { success: true, doc: await loadDocOr404(current.id) }
})

route('DELETE', '/vault/docs/:id', async ({ user, params }) => {
  const current = await loadDocOr404(params.id)
  requireOwnerOrAdmin(user, current, 'delete')
  await query('delete from vault_documents where id = $1', [current.id])
  return { success: true }
})

/** Unggah PDF sebagai body mentah (Content-Type: application/pdf), maksimal 4 MB. */
route('PUT', '/vault/docs/:id/file', async ({ req, user, params, body, query: search }) => {
  const current = await loadDocOr404(params.id)
  requireOwnerOrAdmin(user, current, 'edit')
  if (!String(req.headers['content-type'] || '').startsWith('application/pdf')) {
    throw badRequest('Berkas harus berformat PDF.')
  }
  const data = await body({ raw: true, limit: MAX_FILE_BYTES })
  if (data.length === 0) throw badRequest('Berkas kosong.')
  if (data.subarray(0, 5).toString('latin1') !== '%PDF-') throw badRequest('Isi berkas bukan PDF yang valid.')
  const raw = (search.get('name') || `${current.id}.pdf`).replace(/[^\w.\- ()]/g, '_').slice(0, 120)
  const name = raw.toLowerCase().endsWith('.pdf') ? raw : `${raw}.pdf`
  const demote = current.status === 'Verified' && !isAdmin(user)
  await query(
    `update vault_documents set file_data = $2, file_size = $3, file_name = $4, updated_at = now()
       ${demote ? ", status = 'In Review'" : ''}
     where id = $1`,
    [current.id, data, data.length, name]
  )
  return { success: true, doc: await loadDocOr404(current.id) }
})

route('DELETE', '/vault/docs/:id/file', async ({ user, params }) => {
  const current = await loadDocOr404(params.id)
  requireOwnerOrAdmin(user, current, 'edit')
  await query(
    'update vault_documents set file_data = null, file_size = null, file_name = null, updated_at = now() where id = $1',
    [current.id]
  )
  return { success: true, doc: await loadDocOr404(current.id) }
})

/** Membuka atau mengunduh PDF. Hanya untuk pengguna yang login. */
route('GET', '/vault/docs/:id/file', async ({ res, user, params, query: search }) => {
  requirePermission(user, 'view', 'vault')
  const { rows } = await query('select file_data, file_name from vault_documents where id = $1', [params.id])
  if (!rows[0]) throw notFound('Dokumen')
  if (!rows[0].file_data) throw new HttpError(404, 'Dokumen ini belum punya berkas.')
  const disposition = search.get('download') ? 'attachment' : 'inline'
  res.statusCode = 200
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Length', rows[0].file_data.length)
  res.setHeader('Content-Disposition', `${disposition}; filename="${rows[0].file_name.replace(/"/g, '')}"`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  // Berkas unggahan pengguna dibuka terisolasi dari aplikasi.
  res.setHeader('Content-Security-Policy', 'sandbox')
  res.setHeader('Cache-Control', 'private, no-store')
  res.end(rows[0].file_data)
})

/** Hapus massal semua dokumen contoh (PBI-019), khusus Admin/PO. */
route('DELETE', '/vault/samples', async ({ user }) => {
  if (!isAdmin(user)) throw forbidden('Hanya Admin/PO yang dapat menghapus data contoh.')
  const { rowCount } = await query('delete from vault_documents where is_sample = true')
  return { success: true, deleted: rowCount }
})
