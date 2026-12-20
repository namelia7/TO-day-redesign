import { Router } from 'express'
import { pool } from '../db/index.js'
import { requireAdmin } from '../middleware/admin.js'
import { grantPremium } from '../lib/premium.js'
import { normalizeQuestionInput, parseQuestionChoices, resolveQuestionType } from '../lib/questions.js'

const router = Router()

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next)

router.use(requireAdmin)

function cleanNote(note) {
  return typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null
}

// Daftar transaksi untuk halaman admin. Default: yang masih pending.
router.get('/payments', asyncHandler(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : 'pending'
  if (!['pending', 'paid', 'failed'].includes(status)) {
    return res.status(400).json({ error: 'Status tidak valid.' })
  }

  const result = await pool.query(`
    SELECT p.id, p.provider_ref AS order_id, p.amount, p.method, p.provider,
           p.status, p.admin_note, p.created_at, p.paid_at,
           u.name, u.username, u.email
      FROM payments p
      JOIN users u ON u.id = p.user_id
      WHERE p.status = $1
      ORDER BY p.created_at ASC
      LIMIT 200
  `, [status])

  res.json({ payments: result.rows })
}))

router.post('/payments/:id/approve', asyncHandler(async (req, res) => {
  const note = cleanNote(req.body?.note)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const result = await client.query(
      'SELECT id, user_id, status, provider FROM payments WHERE id = $1 FOR UPDATE',
      [req.params.id]
    )
    const payment = result.rows[0]
    if (!payment) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Transaksi tidak ditemukan.' })
    }
    if (payment.provider !== 'manual') {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Hanya pembayaran manual yang bisa disetujui di sini.' })
    }
    if (payment.status === 'paid') {
      await client.query('COMMIT')
      return res.json({ ok: true, alreadyPaid: true })
    }
    if (payment.status !== 'pending') {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'Transaksi ini sudah tidak berstatus pending.' })
    }

    await client.query(
      `UPDATE payments SET status = 'paid', paid_at = NOW(), admin_note = $1 WHERE id = $2`,
      [note, payment.id]
    )
    const premium = await grantPremium(client, payment.user_id)

    await client.query('COMMIT')
    res.json({ ok: true, ...premium })
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}))

router.post('/payments/:id/reject', asyncHandler(async (req, res) => {
  const note = cleanNote(req.body?.note)
  const result = await pool.query(
    `UPDATE payments SET status = 'failed', admin_note = $1
      WHERE id = $2 AND provider = 'manual' AND status = 'pending'
      RETURNING id`,
    [note, req.params.id]
  )
  if (result.rowCount === 0) {
    return res.status(409).json({ error: 'Transaksi tidak ditemukan atau sudah diproses.' })
  }
  res.json({ ok: true })
}))

function rowToQuestion(row) {
  return {
    id: row.id,
    subtest_code: row.subtest_code,
    stem: row.stem,
    choices: parseQuestionChoices(row.choices),
    answer: row.answer,
    explain: row.explain,
    image_url: row.image_url || null,
    imageUrl: row.image_url || null,
    question_type: row.question_type,
    type: resolveQuestionType(row),
  }
}

