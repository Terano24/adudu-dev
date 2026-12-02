import React, { useEffect, useState } from 'react'
import { useAuth } from '../../context/AuthContext.jsx'
import Modal from '../../components/common/Modal.jsx'
import { api } from '../../services/api.js'

const STEPS = [
  {
    title: 'Selamat datang di SenaFlow',
    body: 'Platform tim Antasena untuk mengelola sprint, telemetri kendaraan, dan arsip pengetahuan. Tur singkat ini menunjukkan bagian terpenting.',
  },
  {
    title: 'Board sprint',
    body: 'Card pekerjaan ada di empat kolom. Card baru bisa Done jika checklist DoD lengkap dan sudah disetujui PO atau mitra.',
    target: '.kanban-board-scroll-wrap',
  },
  {
    title: 'Cari apa saja',
    body: 'Tekan Ctrl K atau ⌘K untuk mencari card, story backlog, dan dokumen Vault dari halaman mana pun.',
    target: '.gs-trigger',
  },
  {
    title: 'Notifikasi',
    body: 'Lonceng memberi tahu komentar, review, penugasan, dan permintaan persetujuan yang perlu Anda lihat.',
    target: '.notif-btn',
  },
  {
    title: 'Mulai dari onboarding',
    body: 'Buka Onboarding di menu Tim untuk checklist anggota baru, dan Panduan untuk penjelasan per peran. Tur ini bisa diulang dari menu profil.',
    target: '.sidebar-section-label',
  },
]

/** Tur singkat saat login pertama (PBI-022). Bisa dilewati dan diulang dari menu profil. */
export default function WelcomeTour() {
  const { user, setUser } = useAuth()
  const [index, setIndex] = useState(0)
  const isOpen = Boolean(user) && !user.tourCompletedAt
  const step = STEPS[index]

  useEffect(() => {
    if (!isOpen) return undefined
    const target = step.target && document.querySelector(step.target)
    // Sorot elemen hanya jika memang terlihat (mis. sidebar tersembunyi di HP).
    if (!target || target.getClientRects().length === 0) return undefined
    target.classList.add('tour-highlight')
    target.scrollIntoView({ block: 'nearest' })
    return () => target.classList.remove('tour-highlight')
  }, [isOpen, step])

  if (!isOpen) return null

  const finish = async () => {
    const result = await api('/auth/tour', { method: 'POST', body: { completed: true } })
    setIndex(0)
    setUser(result.success ? result.user : { ...user, tourCompletedAt: new Date().toISOString() })
  }

  const isLast = index === STEPS.length - 1
  return (
    <Modal labelledBy="tour-title" onClose={finish} className="tour-modal" align="bottom" backdropClassName="is-tour">
      <p className="tour-progress">
        Langkah {index + 1} dari {STEPS.length}
      </p>
      <h2 id="tour-title" className="tour-title">
        {step.title}
      </h2>
      <p className="tour-body">{step.body}</p>
      <div className="tour-actions">
        <button type="button" className="btn btn-secondary btn-sm" onClick={finish}>
          Lewati tur
        </button>
        <span className="tour-nav">
          {index > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIndex((i) => i - 1)}>
              Sebelumnya
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary btn-sm"
            data-autofocus
            onClick={() => (isLast ? finish() : setIndex((i) => i + 1))}
          >
            {isLast ? 'Selesai' : 'Berikutnya'}
          </button>
        </span>
      </div>
    </Modal>
  )
}

/** Tombol "Ulangi tur" untuk menu profil. */
export function useReplayTour() {
  const { setUser } = useAuth()
  return async () => {
    const result = await api('/auth/tour', { method: 'POST', body: { completed: false } })
    if (result.success) setUser(result.user)
  }
}
