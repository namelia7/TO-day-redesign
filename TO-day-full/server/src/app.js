import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import authRoutes from './routes/auth.js'
import tryoutRoutes from './routes/tryouts.js'
import attemptRoutes from './routes/attempts.js'
import leaderboardRoutes from './routes/leaderboard.js'
import statsRoutes from './routes/stats.js'
import paymentRoutes from './routes/payments.js'
import adminRoutes from './routes/admin.js'

const app = express()
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const distDir = path.resolve(__dirname, '../../dist')
const indexHtml = path.join(distDir, 'index.html')
const hasFrontendBuild = fs.existsSync(indexHtml)
// Bisa berisi beberapa origin dipisah koma, mis.
// "https://to-day.vercel.app,https://*.vercel.app". Kosong = izinkan semua.
const FRONTEND_ORIGINS = (process.env.FRONTEND_URL || '')
  .split(',')
  .map(value => value.trim().replace(/\/$/, ''))
  .filter(Boolean)

function isOriginAllowed(origin) {
  if (!origin) return true
  return FRONTEND_ORIGINS.some((pattern) => {
    if (pattern === '*') return true
    if (!pattern.includes('*')) return origin === pattern
    const regex = pattern.replace(/\./g, '\\.').replace(/\*/g, '.*')
    return new RegExp(`^${regex}$`).test(origin)
  })
}

app.set('trust proxy', 1)
app.use(cors(FRONTEND_ORIGINS.length
  ? { origin: (origin, callback) => callback(null, isOriginAllowed(origin)) }
  : {}))
// Batas dinaikkan agar unggahan gambar soal (data URL base64) muat.
app.use(express.json({ limit: '8mb' }))

app.get('/api/health', (req, res) => res.json({ ok: true, name: 'TO-Day API' }))

app.use('/api/auth', authRoutes)
app.use('/api/tryouts', tryoutRoutes)
app.use('/api/attempts', attemptRoutes)
app.use('/api/leaderboard', leaderboardRoutes)
app.use('/api/stats', statsRoutes)
app.use('/api/payments', paymentRoutes)
app.use('/api/admin', adminRoutes)

app.use('/api', (req, res) => res.status(404).json({ error: 'Rute tidak ditemukan.' }))

if (hasFrontendBuild) {
  app.use(express.static(distDir))
  app.get('*', (req, res) => res.sendFile(indexHtml))
}

app.use((req, res) => res.status(404).json({ error: 'Rute tidak ditemukan.' }))

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err)
  res.status(500).json({ error: 'Terjadi kesalahan pada server.' })
})

export default app
