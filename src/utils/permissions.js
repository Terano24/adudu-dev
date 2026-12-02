export const ROLES = {
  ADMIN_PO: 'Admin/PO',
  TEAM_MEMBER: 'Anggota Tim',
  ALUMNI_REVIEWER: 'Alumni Reviewer',
}

/**
 * Daftar izin eksplisit, dipakai bersama oleh browser (menyembunyikan tombol)
 * dan server (menolak request). Aksi yang tidak tercantum otomatis ditolak.
 * Admin/PO punya akses penuh.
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
    card: ['view', 'comment', 'review', 'approve'],
    dod: ['view'],
    backlog: ['view'],
    sprint: ['view'],
    run: ['view', 'comment', 'review'],
    vault: ['view'],
    onboarding: ['view', 'progress'],
    evaluation: ['view'],
  },
}

export function checkPermission(role, action, resource) {
  if (role === ROLES.ADMIN_PO) return true
  return GRANTS[role]?.[resource]?.includes(action) ?? false
}
