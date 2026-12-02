/** Burndown sprint (PBI-016), dihitung dari riwayat perpindahan card ke Done. */

const DAY_MS = 86_400_000

/** Tanggal kalender lokal 'YYYY-MM-DD'. */
export function toLocalDate(value) {
  const d = new Date(value)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const utcDay = (date) => {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}
export const daysBetween = (a, b) => Math.round((utcDay(b) - utcDay(a)) / DAY_MS)
export const addDays = (date, n) => new Date(utcDay(date) + n * DAY_MS).toISOString().slice(0, 10)

/** Waktu card terakhir kali masuk Done; null jika card tidak sedang Done. */
export function getCompletedAt(card) {
  if (card.column !== 'Done') return null
  const entry = [...(card.history || [])].reverse().find((h) => h.to === 'Done')
  return entry?.movedAt || null
}

/**
 * Data burndown satu sprint.
 * - Cakupan: card yang terhubung (pbiId) ke story di sprint ini, memakai SP card.
 * - Ideal: garis lurus dari total SP di hari 1 ke 0 di hari terakhir.
 * - Aktual: sisa SP di akhir setiap hari sampai hari ini (atau akhir sprint).
 */
export function buildBurndown({ sprint, cards, backlogItems, today = toLocalDate(new Date()) }) {
  const storyIds = new Set(backlogItems.filter((item) => item.sprint === sprint.id).map((item) => item.id))
  const scope = cards.filter((card) => storyIds.has(card.pbiId))
  const total = scope.reduce((sum, card) => sum + (Number(card.points) || 0), 0)
  const totalDays = daysBetween(sprint.startDate, sprint.endDate) + 1
  const elapsed = daysBetween(sprint.startDate, today) + 1
  const lastDay = Math.min(totalDays, Math.max(0, elapsed))

  const completed = scope
    .map((card) => ({ card, date: getCompletedAt(card) ? toLocalDate(getCompletedAt(card)) : null }))
    .filter((entry) => entry.date)

  const days = Array.from({ length: totalDays }, (_, i) => {
    const day = i + 1
    const date = addDays(sprint.startDate, i)
    // Card yang selesai sebelum sprint dimulai dihitung selesai di hari pertama.
    const doneToday = completed.filter((e) => (day === 1 ? e.date <= date : e.date === date)).map((e) => e.card)
    const doneSoFar = completed.filter((e) => e.date <= date)
    return {
      day,
      date,
      ideal: totalDays > 1 ? total * (1 - i / (totalDays - 1)) : 0,
      remaining: day <= lastDay ? total - doneSoFar.reduce((sum, e) => sum + (Number(e.card.points) || 0), 0) : null,
      completedCards: day <= lastDay ? doneToday : [],
    }
  })

  return {
    total,
    totalDays,
    lastDay,
    days,
    storyCount: storyIds.size,
    cardCount: scope.length,
    status: elapsed < 1 ? 'planned' : elapsed > totalDays ? 'finished' : 'active',
  }
}

/** Sprint yang sedang berjalan hari ini, atau sprint terdekat. */
export function pickCurrentSprint(sprints, today = toLocalDate(new Date())) {
  return (
    sprints.find((s) => s.startDate <= today && today <= s.endDate) ||
    sprints.find((s) => s.startDate > today) ||
    sprints[sprints.length - 1] ||
    null
  )
}
