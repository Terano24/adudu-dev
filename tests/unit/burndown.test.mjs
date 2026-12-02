import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBurndown, pickCurrentSprint } from '../../src/utils/burndown.js'

const sprint = { id: 1, startDate: '2026-11-24', endDate: '2026-12-07' }
const items = [
  { id: 'PBI-1', sprint: 1 },
  { id: 'PBI-2', sprint: 1 },
  { id: 'PBI-9', sprint: 2 },
]
const done = (id, points, movedAt, pbiId = 'PBI-1') => ({
  id, pbiId, points, column: 'Done', history: [{ from: 'Review', to: 'Done', movedAt }],
})

test('total dari card story sprint, ideal dari total ke 0', () => {
  const cards = [done('A', 5, '2026-11-26T04:00:00Z'), { id: 'B', pbiId: 'PBI-2', points: 8, column: 'To Do', history: [] }, { id: 'C', pbiId: 'PBI-9', points: 3, column: 'Done', history: [] }, { id: 'D', pbiId: null, points: 2, column: 'To Do' }]
  const chart = buildBurndown({ sprint, cards, backlogItems: items, today: '2026-12-01' })
  assert.equal(chart.total, 13)
  assert.equal(chart.totalDays, 14)
  assert.equal(chart.days[0].ideal, 13)
  assert.equal(chart.days[13].ideal, 0)
  assert.equal(chart.lastDay, 8)
  assert.equal(chart.status, 'active')
})

test('garis aktual turun pada hari card masuk Done, berhenti di hari ini', () => {
  const cards = [done('A', 5, '2026-11-26T04:00:00Z'), done('B', 8, '2026-11-30T10:00:00Z', 'PBI-2')]
  const chart = buildBurndown({ sprint, cards, backlogItems: items, today: '2026-12-01' })
  assert.deepEqual(chart.days.slice(0, 8).map((d) => d.remaining), [13, 13, 8, 8, 8, 8, 0, 0])
  assert.equal(chart.days[8].remaining, null)
  assert.deepEqual(chart.days[2].completedCards.map((c) => c.id), ['A'])
  assert.deepEqual(chart.days[6].completedCards.map((c) => c.id), ['B'])
})

test('card yang keluar lagi dari Done tidak dihitung selesai', () => {
  const card = { ...done('A', 5, '2026-11-26T04:00:00Z'), column: 'In Progress' }
  const chart = buildBurndown({ sprint, cards: [card], backlogItems: items, today: '2026-12-01' })
  assert.ok(chart.days.slice(0, 8).every((d) => d.remaining === 5))
})

test('memakai perpindahan ke Done terakhir; selesai sebelum sprint dihitung di hari 1', () => {
  const card = done('A', 5, '2026-11-20T04:00:00Z')
  card.history.push({ from: 'Done', to: 'Review', movedAt: '2026-11-21T00:00:00Z' }, { from: 'Review', to: 'Done', movedAt: '2026-11-22T00:00:00Z' })
  const chart = buildBurndown({ sprint, cards: [card], backlogItems: items, today: '2026-11-25' })
  assert.equal(chart.days[0].remaining, 0)
  assert.deepEqual(chart.days[0].completedCards.map((c) => c.id), ['A'])
})

test('sprint yang belum mulai tidak punya garis aktual', () => {
  const chart = buildBurndown({ sprint: { id: 2, startDate: '2026-12-08', endDate: '2026-12-21' }, cards: [], backlogItems: items, today: '2026-12-01' })
  assert.equal(chart.status, 'planned')
  assert.ok(chart.days.every((d) => d.remaining === null))
})

test('memilih sprint yang sedang berjalan', () => {
  const sprints = [sprint, { id: 2, startDate: '2026-12-08', endDate: '2026-12-21' }]
  assert.equal(pickCurrentSprint(sprints, '2026-12-01').id, 1)
  assert.equal(pickCurrentSprint(sprints, '2026-12-10').id, 2)
  assert.equal(pickCurrentSprint(sprints, '2027-01-30').id, 2)
})
