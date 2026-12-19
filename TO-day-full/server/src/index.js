import 'dotenv/config'
import app from './app.js'
import { runStartupTasks } from './db/bootstrap.js'

const PORT = process.env.PORT || 4000

try {
  await runStartupTasks()
} catch (err) {
  console.error('Gagal menyiapkan database:', err)
  process.exit(1)
}

app.listen(PORT, () => {
  console.log(`TO-Day API berjalan di http://localhost:${PORT}`)
})
