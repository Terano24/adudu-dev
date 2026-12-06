/**
 * Isi panduan pengguna (PBI-022). Setiap bagian punya ringkasan umum dan
 * langkah khusus per peran. Peran yang tidak disebut memakai langkah "semua".
 */
export const GUIDE_ROLES = [
  { id: 'Admin/PO', label: 'Admin/PO' },
  { id: 'Anggota Tim', label: 'Anggota Tim' },
  { id: 'Alumni Reviewer', label: 'Alumni Reviewer' },
]

export const GUIDE_SECTIONS = [
  {
    id: 'board',
    title: 'Board',
    link: '/board',
    summary: 'Papan Kanban sprint dengan empat kolom: To Do, In Progress, Review, dan Done.',
    steps: {
      'Admin/PO': [
        'Buat card dengan "Tambah Card" dan hubungkan ke story (PBI) agar ikut terhitung di burndown sprint.',
        'Pindahkan card lewat drag & drop atau menu ⋮ pada card.',
        'Atur isi checklist Definition of Done lewat tab "Checklist DoD" > "Kelola Poin DoD".',
        'Setujui atau minta revisi card di kolom Review. Card hanya bisa Done jika DoD lengkap dan sudah disetujui. Review rating diberikan oleh alumni, bukan PO.',
      ],
      'Anggota Tim': [
        'Buat, ubah, dan pindahkan card. Card lewat deadline diberi tanda merah.',
        'Centang checklist DoD sambil bekerja, bukan di akhir. Card ditolak masuk Done jika ada poin yang belum dicentang.',
        'Pindahkan card ke Review lalu tunggu persetujuan PO.',
        'Tandai card yang bergantung pada card lain di tab "Dependensi".',
      ],
      'Alumni Reviewer': [
        'Buka card untuk melihat detail, riwayat, dan checklist DoD.',
        'Beri review (rating 1–5 dan catatan) pada card di kolom Review atau Done.',
        'Persetujuan card (Setujui / Minta Revisi) adalah tugas PO; review Anda menjadi masukan bagi keputusan itu.',
        'Anda tidak dapat membuat, memindahkan, atau menghapus card.',
      ],
    },
  },
  {
    id: 'backlog',
    title: 'Backlog',
    link: '/backlog',
    summary: 'Daftar User Story per Epic, diurutkan menurut prioritas MoSCoW, lengkap dengan Story Point dan sprint.',
    steps: {
      'Admin/PO': [
        'Ubah prioritas MoSCoW dengan mengklik badge prioritas. Hanya PO yang bisa melakukannya.',
        'Tambah User Story baru beserta acceptance criteria.',
        'Status story diperbarui saat pekerjaannya selesai.',
      ],
      'Anggota Tim': ['Baca acceptance criteria sebelum mengerjakan card.', 'Tambahkan User Story baru jika menemukan kebutuhan baru.'],
      'Alumni Reviewer': ['Lihat arah pengembangan dan story yang sedang dikerjakan setiap sprint.'],
    },
  },
  {
    id: 'telemetri',
    title: 'Telemetri',
    link: '/telemetry',
    summary:
      'Hasil run kendaraan per sensor. "Replay" untuk run tersimpan; "Live" hanya muncul saat simulator atau kendaraan sedang mengirim data.',
    steps: {
      semua: [
        'Pilih run di "Daftar run". KPI (kecepatan, tegangan, arus, daya, total H₂, efisiensi) dihitung dari data run.',
        'Geser kursor di grafik dengan mouse, sentuhan, atau tombol panah. Semua grafik ikut bergeser.',
        'Pilih rentang 1 mnt, 5 mnt, atau seluruh run. Klik nomor lap untuk melompat ke lap itu.',
        'Klik "Export CSV" untuk mengunduh data run.',
        'Tulis komentar dan tautkan ke posisi kursor atau lap. Mengklik tautan di komentar menggeser kursor ke titik itu.',
      ],
      'Alumni Reviewer': ['Beri review (rating 1–5) pada setiap run. Satu reviewer satu review, bisa diedit.'],
      'Admin/PO': ['Baca review dan komentar alumni pada setiap run; review sendiri diberikan oleh alumni.', 'Impor run hasil simulator dengan "npm run telemetry:import".'],
    },
  },
  {
    id: 'vault',
    title: 'Knowledge Vault',
    link: '/vault',
    summary: 'Arsip riset, paper, dan dokumentasi teknis. Bisa dicari dan disaring menurut bidang, tahun, dan status.',
    steps: {
      'Admin/PO': [
        'Tandai dokumen sebagai "Terverifikasi" setelah diperiksa. Hanya PO yang bisa melakukannya.',
        'Hapus semua dokumen contoh (berlabel "Contoh") sebelum platform dipakai sungguhan.',
      ],
      'Anggota Tim': [
        'Tambah dokumen dengan "+ Tambah dokumen": unggah PDF (maks. 4 MB) atau tempel tautan.',
        'Ubah atau hapus dokumen yang Anda tambahkan sendiri.',
      ],
      semua: [
        'Cari judul, abstrak, tag, atau penulis. Filter tersimpan di alamat halaman sehingga bisa dibagikan.',
        'Buka dokumen untuk melihat abstrak lengkap, metadata, berkas, dan dokumen terkait.',
      ],
    },
  },
  {
    id: 'onboarding',
    title: 'Onboarding & evaluasi',
    link: '/onboarding',
    summary: 'Checklist anggota baru dan arsip retrospective serta lessons learned.',
    steps: {
      semua: [
        'Buka "Onboarding" di menu Tim dan centang langkah yang sudah selesai. Progres tersimpan per akun.',
        'Buka "Evaluasi" untuk membaca retrospective dan lessons learned, termasuk mencari berdasarkan tag.',
      ],
      'Admin/PO': ['Klik "Atur langkah" untuk menambah, mengubah, mengurutkan, atau menautkan langkah ke dokumen Vault.'],
      'Anggota Tim': ['Tambahkan retrospective setelah sprint. Klik "Jadikan card" untuk mengubah aksi menjadi card di Board.'],
    },
  },
  {
    id: 'notifikasi',
    title: 'Notifikasi & pencarian',
    summary: 'Lonceng di kanan atas dan pencarian global di bagian atas setiap halaman.',
    steps: {
      semua: [
        'Lonceng menampilkan jumlah notifikasi belum dibaca: komentar, balasan, review, penugasan, permintaan persetujuan, dan @mention.',
        'Klik notifikasi untuk membuka card atau run terkait. Gunakan "Tandai semua dibaca" untuk mengosongkan.',
        'Sebut rekan di komentar dengan @username agar mereka mendapat notifikasi.',
        'Tekan Ctrl K (Windows/Linux) atau ⌘K (Mac) untuk mencari card, story, dan dokumen Vault.',
      ],
    },
  },
]

