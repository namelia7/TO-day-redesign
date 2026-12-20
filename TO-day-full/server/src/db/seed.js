// Seed database dengan subtes, soal, tryout, akun demo, dan riwayat latihan.
// Soal di sini adalah soal latihan bergaya UTBK, bukan soal UTBK resmi.
import 'dotenv/config'
import { pathToFileURL } from 'node:url'
import bcrypt from 'bcryptjs'
import { pool } from './index.js'
import { SUBTESTS, TRYOUTS, QUESTIONS } from './seed-data.js'

// Akun untuk presentasi/demo. Password hanya untuk demo lokal; seed ini
// otomatis dilewati di produksi kecuali SEED_DEMO_ACCOUNTS=true.
const DEMO_ACCOUNTS = [
  {
    label: 'Admin',
    name: 'Admin TO-Day',
    username: 'admin',
    email: 'admin@today.demo',
    password: 'admin1234',
    isAdmin: true,
    isPremium: false,
    school: null,
    ptn: null,
    prodi: null,
    passing: null,
  },
  {
    label: 'Premium',
    name: 'Siswa Premium',
    username: 'premium',
    email: 'premium@today.demo',
    password: 'premium1234',
    isAdmin: false,
    isPremium: true,
    premiumDays: 30,
    school: 'SMA Negeri 1 Jakarta',
    ptn: 'Institut Teknologi Bandung',
    prodi: 'Teknik Informatika',
    passing: 650,
  },
  {
    label: 'Gratis',
    name: 'Siswa Gratis',
    username: 'siswa',
    email: 'siswa@today.demo',
    password: 'siswa1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 2 Bandung',
    ptn: 'Universitas Indonesia',
    prodi: 'Ilmu Komputer',
    passing: 700,
  },
  {
    label: 'Rina',
    name: 'Rina Putri',
    username: 'rina.putri',
    email: 'rina.putri@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: true,
    premiumDays: 45,
    school: 'SMA Negeri 3 Surabaya',
    ptn: 'Universitas Indonesia',
    prodi: 'Kedokteran',
    passing: 690,
  },
  {
    label: 'Bagas',
    name: 'Bagas Saputra',
    username: 'bagas.saputra',
    email: 'bagas.saputra@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 1 Yogyakarta',
    ptn: 'Universitas Gadjah Mada',
    prodi: 'Teknik Sipil',
    passing: 620,
  },
  {
    label: 'Nadia',
    name: 'Nadia Permata',
    username: 'nadia.permata',
    email: 'nadia.permata@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: true,
    premiumDays: 12,
    school: 'SMA Negeri 5 Bandung',
    ptn: 'Institut Teknologi Bandung',
    prodi: 'Teknik Elektro',
    passing: 640,
  },
  {
    label: 'Fajar',
    name: 'Fajar Ramadhan',
    username: 'fajar.ramadhan',
    email: 'fajar.ramadhan@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 1 Malang',
    ptn: 'Universitas Indonesia',
    prodi: 'Psikologi',
    passing: 630,
  },
  {
    label: 'Salsabila',
    name: 'Salsabila Putri',
    username: 'salsabila.putri',
    email: 'salsabila.putri@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 2 Semarang',
    ptn: 'Universitas Gadjah Mada',
    prodi: 'Manajemen',
    passing: 610,
  },
  {
    label: 'Dewi',
    name: 'Dewi Lestari',
    username: 'dewi.lestari',
    email: 'dewi.lestari@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: true,
    premiumDays: 90,
    school: 'SMA Negeri 1 Denpasar',
    ptn: 'Universitas Indonesia',
    prodi: 'Kedokteran',
    passing: 690,
  },
  {
    label: 'Arif',
    name: 'Arif Hidayat',
    username: 'arif.hidayat',
    email: 'arif.hidayat@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 3 Jakarta',
    ptn: 'Institut Teknologi Bandung',
    prodi: 'Teknik Informatika',
    passing: 650,
  },
  {
    label: 'Putri',
    name: 'Putri Anggraini',
    username: 'putri.anggraini',
    email: 'putri.anggraini@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 1 Medan',
    ptn: 'Institut Pertanian Bogor',
    prodi: 'Kedokteran Hewan',
    passing: 620,
  },
  {
    label: 'Rizky',
    name: 'Rizky Pratama',
    username: 'rizky.pratama',
    email: 'rizky.pratama@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: true,
    premiumDays: 21,
    school: 'SMA Negeri 2 Surabaya',
    ptn: 'Institut Teknologi Bandung',
    prodi: 'Teknik Informatika',
    passing: 650,
  },
  {
    label: 'Melati',
    name: 'Melati Kusuma',
    username: 'melati.kusuma',
    email: 'melati.kusuma@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 4 Bandung',
    ptn: 'Universitas Gadjah Mada',
    prodi: 'Teknik Sipil',
    passing: 620,
  },
  {
    label: 'Yoga',
    name: 'Yoga Saputra',
    username: 'yoga.saputra',
    email: 'yoga.saputra@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: true,
    premiumDays: 60,
    school: 'SMA Negeri 1 Solo',
    ptn: 'Universitas Gadjah Mada',
    prodi: 'Manajemen',
    passing: 610,
  },
  {
    label: 'Citra',
    name: 'Citra Dewi',
    username: 'citra.dewi',
    email: 'citra.dewi@today.demo',
    password: 'demo1234',
    isAdmin: false,
    isPremium: false,
    school: 'SMA Negeri 2 Palembang',
    ptn: 'Institut Pertanian Bogor',
    prodi: 'Agribisnis',
    passing: 580,
  },
]

