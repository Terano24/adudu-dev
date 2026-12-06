export const ROLES = {
  ADMIN_PO: 'Admin/PO',
  TEAM_MEMBER: 'Anggota Tim',
  ALUMNI_REVIEWER: 'Alumni Reviewer',
}

/**
 * Daftar izin eksplisit, dipakai bersama oleh browser (menyembunyikan tombol)
 * dan server (menolak request). Aksi yang tidak tercantum otomatis ditolak.
 *
 * Pembagian tugas review:
 * - Persetujuan card di kolom Review (Setujui / Minta Revisi) hanya oleh PO.
 * - Review alumni (rating 1-5 + catatan) pada card dan run hanya oleh Alumni Reviewer.
 */
const GRANTS = {
  [ROLES.TEAM_MEMBER]: {
    card: ['view', 'create', 'edit', 'move', 'delete', 'comment'],
    dod: ['view', 'check'],
    backlog: ['view', 'create'],
    sprint: ['view'],
    run: ['view', 'comment'],
    vault: ['view', 'create', 'edit', 'delete'],
    onboarding: ['view', 'progress'],
    evaluation: ['view', 'create'],
  },
  [ROLES.ALUMNI_REVIEWER]: {
    card: ['view', 'comment', 'review'],
    dod: ['view'],
    backlog: ['view'],
    sprint: ['view'],
    run: ['view', 'comment', 'review'],
    vault: ['view'],
    onboarding: ['view', 'progress'],
    evaluation: ['view'],
  },
}

/** Aksi yang khusus Alumni Reviewer; Admin/PO pun tidak boleh (review harus dari pihak luar tim). */
const ALUMNI_ONLY = {
  card: ['review'],
  run: ['review'],
}

export function checkPermission(role, action, resource) {
  if (role === ROLES.ADMIN_PO) return !ALUMNI_ONLY[resource]?.includes(action)
  return GRANTS[role]?.[resource]?.includes(action) ?? false
}