function newQuestionId() {
  return `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function rowToAdminTryout(row) {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    subtest: row.subtest_code || null,
    premium: !!row.is_premium,
    duration: row.duration_seconds,
    desc: row.description || '',
    question_count: row.question_count ?? 0,
  }
}

function normalizeTryoutInput(body) {
  const title = typeof body?.title === 'string' ? body.title.trim() : ''
  const type = typeof body?.type === 'string' ? body.type.trim().toLowerCase() : ''
  const desc = typeof body?.desc === 'string' ? body.desc.trim() : ''
  const premium = body?.premium === true || body?.premium === 'true' || body?.premium === 1
  const duration = Number(body?.durationSeconds)

  if (!title) return { error: 'Judul tryout wajib diisi.' }
  if (title.length > 150) return { error: 'Judul tryout maksimal 150 karakter.' }
  if (!['utbk', 'subtest'].includes(type)) return { error: 'Tipe tryout tidak valid.' }
  if (desc.length > 500) return { error: 'Deskripsi maksimal 500 karakter.' }
  if (!Number.isInteger(duration) || duration < 60 || duration > 6 * 60 * 60) {
    return { error: 'Durasi harus antara 1 dan 360 menit.' }
  }

  let subtest = typeof body?.subtest === 'string' ? body.subtest.trim().toUpperCase() : ''
  if (type === 'subtest' && !subtest) {
    return { error: 'Subtes wajib dipilih untuk kuis per subtes.' }
  }
  if (type === 'utbk') subtest = ''

  return { data: { title, type, desc, premium, duration, subtest: subtest || null } }
}

// Daftar tryout untuk halaman admin.
router.get('/tryouts', asyncHandler(async (req, res) => {
  const result = await pool.query(`
    SELECT t.id, t.title, t.type, t.subtest_code, t.is_premium,
           t.duration_seconds, t.description, COUNT(tq.question_id)::int AS question_count
      FROM tryouts t
      LEFT JOIN tryout_questions tq ON tq.tryout_id = t.id
     GROUP BY t.id
     ORDER BY t.type, t.id
  `)
  res.json({ tryouts: result.rows.map(rowToAdminTryout) })
}))

// Buat tryout baru (masih kosong; soal ditambahkan setelahnya).
router.post('/tryouts', asyncHandler(async (req, res) => {
  const parsed = normalizeTryoutInput(req.body)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  const { data } = parsed

  if (data.subtest) {
    const subtestResult = await pool.query('SELECT code FROM subtests WHERE code = $1', [data.subtest])
    if (subtestResult.rowCount === 0) {
      return res.status(400).json({ error: 'Subtes tidak ditemukan.' })
    }
  }

  const id = `to-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const result = await pool.query(`
    INSERT INTO tryouts (id, title, type, subtest_code, is_premium, duration_seconds, description)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING id, title, type, subtest_code, is_premium, duration_seconds, description
  `, [id, data.title, data.type, data.subtest, data.premium, data.duration, data.desc || null])

  res.status(201).json({
    tryout: { ...rowToAdminTryout(result.rows[0]), question_count: 0 },
  })
}))

// Daftar soal milik satu tryout (urut sesuai posisi di tryout).
router.get('/tryouts/:id/questions', asyncHandler(async (req, res) => {
  const tryoutResult = await pool.query('SELECT * FROM tryouts WHERE id = $1', [req.params.id])
  const tryoutRow = tryoutResult.rows[0]
  if (!tryoutRow) return res.status(404).json({ error: 'Tryout tidak ditemukan.' })

  const subtest = typeof req.query.subtest === 'string' ? req.query.subtest.trim().toUpperCase() : ''
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : ''

  const params = [req.params.id]
  const conditions = ['tq.tryout_id = $1']
  if (subtest) {
    params.push(subtest)
    conditions.push(`q.subtest_code = $${params.length}`)
  }
  if (search) {
    params.push(`%${search}%`)
    conditions.push(`q.stem ILIKE $${params.length}`)
  }

  const result = await pool.query(`
    SELECT q.id, q.subtest_code, q.stem, q.choices, q.answer, q.explain,
           q.image_url, q.question_type, tq.position,
           (SELECT COUNT(*)::int FROM tryout_questions x WHERE x.question_id = q.id) AS tryout_count
      FROM tryout_questions tq
      JOIN questions q ON q.id = tq.question_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY tq.position ASC
  `, params)

  const countResult = await pool.query(
    'SELECT COUNT(*)::int AS count FROM tryout_questions WHERE tryout_id = $1',
    [req.params.id]
  )

  res.json({
    tryout: { ...rowToAdminTryout(tryoutRow), question_count: countResult.rows[0].count },
    questions: result.rows.map(q => ({
      ...rowToQuestion(q),
      position: q.position,
      tryout_count: q.tryout_count,
    })),
  })
}))

