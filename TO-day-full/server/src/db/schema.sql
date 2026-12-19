-- Skema database TO-Day (PostgreSQL / Supabase)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_premium BOOLEAN NOT NULL DEFAULT FALSE,
  premium_until TIMESTAMP,            -- tanggal kapan premium berakhir (NULL = tidak aktif)
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  school TEXT,
  ptn TEXT,
  prodi TEXT,
  passing_grade INTEGER,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Database lama ikut mendapat kolom admin tanpa perlu drop tabel.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE;

-- Username dipakai sebagai identitas publik di leaderboard. Akun lama yang
-- belum punya username diberi fallback unik user<id>.
ALTER TABLE users ADD COLUMN IF NOT EXISTS username TEXT;
UPDATE users SET username = 'user' || id WHERE username IS NULL OR BTRIM(username) = '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower ON users (LOWER(username));
ALTER TABLE users ALTER COLUMN username SET NOT NULL;

CREATE TABLE IF NOT EXISTS subtests (
  code TEXT PRIMARY KEY,              -- 'PU', 'PM', 'BIND', 'BING'
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY,
  subtest_code TEXT NOT NULL REFERENCES subtests(code),
  stem TEXT NOT NULL,
  choices TEXT,                       -- JSON array string, NULL untuk isian singkat
  answer TEXT NOT NULL,               -- index untuk pilihan ganda (tunggal/array JSON), atau teks jawaban
  explain TEXT NOT NULL,
  image_url TEXT,                     -- URL gambar atau data URL base64 (opsional)
  question_type TEXT NOT NULL DEFAULT 'single' -- 'single' | 'multiple' | 'short'
);

-- Database lama ikut mendapat kolom tipe soal dan gambar.
ALTER TABLE questions ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE questions ADD COLUMN IF NOT EXISTS question_type TEXT NOT NULL DEFAULT 'single';
UPDATE questions SET question_type = 'short' WHERE choices IS NULL AND question_type <> 'short';

CREATE TABLE IF NOT EXISTS tryouts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('utbk', 'subtest')),
  subtest_code TEXT REFERENCES subtests(code),
  is_premium BOOLEAN NOT NULL DEFAULT FALSE,
  duration_seconds INTEGER NOT NULL CHECK (duration_seconds > 0),
  description TEXT
);

CREATE TABLE IF NOT EXISTS tryout_questions (
  tryout_id TEXT NOT NULL REFERENCES tryouts(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (tryout_id, question_id)
);

CREATE TABLE IF NOT EXISTS attempts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tryout_id TEXT NOT NULL REFERENCES tryouts(id) ON DELETE CASCADE,
  answers TEXT NOT NULL,              -- JSON object { questionId: answer }
  score INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  total_count INTEGER NOT NULL,
  time_used_seconds INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS question_reports (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMP                -- NULL = belum ditindaklanjuti admin
);

ALTER TABLE question_reports ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP;
CREATE INDEX IF NOT EXISTS idx_question_reports_question ON question_reports(question_id);

-- Transaksi pembayaran. status: pending -> paid/failed.
-- provider_ref menyimpan order_id dari Midtrans (dipakai untuk mencocokkan webhook).
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount >= 0),
  method TEXT NOT NULL,               -- metode yang dipilih user (informatif; Midtrans Snap menampilkan semua)
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  provider TEXT NOT NULL DEFAULT 'midtrans',
  provider_ref TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_attempts_user ON attempts(user_id);
CREATE INDEX IF NOT EXISTS idx_attempts_tryout ON attempts(tryout_id);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);

-- order_id Midtrans harus unik supaya webhook bisa memetakan notifikasi ke
-- transaksi yang tepat.
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_provider_ref
  ON payments(provider_ref) WHERE provider_ref IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status);

-- Catatan admin saat menyetujui/menolak pembayaran manual. ALTER dipakai agar
-- database yang sudah ada ikut mendapat kolom ini.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS admin_note TEXT;