// Riwayat latihan untuk akun demo. Accuracy adalah target kasar per subtes;
// pola jawaban dibuat deterministik supaya statistik tetap variatif setiap seed.
const DEMO_ACTIVITY = [
  {
    email: 'premium@today.demo',
    attempts: [
      { tryout: 'utbk-1', daysAgo: 13, timeUsed: 2200, accuracy: { PU: 0.45, PM: 0.35, BIND: 0.55, BING: 0.45 } },
      { tryout: 'sub-pm', daysAgo: 12, timeUsed: 480, accuracy: { PM: 0.40 } },
      { tryout: 'sub-bind', daysAgo: 11, timeUsed: 420, accuracy: { BIND: 0.67 } },
      { tryout: 'utbk-2', daysAgo: 9, timeUsed: 1900, accuracy: { PU: 0.65, PM: 0.55, BIND: 0.75, BING: 0.60 } },
      { tryout: 'sub-pu', daysAgo: 8, timeUsed: 520, accuracy: { PU: 0.72 } },
      { tryout: 'sub-bing', daysAgo: 7, timeUsed: 470, accuracy: { BING: 0.50 } },
      { tryout: 'utbk-3', daysAgo: 6, timeUsed: 2100, accuracy: { PU: 0.78, PM: 0.68, BIND: 0.84, BING: 0.74 } },
      { tryout: 'sub-pm', daysAgo: 4, timeUsed: 450, accuracy: { PM: 0.67 } },
      { tryout: 'utbk-1', daysAgo: 3, timeUsed: 1800, accuracy: { PU: 0.82, PM: 0.76, BIND: 0.80, BING: 0.82 } },
      { tryout: 'sub-bind', daysAgo: 2, timeUsed: 380, accuracy: { BIND: 0.67 } },
      { tryout: 'utbk-2', daysAgo: 1, timeUsed: 1700, accuracy: { PU: 0.92, PM: 0.84, BIND: 0.85, BING: 0.88 } },
      { tryout: 'utbk-3', daysAgo: 0, timeUsed: 1600, accuracy: { PU: 0.96, PM: 0.92, BIND: 0.75, BING: 0.94 } },
    ],
  },
  {
    email: 'siswa@today.demo',
    attempts: [
      { tryout: 'sub-pm', daysAgo: 10, timeUsed: 700, accuracy: { PM: 0.35 } },
      { tryout: 'utbk-1', daysAgo: 5, timeUsed: 2300, accuracy: { PU: 0.50, PM: 0.33, BIND: 0.55, BING: 0.45 } },
      { tryout: 'sub-bind', daysAgo: 1, timeUsed: 650, accuracy: { BIND: 0.60 } },
    ],
  },
  {
    email: 'johndoe@gmail.com',
    attempts: [
      { tryout: 'utbk-2', daysAgo: 12, timeUsed: 2000, accuracy: { PU: 0.70, PM: 0.62, BIND: 0.68, BING: 0.58 } },
      { tryout: 'sub-pu', daysAgo: 8, timeUsed: 600, accuracy: { PU: 0.85 } },
      { tryout: 'utbk-3', daysAgo: 3, timeUsed: 1800, accuracy: { PU: 0.64, PM: 0.72, BIND: 0.70, BING: 0.66 } },
      { tryout: 'sub-bing', daysAgo: 0, timeUsed: 550, accuracy: { BING: 0.70 } },
    ],
  },
]