// Daftar soal untuk editor admin, lengkap dengan jumlah tryout yang memakainya.
router.get('/questions', asyncHandler(async (req, res) => {
  const subtest = typeof req.query.subtest === 'string' ? req.query.subtest.trim().toUpperCase() : ''
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : ''

  const params = []
  const conditions = []
  if (subtest) {
    params.push(subtest)
    conditions.push(`q.subtest_code = $${params.length}`)
  }
  if (search) {
    params.push(`%${search}%`)
    conditions.push(`q.stem ILIKE $${params.length}`)
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const result = await pool.query(`
    SELECT q.id, q.subtest_code, q.stem, q.choices, q.answer, q.explain,
           q.image_url, q.question_type,
           COUNT(tq.tryout_id)::int AS tryout_count
      FROM questions q
      LEFT JOIN tryout_questions tq ON tq.question_id = q.id
      ${where}
     GROUP BY q.id
     ORDER BY q.subtest_code, q.id
     LIMIT 500
  `, params)

  const questions = result.rows.map(q => ({ ...rowToQuestion(q), tryout_count: q.tryout_count }))
  res.json({ questions })
}))

// Tambah soal baru; opsional langsung dimasukkan ke urutan akhir sebuah tryout.
router.post('/questions', asyncHandler(async (req, res) => {
  const parsed = normalizeQuestionInput(req.body)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  const { data } = parsed

  const subtestResult = await pool.query('SELECT code FROM subtests WHERE code = $1', [data.subtest])
  if (subtestResult.rowCount === 0) {
    return res.status(400).json({ error: 'Subtes tidak ditemukan.' })
  }

  const tryoutId = typeof req.body?.tryoutId === 'string' ? req.body.tryoutId.trim() : ''
  if (tryoutId) {
    const tryoutResult = await pool.query('SELECT id FROM tryouts WHERE id = $1', [tryoutId])
    if (tryoutResult.rowCount === 0) {
      return res.status(400).json({ error: 'Tryout tidak ditemukan.' })
    }
  }

  const id = newQuestionId()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const inserted = await client.query(`
      INSERT INTO questions (id, subtest_code, stem, choices, answer, explain, image_url, question_type)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, subtest_code, stem, choices, answer, explain, image_url, question_type
    `, [
      id,
      data.subtest,
      data.stem,
      data.choices ? JSON.stringify(data.choices) : null,
      data.answer,
      data.explain,
      data.imageUrl,
      data.type,
    ])

    let tryoutCount = 0
    if (tryoutId) {
      const posResult = await client.query(
        'SELECT COALESCE(MAX(position) + 1, 0)::int AS position FROM tryout_questions WHERE tryout_id = $1',
        [tryoutId]
      )
      await client.query(
        'INSERT INTO tryout_questions (tryout_id, question_id, position) VALUES ($1, $2, $3)',
        [tryoutId, id, posResult.rows[0].position]
      )
      tryoutCount = 1
    }

    await client.query('COMMIT')
    res.status(201).json({
      question: { ...rowToQuestion(inserted.rows[0]), tryout_count: tryoutCount },
      tryoutId: tryoutId || null,
    })
  } catch (err) {
    await client.query('ROLLBACK')
    throw err
  } finally {
    client.release()
  }
}))

router.put('/questions/:id', asyncHandler(async (req, res) => {
  const parsed = normalizeQuestionInput(req.body)
  if (parsed.error) return res.status(400).json({ error: parsed.error })
  const { data } = parsed

  const subtestResult = await pool.query('SELECT code FROM subtests WHERE code = $1', [data.subtest])
  if (subtestResult.rowCount === 0) {
    return res.status(400).json({ error: 'Subtes tidak ditemukan.' })
  }

  const result = await pool.query(`
    UPDATE questions
       SET subtest_code = $1, stem = $2, choices = $3, answer = $4, explain = $5,
           image_url = $6, question_type = $7
     WHERE id = $8
     RETURNING id, subtest_code, stem, choices, answer, explain, image_url, question_type
  `, [
    data.subtest,
    data.stem,
    data.choices ? JSON.stringify(data.choices) : null,
    data.answer,
    data.explain,
    data.imageUrl,
    data.type,
    req.params.id,
  ])

  if (result.rowCount === 0) {
    return res.status(404).json({ error: 'Soal tidak ditemukan.' })
  }
  res.json({ question: rowToQuestion(result.rows[0]) })
}))

