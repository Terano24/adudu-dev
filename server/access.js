import { checkPermission } from '../src/utils/permissions.js'
import { forbidden } from './http.js'

const LABELS = {
  'create:card': 'membuat card',
  'edit:card': 'mengubah card',
  'move:card': 'memindahkan card',
  'delete:card': 'menghapus card',
  'comment:card': 'berkomentar',
  'review:card': 'memberi review',
  'approve:card': 'memberi persetujuan',
  'check:dod': 'mencentang checklist DoD',
  'manage:dod': 'mengubah isi checklist DoD',
  'create:backlog': 'menambah User Story',
  'prioritize:backlog': 'mengubah prioritas User Story',
  'comment:run': 'mengomentari run',
  'review:run': 'mereview run',
  'create:vault': 'menambah dokumen',
  'edit:vault': 'mengubah dokumen',
  'delete:vault': 'menghapus dokumen',
  'verify:vault': 'memverifikasi dokumen',
  'manage:onboarding': 'mengatur langkah onboarding',
  'progress:onboarding': 'mencatat progres onboarding',
  'create:evaluation': 'menambah evaluasi',
  'manage:system': 'mengatur ulang data',
}

/** Melempar 403 jika peran pengguna tidak punya izin. */
export function requirePermission(user, action, resource) {
  if (checkPermission(user.role, action, resource)) return
  const label = LABELS[`${action}:${resource}`] || 'melakukan aksi ini'
  throw forbidden(`Akses ditolak: peran ${user.role} tidak diizinkan ${label}.`)
}

export const isAdmin = (user) => user.role === 'Admin/PO'