// Riwayat pembelian paket premium untuk mengisi tabel admin dan halaman
// profil pengguna demo. Kombinasi status paid/pending/failed sengaja dibuat
// bervariasi supaya semua kondisi bisa dicoba.
const DEMO_PAYMENTS = [
  {
    email: 'premium@today.demo',
    orderRef: 'DEMO-PAY-001',
    amount: 40000,
    method: 'QRIS (WhatsApp)',
    provider: 'manual',
    status: 'paid',
    daysAgo: 32,
    paidDaysAgo: 32,
    adminNote: 'Pembayaran QRIS terverifikasi.',
  },
  {
    email: 'premium@today.demo',
    orderRef: 'DEMO-PAY-002',
    amount: 40000,
    method: 'QRIS',
    provider: 'midtrans',
    status: 'paid',
    daysAgo: 3,
    paidDaysAgo: 3,
    adminNote: null,
  },
  {
    email: 'rina.putri@today.demo',
    orderRef: 'DEMO-PAY-003',
    amount: 40000,
    method: 'QRIS (WhatsApp)',
    provider: 'manual',
    status: 'paid',
    daysAgo: 10,
    paidDaysAgo: 10,
    adminNote: 'Pembayaran QRIS terverifikasi.',
  },
  {
    email: 'bagas.saputra@today.demo',
    orderRef: 'DEMO-PAY-004',
    amount: 40000,
    method: 'QRIS (WhatsApp)',
    provider: 'manual',
    status: 'pending',
    daysAgo: 1,
    paidDaysAgo: null,
    adminNote: null,
  },
  {
    email: 'nadia.permata@today.demo',
    orderRef: 'DEMO-PAY-005',
    amount: 40000,
    method: 'GoPay',
    provider: 'midtrans',
    status: 'paid',
    daysAgo: 18,
    paidDaysAgo: 18,
    adminNote: null,
  },
  {
    email: 'fajar.ramadhan@today.demo',
    orderRef: 'DEMO-PAY-006',
    amount: 40000,
    method: 'QRIS (WhatsApp)',
    provider: 'manual',
    status: 'failed',
    daysAgo: 5,
    paidDaysAgo: null,
    adminNote: 'Bukti pembayaran tidak ditemukan.',
  },
  {
    email: 'dewi.lestari@today.demo',
    orderRef: 'DEMO-PAY-007',
    amount: 40000,
    method: 'QRIS (WhatsApp)',
    provider: 'manual',
    status: 'paid',
    daysAgo: 3,
    paidDaysAgo: 3,
    adminNote: 'Pembayaran QRIS terverifikasi.',
  },
  {
    email: 'arif.hidayat@today.demo',
    orderRef: 'DEMO-PAY-008',
    amount: 40000,
    method: 'QRIS (WhatsApp)',
    provider: 'manual',
    status: 'pending',
    daysAgo: 0.25,
    paidDaysAgo: null,
    adminNote: null,
  },
  {
    email: 'rizky.pratama@today.demo',
    orderRef: 'DEMO-PAY-009',
    amount: 40000,
    method: 'Virtual Account',
    provider: 'midtrans',
    status: 'paid',
    daysAgo: 25,
    paidDaysAgo: 25,
    adminNote: null,
  },
  {
    email: 'yoga.saputra@today.demo',
    orderRef: 'DEMO-PAY-010',
    amount: 40000,
    method: 'QRIS (WhatsApp)',
    provider: 'manual',
    status: 'paid',
    daysAgo: 15,
    paidDaysAgo: 15,
    adminNote: 'Pembayaran QRIS terverifikasi.',
  },
  {
    email: 'citra.dewi@today.demo',
    orderRef: 'DEMO-PAY-011',
    amount: 40000,
    method: 'Kartu Kredit/Debit',
    provider: 'midtrans',
    status: 'failed',
    daysAgo: 7,
    paidDaysAgo: null,
    adminNote: null,
  },
  {
    email: 'siswa@today.demo',
    orderRef: 'DEMO-PAY-012',
    amount: 40000,
    method: 'QRIS',
    provider: 'midtrans',
    status: 'failed',
    daysAgo: 2,
    paidDaysAgo: null,
    adminNote: null,
  },
]