// Laporan soal dari siswa untuk ditinjau admin.
router.get('/reports', asyncHandler(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : 'all'
  const where = status === 'open'
    ? 'WHERE r.resolved_at IS NULL'
    : status === 'resolved'
      ? 'WHERE r.resolved_at IS NOT NULL'
      : ''

  const result = await pool.query(`
    SELECT r.id, r.question_id, r.reason, r.created_at, r.resolved_at,
           q.stem, q.subtest_code, q.image_url, q.question_type, q.choices,
           u.id AS user_id, u.name, u.username, u.email
      FROM question_reports r
      JOIN questions q ON q.id = r.question_id
      JOIN users u ON u.id = r.user_id
      ${where}
     ORDER BY (r.resolved_at IS NOT NULL) ASC, r.created_at DESC
     LIMIT 300
  `)

  res.json({
    reports: result.rows.map(row => ({
      id: row.id,
      questionId: row.question_id,
      reason: row.reason,
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
      question: {
        id: row.question_id,
        stem: row.stem,
        subtest: row.subtest_code,
        type: resolveQuestionType(row),
        imageUrl: row.image_url || null,
      },
      user: {
        id: row.user_id,
        name: row.name,
        username: row.username,
        email: row.email,
      },
    })),
  })
}))

router.patch('/reports/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID laporan tidak valid.' })
  }
  const resolved = req.body?.resolved !== false
  const result = await pool.query(`
    UPDATE question_reports
       SET resolved_at = CASE WHEN $1 THEN NOW() ELSE NULL END
     WHERE id = $2
     RETURNING id, resolved_at
  `, [resolved, id])
  if (result.rowCount === 0) {
    return res.status(404).json({ error: 'Laporan tidak ditemukan.' })
  }
  res.json({ ok: true, id: result.rows[0].id, resolvedAt: result.rows[0].resolved_at })
}))

// Daftar seluruh pengguna beserta status gratis/premium untuk admin.
router.get('/users', asyncHandler(async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : 'all'
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : ''

  const params = []
  const conditions = []
  if (status === 'premium') {
    conditions.push('u.is_premium = TRUE')
  } else if (status === 'free') {
    conditions.push('u.is_premium = FALSE')
  }
  if (search) {
    params.push(`%${search}%`)
    const index = params.length
    conditions.push(`(u.name ILIKE $${index} OR u.username ILIKE $${index} OR u.email ILIKE $${index})`)
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''

  const result = await pool.query(`
    SELECT u.id, u.name, u.username, u.email, u.is_premium, u.premium_until,
           u.is_admin, u.school, u.ptn, u.prodi, u.passing_grade, u.created_at
      FROM users u
      ${where}
     ORDER BY u.is_premium DESC, u.created_at DESC, u.id DESC
     LIMIT 500
  `, params)

  res.json({
    users: result.rows.map(row => ({
      id: row.id,
      name: row.name,
      username: row.username,
      email: row.email,
      isPremium: !!row.is_premium,
      premiumUntil: row.premium_until,
      isAdmin: !!row.is_admin,
      school: row.school,
      ptn: row.ptn,
      prodi: row.prodi,
      passingGrade: row.passing_grade,
      createdAt: row.created_at,
    })),
  })
}))

