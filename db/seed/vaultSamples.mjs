/**
 * Dokumen Vault CONTOH (fiktif) untuk mencoba fitur Knowledge Vault (PBI-019).
 * Semua entri ditandai is_sample = true dan bisa dihapus massal oleh Admin/PO.
 */

const SAMPLES = [
  ['Vehicle Dynamics', 2025, 'Verified', 'Optimasi Suspensi Double Wishbone untuk Efisiensi Roll Resistance', 'Ahmad Reza', ['Suspension', 'Geometry', 'Roll Resistance'],
    'Analisis pengaruh camber dan toe angle terhadap koefisien gesek ban pada kecepatan jelajah 30 km/jam. Pengujian coastdown menunjukkan pengurangan hambatan gulir sekitar 6% setelah penyetelan toe-out 0,2 derajat.'],
  ['Vehicle Dynamics', 2023, 'Verified', 'Pemetaan Distribusi Massa dan Titik Berat Kendaraan Urban Concept', 'Tim Chassis 2023', ['Center of Gravity', 'Weighing', 'Chassis'],
    'Prosedur penimbangan empat roda dan perhitungan titik berat untuk memastikan stabilitas di tikungan sempit sirkuit kota.'],
  ['Vehicle Dynamics', 2026, 'Draft', 'Simulasi Steering Ackermann untuk Radius Belok Minimum', 'Rizky Pratama', ['Steering', 'Ackermann', 'Simulation'],
    'Draf awal model kinematika kemudi untuk mencapai radius belok di bawah 8 meter sesuai regulasi lomba.'],
  ['Body & Frame (CFD)', 2025, 'Verified', 'Simulasi Aerodinamika Bodywork Monocoque Carbon Fiber dengan OpenFOAM', 'Tim Riset', ['CFD', 'OpenFOAM', 'Drag Coefficient'],
    'Hasil reduksi koefisien drag dari 0,18 menjadi 0,14 melalui penyesuaian kontur bagian belakang dan penutup roda.'],
  ['Body & Frame (CFD)', 2024, 'In Review', 'Uji Kekakuan Torsional Rangka Aluminium 6061', 'Siti Nurhaliza', ['Frame', 'FEA', 'Torsional Stiffness'],
    'Perbandingan hasil analisis elemen hingga dengan uji beban statis pada rangka. Selisih kekakuan torsional di bawah 9%.'],
  ['Body & Frame (CFD)', 2026, 'Draft', 'Desain Ventilasi Kokpit untuk Kenyamanan Termal Pengemudi', 'Budi Santoso', ['CFD', 'Cockpit', 'Ventilation'],
    'Draf konsep saluran udara pasif agar suhu kokpit tetap di bawah 35 derajat Celsius tanpa menambah drag berarti.'],
  ['Fuel Cell Hydrogen', 2025, 'Verified', 'Karakterisasi PEM Fuel Cell pada Temperatur Lingkungan Tropis', 'Siti Nurhaliza', ['PEMFC', 'Hydrogen', 'Membrane'],
    'Eksperimen kelembapan membran hidrogen dan efisiensi konversi daya pada suhu 30 sampai 38 derajat Celsius.'],
  ['Fuel Cell Hydrogen', 2024, 'Verified', 'Strategi Purge Hidrogen untuk Menekan Konsumsi Saat Coasting', 'Dian Permana', ['Hydrogen', 'Purge', 'Efficiency'],
    'Interval purge adaptif berdasarkan tegangan sel menurunkan konsumsi hidrogen saat motor tidak menarik daya.'],
  ['Fuel Cell Hydrogen', 2026, 'In Review', 'Integrasi Superkapasitor sebagai Penyangga Daya Fuel Cell', 'Tim Elektrikal 2026', ['Supercapacitor', 'Hydrogen', 'Power Electronics'],
    'Rancangan topologi DC-DC agar fuel cell bekerja di titik efisiensi optimal sementara lonjakan arus ditangani superkapasitor.'],
  ['Powertrain', 2025, 'Verified', 'Perancangan Motor Controller BLDC dan Efisiensi Regenerative Braking', 'Dian Permana', ['BLDC', 'Motor Controller', 'Regeneration'],
    'Kajian pemilihan switching frequency MOSFET untuk menekan rugi-rugi dan memulihkan energi saat pengereman.'],
  ['Powertrain', 2023, 'Verified', 'Pemilihan Rasio Transmisi Tunggal untuk Strategi Burn and Coast', 'Tim Powertrain 2023', ['Transmission', 'Gear Ratio', 'Burn and Coast'],
    'Simulasi rasio 1:9 sampai 1:13 terhadap waktu akselerasi dan efisiensi motor pada siklus lomba.'],
  ['Powertrain', 2026, 'Draft', 'Rencana Uji Dinamometer Motor Hub 48 V', 'Budi Santoso', ['Dynamometer', 'BLDC', 'Testing'],
    'Draf prosedur pengujian kurva efisiensi motor hub sebelum musim lomba 2026.'],
  ['Thermal Management', 2024, 'Verified', 'Analisis Thermal Management untuk Modul Baterai Lithium-Ion', 'Agus Setiawan', ['Battery', 'Thermal', 'Cooling'],
    'Studi perpindahan panas pada modul baterai dengan pendinginan udara paksa dan pengaruhnya terhadap umur sel.'],
  ['Thermal Management', 2025, 'In Review', 'Pendinginan Fuel Cell dengan Radiator Mikro-Channel', 'Rizky Pratama', ['Fuel Cell', 'Radiator', 'Cooling'],
    'Perbandingan radiator mikro-channel dan tube-fin untuk menjaga suhu stack di bawah 60 derajat Celsius.'],
  ['Thermal Management', 2023, 'Verified', 'Logging Suhu Komponen Selama Lomba Shell Eco-marathon', 'Tim Riset 2023', ['Telemetry', 'Temperature', 'Logging'],
    'Catatan suhu motor, controller, dan stack fuel cell selama empat sesi lomba sebagai acuan desain berikutnya.'],
  ['Control System', 2024, 'Verified', 'Pengembangan Algoritma Self-Tuning PID untuk Kontrol Torsi Motor', 'Rizky Pratama', ['PID', 'Control', 'Adaptive'],
    'Implementasi algoritma adaptif untuk peningkatan respons sistem dan pengurangan overshoot torsi.'],
  ['Control System', 2025, 'Draft', 'Cruise Control Berbasis Model untuk Strategi Lomba Hemat Energi', 'Siti Nurhaliza', ['Cruise Control', 'MPC', 'Strategy'],
    'Draf penerapan model predictive control untuk menentukan titik burn dan coast secara otomatis.'],
  ['Control System', 2026, 'In Review', 'Arsitektur Firmware Telemetri MQTT di Mikrokontroler ESP32', 'Dian Permana', ['MQTT', 'ESP32', 'Telemetry'],
    'Rancangan firmware pengirim telemetri dengan buffer lokal agar data tidak hilang saat koneksi terputus.'],
]