export const GUIDE_FAQ = [
  {
    q: 'Mengapa card saya tidak bisa dipindah ke Done?',
    a: 'Card baru bisa Done jika semua poin checklist DoD sudah dicentang dan card sudah disetujui PO di kolom Review. Pesan penolakan menyebut poin yang belum terpenuhi.',
  },
  {
    q: 'Mengapa label "Live" tidak muncul di Telemetri?',
    a: 'Label Live hanya muncul saat ada data yang sedang dikirim lewat broker MQTT. Tanpa stream, halaman memakai mode Replay untuk run yang tersimpan.',
  },
  {
    q: 'Saya Alumni Reviewer, mengapa tidak ada tombol tambah card?',
    a: 'Alumni Reviewer bertugas membaca, berkomentar, dan memberi review (rating dan catatan). Membuat, memindahkan, menghapus, maupun menyetujui card memang tidak diizinkan, termasuk lewat API.',
  },
  {
    q: 'Bagaimana cara melihat tur pengenalan lagi?',
    a: 'Buka menu profil di kanan atas lalu pilih "Ulangi tur".',
  },
  {
    q: 'Dokumen berlabel "Contoh" itu apa?',
    a: 'Dokumen fiktif untuk mencoba fitur Vault. Admin/PO bisa menghapus semuanya sekaligus.',
  },
  {
    q: 'Saya lupa password.',
    a: 'Hubungi Admin/PO tim untuk dibuatkan password baru.',
  },
]