function questionsForTryout(t) {
  if (t.subtest) return QUESTIONS.filter(q => q.subtest === t.subtest)
  return QUESTIONS // tryout tipe 'utbk' memakai semua soal (demo)
}

function wrongAnswer(question, seed) {
  if (question.choices) {
    const total = question.choices.length
    let index = (Number(question.answer) + 1 + (seed % Math.max(total - 1, 1))) % total
    if (String(index) === String(question.answer)) index = (index + 1) % total
    return String(index)
  }
  const numeric = Number(question.answer)
  if (Number.isFinite(numeric)) return String(numeric + 1 + (seed % 3))
  if (String(question.answer).toLowerCase() === 'kamis') return 'senin'
  return 'tidak tahu'
}

function buildSeedAttempt(spec, seedIndex) {
  const tryout = TRYOUTS.find(t => t.id === spec.tryout)
  if (!tryout) throw new Error(`Tryout demo tidak ditemukan: ${spec.tryout}`)

  const questions = questionsForTryout(tryout)
  const answers = {}
  const counters = {}
  let correct = 0

  questions.forEach((q, questionIndex) => {
    const subIndex = counters[q.subtest] || 0
    counters[q.subtest] = subIndex + 1

    const accuracy = spec.accuracy[q.subtest] ?? 0.6
    const threshold = Math.floor(accuracy * 10)
    const isCorrect = ((subIndex * 7 + seedIndex * 3 + questionIndex) % 10) < threshold

    if (isCorrect) {
      answers[q.id] = q.answer
      correct += 1
    } else {
      answers[q.id] = wrongAnswer(q, seedIndex + questionIndex)
    }
  })

  const total = questions.length
  const score = Math.round(200 + (correct / total) * 800)
  const createdAt = new Date(Date.now() - spec.daysAgo * 24 * 60 * 60 * 1000 - (seedIndex % 5) * 60 * 60 * 1000)

  return {
    tryoutId: tryout.id,
    answers,
    score,
    correct,
    total,
    timeUsed: Math.min(spec.timeUsed, tryout.duration),
    createdAt,
  }
}