export const VAULT_SAMPLES = SAMPLES.map(([category, year, status, title, author, tags, abstract], i) => ({
  id: `CTH-${String(i + 1).padStart(3, '0')}`,
  category,
  year,
  status,
  title,
  author,
  tags,
  abstract,
}))

/** Huruf di luar ASCII diganti agar teks aman untuk font standar PDF. */
const asciiOnly = (text) =>
  String(text)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[\\()]/g, (c) => `\\${c}`)

function wrap(text, width = 85) {
  const lines = []
  let line = ''
  for (const word of String(text).split(/\s+/)) {
    if ((line + ' ' + word).trim().length > width) {
      lines.push(line)
      line = word
    } else line = `${line} ${word}`.trim()
  }
  if (line) lines.push(line)
  return lines
}

/** PDF satu halaman berisi teks contoh, dibuat tanpa library. */
export function makeSamplePdf(doc) {
  const lines = [
    ['F2', 16, 'DOKUMEN CONTOH (FIKTIF) - SENAFLOW KNOWLEDGE VAULT'],
    ['F1', 10, 'Bukan hasil riset sungguhan. Dibuat otomatis untuk mencoba fitur unduh.'],
    ['F1', 10, ' '],
    ...wrap(doc.title, 60).map((text) => ['F2', 13, text]),
    ['F1', 10, ' '],
    ['F1', 11, `${doc.id}  |  ${doc.category}  |  ${doc.year}  |  ${doc.author}`],
    ['F1', 11, `Tag: ${doc.tags.join(', ')}`],
    ['F1', 10, ' '],
    ['F2', 11, 'Abstrak'],
    ...wrap(doc.abstract).map((text) => ['F1', 11, text]),
  ]
  let y = 790
  const content = lines
    .map(([font, size, text]) => {
      const op = `BT /${font} ${size} Tf 56 ${y} Td (${asciiOnly(text)}) Tj ET`
      y -= size + 8
      return op
    })
    .join('\n')

  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((body, i) => {
    const offset = Buffer.byteLength(pdf)
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`
    return offset
  })
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  pdf += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf, 'latin1')
}

/** Memasukkan/menimpa dokumen contoh. Dokumen buatan pengguna tidak disentuh. */
export async function seedVaultSamples(client) {
  const { rows } = await client.query("select id from users where role = 'Admin/PO' order by id limit 1")
  for (const doc of VAULT_SAMPLES) {
    const pdf = makeSamplePdf(doc)
    await client.query(
      `insert into vault_documents
         (id, title, abstract, category, year, author, tags, status, file_name, file_size, file_data, is_sample, created_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,true,$12)
       on conflict (id) do update set
         title = excluded.title, abstract = excluded.abstract, category = excluded.category, year = excluded.year,
         author = excluded.author, tags = excluded.tags, status = excluded.status, file_name = excluded.file_name,
         file_size = excluded.file_size, file_data = excluded.file_data, is_sample = true, updated_at = now()`,
      [doc.id, doc.title, doc.abstract, doc.category, doc.year, doc.author, doc.tags, doc.status,
        `${doc.id}-contoh.pdf`, pdf.length, pdf, rows[0]?.id ?? null]
    )
  }
  return VAULT_SAMPLES.length
}
