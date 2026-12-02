import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import { api } from '../../services/api.js'
import MentionHint from '../notifications/MentionHint.jsx'
import { formatDuration, formatNumber } from './telemetryMath.js'

const formatDateTime = (iso) =>
  new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** @param {{ value: number, label?: string }} props */
function Stars({ value, label }) {
  const rounded = Math.round(value)
  return (
    <span className="rf-stars" role="img" aria-label={label || `Rating ${value} dari 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} aria-hidden="true" className={n <= rounded ? 'is-on' : ''}>
          ★
        </span>
      ))}
    </span>
  )
}

function ReviewForm({ runId, mine, onSaved }) {
  const [rating, setRating] = useState(mine?.rating || 0)
  const [note, setNote] = useState(mine?.note || '')
  const [message, setMessage] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    const result = await api(`/telemetry/runs/${encodeURIComponent(runId)}/review`, {
      method: 'PUT',
      body: { rating, note },
    })
    if (result.success) {
      onSaved(result.feedback)
      setMessage({ ok: true, text: result.updated ? 'Review diperbarui.' : 'Review tersimpan.' })
    } else setMessage({ ok: false, text: result.error })
  }

  return (
    <form className="rf-review-form" onSubmit={submit}>
      <fieldset className="rf-rating-input">
        <legend>{mine ? 'Ubah review Anda' : 'Beri review'}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= rating ? 'is-on' : ''}>
            <input type="radio" name={`rating-${runId}`} value={n} checked={rating === n} onChange={() => setRating(n)} />
            <span aria-hidden="true">★</span>
            <span className="visually-hidden">{n} bintang</span>
          </label>
        ))}
        <span className="rf-rating-text">{rating ? `${rating}/5` : 'Belum dipilih'}</span>
      </fieldset>
      <label className="visually-hidden" htmlFor={`review-note-${runId}`}>
        Catatan review
      </label>
      <textarea
        id={`review-note-${runId}`}
        className="modern-input"
        rows={3}
        placeholder="Catatan review (wajib): apa yang sudah baik dan apa yang perlu ditingkatkan"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="rf-form-foot">
        <span>Satu reviewer satu review; mengirim ulang memperbarui review Anda.</span>
        <button type="submit" className="btn btn-primary btn-sm">
          {mine ? 'Perbarui review' : 'Kirim review'}
        </button>
      </div>
      {message && (
        <p className={message.ok ? 'rf-ok' : 'rf-error'} role={message.ok ? 'status' : 'alert'}>
          {message.text}
        </p>
      )}
    </form>
  )
}

/**
 * @param {{ runId: string, parentId?: number, anchor?: { time: number, lap?: number }, onSaved: (feedback: any, id?: number) => void, onCancel?: () => void, autoFocus?: boolean }} props
 */
function CommentForm({ runId, parentId, anchor, onSaved, onCancel, autoFocus }) {
  const [text, setText] = useState('')
  const [attach, setAttach] = useState('none') // none | time | lap
  const [error, setError] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    const body = { text, parentId }
    if (attach === 'time') body.timeSec = Math.round(anchor.time * 10) / 10
    if (attach === 'lap') body.lap = anchor.lap
    const result = await api(`/telemetry/runs/${encodeURIComponent(runId)}/comments`, { method: 'POST', body })
    if (result.success) {
      setText('')
      setAttach('none')
      setError(null)
      onSaved(result.feedback, result.commentId)
    } else setError(result.error)
  }

  const id = `comment-${runId}-${parentId || 'root'}`
  return (
    <form className="rf-comment-form" onSubmit={submit}>
      <label className="visually-hidden" htmlFor={id}>
        {parentId ? 'Tulis balasan' : 'Tulis komentar'}
      </label>
      <textarea
        id={id}
        className="modern-input"
        rows={2}
        autoFocus={autoFocus}
        placeholder={parentId ? 'Tulis balasan…' : 'Tulis komentar tentang run ini…'}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <MentionHint />
      <div className="rf-form-foot">
        {!parentId && anchor && (
          <label className="rf-attach">
            <span>Tautkan ke</span>
            <select value={attach} onChange={(e) => setAttach(e.target.value)}>
              <option value="none">Tidak ada</option>
              <option value="time">Posisi kursor ({formatDuration(anchor.time)})</option>
              {anchor.lap && <option value="lap">Lap {anchor.lap}</option>}
            </select>
          </label>
        )}
        <span className="rf-actions">
          {onCancel && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
              Batal
            </button>
          )}
          <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>
            {parentId ? 'Balas' : 'Kirim'}
          </button>
        </span>
      </div>
      {error && (
        <p className="rf-error" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

/**
 * Panel "Review & Komentar" untuk run tersimpan (PBI-015).
 * Komentar bisa ditautkan ke detik atau lap; mengklik tautan menggeser kursor grafik.
 */
export default function RunFeedback({ run, anchor, onJump, onJumpLap, highlightId, onLoaded }) {
  const { user, can } = useAuth()
  const [feedback, setFeedback] = useState(null)
  const [error, setError] = useState(null)
  const [replyTo, setReplyTo] = useState(null)

  const load = useCallback(async () => {
    const result = await api(`/telemetry/runs/${encodeURIComponent(run.id)}/feedback`)
    if (result.success) {
      setFeedback({ reviews: result.reviews, comments: result.comments })
      setError(null)
    } else setError(result.error)
  }, [run.id])

  useEffect(() => {
    setFeedback(null)
    load()
  }, [load])

  useEffect(() => {
    if (feedback && onLoaded) onLoaded(feedback)
  }, [feedback, onLoaded])

  const tree = useMemo(() => {
    const children = new Map()
    ;(feedback?.comments || []).forEach((c) => children.set(c.parentId || 0, [...(children.get(c.parentId || 0) || []), c]))
    return children
  }, [feedback])

  const remove = async (comment) => {
    if (!window.confirm('Hapus komentar ini beserta balasannya?')) return
    const result = await api(`/comments/${comment.id}`, { method: 'DELETE' })
    if (result.success && result.feedback) setFeedback(result.feedback)
    else if (!result.success) setError(result.error)
  }

  const reviews = feedback?.reviews || []
  const average = reviews.length ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length : null
  const mine = reviews.find((r) => r.username === user?.username)

  const renderComments = (parentId, depth) =>
    (tree.get(parentId) || []).map((comment) => (
      <li key={comment.id} id={`run-comment-${comment.id}`} className={`rf-comment ${highlightId === comment.id ? 'is-highlight' : ''}`}>
        <div className="rf-comment-head">
          <strong>{comment.name}</strong>
          <span className="rf-role">{comment.role}</span>
          <time dateTime={comment.createdAt}>{formatDateTime(comment.createdAt)}</time>
        </div>
        {(comment.timeSec !== null || comment.lap !== null) && (
          <p className="rf-anchors">
            {comment.timeSec !== null && (
              <button type="button" className="rf-anchor" onClick={() => onJump(comment.timeSec)}>
                ⏱ {formatDuration(comment.timeSec)}
              </button>
            )}
            {comment.lap !== null && (
              <button type="button" className="rf-anchor" onClick={() => onJumpLap(comment.lap)}>
                Lap {comment.lap}
              </button>
            )}
          </p>
        )}
        <p className="rf-text">{comment.text}</p>
        <div className="rf-comment-actions">
          {can('comment', 'run') && (
            <button type="button" className="tm-link" onClick={() => setReplyTo(replyTo === comment.id ? null : comment.id)}>
              Balas
            </button>
          )}
          {comment.username === user?.username && (
            <button type="button" className="tm-link rf-danger" onClick={() => remove(comment)}>
              Hapus
            </button>
          )}
        </div>
        {replyTo === comment.id && (
          <CommentForm
            runId={run.id}
            parentId={comment.id}
            autoFocus
            onCancel={() => setReplyTo(null)}
            onSaved={(next) => {
              setFeedback(next)
              setReplyTo(null)
            }}
          />
        )}
        {tree.get(comment.id) && (
          <ul className={`rf-comment-list ${depth >= 3 ? 'is-flat' : ''}`}>{renderComments(comment.id, depth + 1)}</ul>
        )}
      </li>
    ))

  return (
    <section className="tm-card rf-panel" aria-labelledby="rf-title">
      <div className="tm-card-head">
        <h2 id="rf-title" className="tm-card-title">
          Review &amp; Komentar
        </h2>
        {average !== null && (
          <span className="rf-average">
            <Stars value={average} label={`Rata-rata ${formatNumber(average)} dari 5`} /> {formatNumber(average)} · {reviews.length} review
          </span>
        )}
      </div>

      {error && (
        <div className="tm-alert" role="alert">
          {error}{' '}
          <button type="button" className="tm-link" onClick={load}>
            Coba lagi
          </button>
        </div>
      )}
      {!feedback && !error && <p className="tm-empty-note" role="status">Memuat review dan komentar…</p>}

      {feedback && (
        <div className="rf-columns">
          <div>
            <h3 className="tm-subtitle-small">Review ({reviews.length})</h3>
            {can('review', 'run') ? (
              <ReviewForm key={run.id} runId={run.id} mine={mine} onSaved={setFeedback} />
            ) : (
              <p className="tm-empty-note">Review diberikan oleh Alumni Reviewer atau Admin/PO. Anda tetap bisa berkomentar.</p>
            )}
            {reviews.length === 0 ? (
              <p className="tm-empty-note">Belum ada review untuk run ini.</p>
            ) : (
              <ul className="rf-review-list">
                {reviews.map((review) => (
                  <li key={review.id}>
                    <div className="rf-comment-head">
                      <strong>{review.name}</strong>
                      <Stars value={review.rating} />
                      <time dateTime={review.updatedAt || review.createdAt}>
                        {formatDateTime(review.updatedAt || review.createdAt)}
                        {review.updatedAt ? ' (diedit)' : ''}
                      </time>
                    </div>
                    <p className="rf-text">{review.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="tm-subtitle-small">Komentar ({feedback.comments.length})</h3>
            {can('comment', 'run') && <CommentForm runId={run.id} anchor={anchor} onSaved={setFeedback} />}
            {feedback.comments.length === 0 ? (
              <p className="tm-empty-note">Belum ada komentar. Tautkan komentar ke posisi kursor atau lap agar mudah ditelusuri.</p>
            ) : (
              <ul className="rf-comment-list">{renderComments(0, 1)}</ul>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