async function seedDemoActivity() {
  const emails = DEMO_ACTIVITY.map(group => group.email)
  const usersResult = await pool.query(
    'SELECT id, email FROM users WHERE email = ANY($1)',
    [emails]
  )
  const usersByEmail = new Map(usersResult.rows.map(row => [row.email, row]))
  const userIds = usersResult.rows.map(row => row.id)

  // Riwayat akun demo di-reset supaya seed idempotent. Akun lain tidak disentuh.
  if (userIds.length > 0) {
    await pool.query('DELETE FROM attempts WHERE user_id = ANY($1::int[])', [userIds])
  }

  let seedIndex = 0
  let inserted = 0
  for (const group of DEMO_ACTIVITY) {
    const user = usersByEmail.get(group.email)
    if (!user) continue

    for (const spec of group.attempts) {
      const attempt = buildSeedAttempt(spec, seedIndex)
      await pool.query(
        `INSERT INTO attempts
           (user_id, tryout_id, answers, score, correct_count, total_count, time_used_seconds, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          user.id,
          attempt.tryoutId,
          JSON.stringify(attempt.answers),
          attempt.score,
          attempt.correct,
          attempt.total,
          attempt.timeUsed,
          attempt.createdAt,
        ]
      )
      seedIndex += 1
      inserted += 1
    }
  }

  return inserted
}

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

async function seedDemoPayments() {
  const emails = [...new Set(DEMO_PAYMENTS.map(payment => payment.email))]
  const usersResult = await pool.query(
    'SELECT id, email FROM users WHERE email = ANY($1)',
    [emails]
  )
  const usersByEmail = new Map(usersResult.rows.map(row => [row.email, row]))

  let count = 0
  for (const payment of DEMO_PAYMENTS) {
    const user = usersByEmail.get(payment.email)
    if (!user) continue

    const createdAt = daysAgo(payment.daysAgo)
    const paidAt = payment.status === 'paid'
      ? daysAgo(payment.paidDaysAgo ?? payment.daysAgo)
      : null

    const existing = await pool.query(
      'SELECT id FROM payments WHERE provider_ref = $1',
      [payment.orderRef]
    )

    if (existing.rowCount > 0) {
      await pool.query(
        `UPDATE payments
            SET user_id = $1, amount = $2, method = $3, status = $4, provider = $5,
                created_at = $6, paid_at = $7, admin_note = $8
          WHERE provider_ref = $9`,
        [
          user.id,
          payment.amount,
          payment.method,
          payment.status,
          payment.provider,
          createdAt,
          paidAt,
          payment.adminNote,
          payment.orderRef,
        ]
      )
    } else {
      await pool.query(
        `INSERT INTO payments
           (user_id, amount, method, status, provider, provider_ref, created_at, paid_at, admin_note)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          user.id,
          payment.amount,
          payment.method,
          payment.status,
          payment.provider,
          payment.orderRef,
          createdAt,
          paidAt,
          payment.adminNote,
        ]
      )
    }
    count += 1
  }

  return count
}

async function seedDemoAccounts() {
  for (const account of DEMO_ACCOUNTS) {
    const hash = await bcrypt.hash(account.password, 10)
    const premiumUntil = account.isPremium
      ? new Date(Date.now() + (account.premiumDays ?? 30) * 24 * 60 * 60 * 1000)
      : null
    await pool.query(
      `INSERT INTO users
         (name, username, email, password_hash, is_premium, premium_until, is_admin, school, ptn, prodi, passing_grade)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (email) DO UPDATE SET
         name = EXCLUDED.name,
         username = EXCLUDED.username,
         password_hash = EXCLUDED.password_hash,
         is_premium = EXCLUDED.is_premium,
         premium_until = EXCLUDED.premium_until,
         is_admin = EXCLUDED.is_admin,
         school = EXCLUDED.school,
         ptn = EXCLUDED.ptn,
         prodi = EXCLUDED.prodi,
         passing_grade = EXCLUDED.passing_grade`,
      [
        account.name,
        account.username,
        account.email,
        hash,
        account.isPremium,
        premiumUntil,
        account.isAdmin,
        account.school,
        account.ptn,
        account.prodi,
        account.passing,
      ]
    )
  }

  const legacy = await pool.query("SELECT id FROM users WHERE email = 'johndoe@gmail.com'")
  if (legacy.rowCount > 0) {
    await pool.query(
      `UPDATE users SET username = 'johndoe'
        WHERE id = $1
          AND NOT EXISTS (SELECT 1 FROM users WHERE LOWER(username) = 'johndoe' AND id <> $1)`,
      [legacy.rows[0].id]
    )
  }

  return DEMO_ACCOUNTS.length
}

