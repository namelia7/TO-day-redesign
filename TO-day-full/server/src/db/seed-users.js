// Mengisi akun demo + riwayat pembayaran saja, tanpa mereset soal/tryout.
// Jalankan dari folder server: npm run seed:users
import 'dotenv/config'
import { pathToFileURL } from 'node:url'
import { pool } from './index.js'
import { DEMO_ACCOUNTS, seedDemoAccounts, seedDemoPayments } from './seed.js'

async function seedUsers() {
  const accountCount = await seedDemoAccounts()
  const paymentCount = await seedDemoPayments()

  console.log(`Akun demo siap: ${accountCount} akun.`)
  for (const account of DEMO_ACCOUNTS) {
    console.log(`  ${account.label.padEnd(8)}: @${account.username} | ${account.email} / ${account.password}`)
  }
  console.log(`Pembayaran demo: ${paymentCount} transaksi (paid/pending/failed).`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedUsers()
    .catch(err => {
      console.error(err)
      process.exitCode = 1
    })
    .finally(() => pool.end())
}
