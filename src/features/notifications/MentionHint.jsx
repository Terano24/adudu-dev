import React from 'react'
import { useData } from '../../context/DataContext.jsx'

/** Petunjuk @mention: daftar username yang bisa disebut di komentar. */
export default function MentionHint() {
  const { users = [] } = useData()
  if (users.length === 0) return null
  return (
    <span className="mention-hint">
      Sebut rekan dengan {users.slice(0, 6).map((u) => `@${u.username}`).join(', ')}
      {users.length > 6 ? ', …' : ''}
    </span>
  )
}
