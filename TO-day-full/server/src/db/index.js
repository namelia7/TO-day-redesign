import pg from 'pg'

const { Pool } = pg

const connectionString = process.env.DATABASE_URL || ''
// Railway (dan host lokal) memakai koneksi internal tanpa SSL. Host publik
// seperti Supabase/Railway public proxy membutuhkan SSL.
const needsSsl = connectionString !== '' && !/localhost|127\.0\.0\.1|railway\.internal/.test(connectionString)

export const pool = new Pool({
  connectionString,
  ssl: needsSsl ? { rejectUnauthorized: false } : false,
  // Di Vercel (serverless) batasi koneksi per instance; di lokal/container pakai default.
  max: Number(process.env.PG_POOL_MAX || (process.env.VERCEL ? 1 : 10)),
  idleTimeoutMillis: process.env.VERCEL ? 5000 : 10000,
  connectionTimeoutMillis: 15000,
})

pool.on('error', (err) => {
  console.error('Koneksi database idle bermasalah:', err.message)
})

export default pool