// Ringkasan analytics untuk dashboard admin.
router.get('/analytics', asyncHandler(async (req, res) => {
  const [summaryResult, dailyResult, topTryoutsResult, recentPaymentsResult, recentUsersResult] = await Promise.all([
    pool.query(`
      SELECT
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM users WHERE is_admin = FALSE) AS students,
        (SELECT COUNT(*)::int FROM users WHERE is_premium = TRUE AND is_admin = FALSE) AS premium_users,
        (SELECT COUNT(*)::int FROM users WHERE is_premium = FALSE AND is_admin = FALSE) AS free_users,
        (SELECT COUNT(DISTINCT user_id)::int FROM attempts WHERE created_at >= NOW() - INTERVAL '7 days') AS active_users_7d,
        (SELECT COUNT(*)::int FROM attempts) AS attempts,
        (SELECT COUNT(*)::int FROM tryouts) AS tryouts,
        (SELECT COUNT(*)::int FROM questions) AS questions,
        (SELECT COUNT(*)::int FROM question_reports WHERE resolved_at IS NULL) AS open_reports,
        (SELECT COUNT(*)::int FROM question_reports WHERE resolved_at IS NOT NULL) AS resolved_reports,
        (SELECT COALESCE(SUM(amount), 0)::int FROM payments WHERE status = 'paid') AS revenue,
        (SELECT COALESCE(SUM(amount), 0)::int FROM payments WHERE status = 'paid' AND paid_at >= NOW() - INTERVAL '30 days') AS revenue_30d,
        (SELECT COUNT(*)::int FROM payments WHERE status = 'pending') AS pending_payments,
        (SELECT COUNT(*)::int FROM payments WHERE status = 'failed') AS failed_payments,
        (SELECT COALESCE(ROUND(AVG(score)), 0)::int FROM attempts) AS avg_score
    `),
    pool.query(`
      WITH days AS (
        SELECT generate_series(CURRENT_DATE - INTERVAL '13 days', CURRENT_DATE, INTERVAL '1 day')::date AS day
      )
      SELECT to_char(d.day, 'YYYY-MM-DD') AS date,
             (SELECT COUNT(*)::int FROM users u WHERE u.created_at::date = d.day) AS users,
             (SELECT COUNT(*)::int FROM attempts a WHERE a.created_at::date = d.day) AS attempts,
             (SELECT COALESCE(SUM(p.amount), 0)::int
                FROM payments p
               WHERE p.status = 'paid' AND p.paid_at::date = d.day) AS revenue
        FROM days d
       ORDER BY d.day ASC
    `),
    pool.query(`
      SELECT t.id, t.title, t.type, t.subtest_code,
             COUNT(a.id)::int AS attempts,
             COALESCE(ROUND(AVG(a.score)), 0)::int AS avg_score
        FROM tryouts t
        LEFT JOIN attempts a ON a.tryout_id = t.id
       GROUP BY t.id, t.title, t.type, t.subtest_code
       ORDER BY attempts DESC, t.title ASC
       LIMIT 5
    `),
    pool.query(`
      SELECT p.id, p.provider_ref, p.amount, p.method, p.provider, p.status,
             p.created_at, p.paid_at, u.name, u.username, u.email
        FROM payments p
        JOIN users u ON u.id = p.user_id
       ORDER BY p.created_at DESC
       LIMIT 5
    `),
    pool.query(`
      SELECT id, name, username, email, is_premium, premium_until, created_at
        FROM users
       ORDER BY created_at DESC, id DESC
       LIMIT 5
    `),
  ])

  const summary = summaryResult.rows[0]
  const premiumRate = summary.students
    ? Math.round((summary.premium_users / summary.students) * 100)
    : 0

  res.json({
    summary: {
      users: summary.users,
      students: summary.students,
      premiumUsers: summary.premium_users,
      freeUsers: summary.free_users,
      premiumRate,
      activeUsers7d: summary.active_users_7d,
      attempts: summary.attempts,
      tryouts: summary.tryouts,
      questions: summary.questions,
      openReports: summary.open_reports,
      resolvedReports: summary.resolved_reports,
      revenue: summary.revenue,
      revenue30d: summary.revenue_30d,
      pendingPayments: summary.pending_payments,
      failedPayments: summary.failed_payments,
      avgScore: summary.avg_score,
    },
    daily: dailyResult.rows,
    topTryouts: topTryoutsResult.rows.map(row => ({
      id: row.id,
      title: row.title,
      type: row.type,
      subtest: row.subtest_code || null,
      attempts: row.attempts,
      avgScore: row.avg_score,
    })),
    recentPayments: recentPaymentsResult.rows.map(row => ({
      id: row.id,
      orderId: row.provider_ref,
      amount: row.amount,
      method: row.method,
      provider: row.provider,
      status: row.status,
      createdAt: row.created_at,
      paidAt: row.paid_at,
      user: {
        name: row.name,
        username: row.username,
        email: row.email,
      },
    })),
    recentUsers: recentUsersResult.rows.map(row => ({
      id: row.id,
      name: row.name,
      username: row.username,
      email: row.email,
      isPremium: !!row.is_premium,
      premiumUntil: row.premium_until,
      createdAt: row.created_at,
    })),
  })
}))

export default router