async function seed() {
  for (const [code, name] of SUBTESTS) {
    await pool.query(
      'INSERT INTO subtests (code, name) VALUES ($1, $2) ON CONFLICT (code) DO NOTHING',
      [code, name]
    )
  }

  for (const q of QUESTIONS) {
    await pool.query(
      `INSERT INTO questions (id, subtest_code, stem, choices, answer, explain, question_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         subtest_code = EXCLUDED.subtest_code,
         stem = EXCLUDED.stem,
         choices = EXCLUDED.choices,
         answer = EXCLUDED.answer,
         explain = EXCLUDED.explain,
         question_type = EXCLUDED.question_type`,
      [
        q.id,
        q.subtest,
        q.stem,
        q.choices ? JSON.stringify(q.choices) : null,
        q.answer,
        q.explain,
        q.choices ? (Array.isArray(q.answer) ? 'multiple' : 'single') : 'short',
      ]
    )
  }

  for (const t of TRYOUTS) {
    await pool.query(
      `INSERT INTO tryouts (id, title, type, subtest_code, is_premium, duration_seconds, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         title = EXCLUDED.title,
         type = EXCLUDED.type,
         subtest_code = EXCLUDED.subtest_code,
         is_premium = EXCLUDED.is_premium,
         duration_seconds = EXCLUDED.duration_seconds,
         description = EXCLUDED.description`,
      [t.id, t.title, t.type, t.subtest, Boolean(t.premium), t.duration, t.desc]
    )
    await pool.query('DELETE FROM tryout_questions WHERE tryout_id = $1', [t.id])
    const qs = questionsForTryout(t)
    for (let i = 0; i < qs.length; i += 1) {
      await pool.query(
        `INSERT INTO tryout_questions (tryout_id, question_id, position)
         VALUES ($1, $2, $3)`,
        [t.id, qs[i].id, i]
      )
    }
  }

  // Akun demo untuk presentasi. Jangan dibuat di produksi karena password-nya
  // publik. Untuk mengisi akun + pembayaran demo tanpa mereset tryout, jalankan
  // `npm run seed:users` dari folder server.
  const shouldSeedDemo = process.env.SEED_DEMO_ACCOUNTS === 'true'
    || (process.env.NODE_ENV !== 'production' && process.env.SKIP_DEMO_USER !== 'true')
  if (!shouldSeedDemo) {
    console.log('Akun demo dilewati (produksi / SKIP_DEMO_USER=true).')
    console.log('Seed selesai.')
    return
  }

  const accountCount = await seedDemoAccounts()

  const activityCount = await seedDemoActivity()
  const paymentCount = await seedDemoPayments()

  console.log(`Akun demo siap: ${accountCount} akun.`)
  for (const account of DEMO_ACCOUNTS) {
    console.log(`  ${account.label.padEnd(8)}: @${account.username} | ${account.email} / ${account.password}`)
  }
  console.log(`Riwayat demo: ${activityCount} attempt tersimpan untuk akun premium/siswa/johndoe.`)
  console.log(`Pembayaran demo: ${paymentCount} transaksi (paid/pending/failed).`)

  console.log('Seed selesai.')
}

export { seed, seedDemoAccounts, seedDemoPayments, DEMO_ACCOUNTS, DEMO_PAYMENTS }

// Jalankan sebagai script (`npm run seed`), bukan saat di-import server.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seed()
    .catch(err => {
      console.error(err)
      process.exitCode = 1
    })
    .finally(() => pool.end())
}
