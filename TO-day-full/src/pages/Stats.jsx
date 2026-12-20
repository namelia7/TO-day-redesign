import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import UpgradeModal from '../components/UpgradeModal'
import { getStats } from '../api/tryouts'
import { apiErrorMessage } from '../api/client'
import './pages.css'

function formatDate(value) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatDelta(value) {
  if (value === null || value === undefined) return '-'
  if (value === 0) return '0'
  return `${value > 0 ? '+' : ''}${value}`
}

export default function Stats() {
  const { user, refreshUser } = useAuth()
  const [range, setRange] = useState(7)
  const [sel, setSel] = useState(null)
  const [modal, setModal] = useState(false)
  const [stats, setStats] = useState(null)
  const [state, setState] = useState('loading') // 'loading' | 'ready' | 'error'
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    getStats()
      .then(data => { if (active) { setStats(data); setState('ready') } })
      .catch(err => { if (active) { setError(apiErrorMessage(err, 'Gagal memuat statistik.')); setState('error') } })
    return () => { active = false }
  }, [])

  if (state === 'loading') return <div className="page-wrap"><p className="hint">Memuat statistik...</p></div>
  if (state === 'error') return <div className="page-wrap"><div className="error" role="alert">{error}</div></div>

  const { daily, mastery, history = [], totalSessions, avgScore } = stats
  const data = daily.slice(-range)
  const max = Math.max(...data.map(d => d.sessions), 1)
  const active = sel !== null && data[sel] ? data[sel] : data[data.length - 1]
  const totalInRange = data.reduce((s, d) => s + d.sessions, 0)
  const streakFromEnd = [...data].reverse().findIndex(d => d.sessions === 0)
  const target = Number(user.passing) || 0

  const masteryWithData = mastery.filter(m => m.hasData)
  // Perkiraan skor hanya bisa dihitung jika sudah ada data penguasaan dari minimal satu attempt.
  const est = masteryWithData.length
    ? Math.round(200 + (masteryWithData.reduce((s, m) => s + m.value, 0) / masteryWithData.length) * 8)
    : null
  const weak = [...masteryWithData].sort((a, b) => a.value - b.value)
  const weakest = weak[0] || null
  const pro = user.isPremium

  const lastAttempt = history[history.length - 1] || null
  const prevAttempt = history[history.length - 2] || null
  const lastDelta = lastAttempt && prevAttempt ? lastAttempt.score - prevAttempt.score : null
  const bestAttempt = history.reduce((best, item) => (!best || item.score > best.score ? item : best), null)
  const recentHistory = history.slice(-12)
  const historyWithDelta = recentHistory.map((item, index) => ({
    ...item,
    delta: index === 0 ? null : item.score - recentHistory[index - 1].score,
  }))
  const historyRows = history
    .map((item, index) => ({
      ...item,
      delta: index === 0 ? null : item.score - history[index - 1].score,
    }))
    .slice(-10)
    .reverse()

  const onPaid = async () => {
    await refreshUser()
    try { setStats(await getStats()) } catch { /* biarkan data lama jika refresh gagal */ }
    setModal(false)
  }

  return (
    <div className="page-wrap">
      <div className="page-head">
        <h1>Statistik belajar</h1>
        <p>Pantau progres harian dan lihat subtes mana yang perlu diperkuat.</p>
      </div>

      <div className="kpis">
        <div className="glass-card kpi"><span>Total sesi latihan</span><strong>{totalSessions}</strong></div>
        <div className="glass-card kpi"><span>Sesi ({range} hari terakhir)</span><strong>{totalInRange}</strong></div>
        <div className="glass-card kpi"><span>Rata-rata skor</span><strong>{totalSessions ? avgScore : '-'}</strong></div>
        <div className="glass-card kpi"><span>Skor terakhir</span><strong>{lastAttempt ? lastAttempt.score : '-'}</strong></div>
        <div className="glass-card kpi">
          <span>Perubahan terakhir</span>
          <strong className={`kpi-delta ${lastDelta > 0 ? 'up' : lastDelta < 0 ? 'down' : ''}`}>
            {formatDelta(lastDelta)}
          </strong>
          <span>{lastAttempt && prevAttempt ? `${prevAttempt.score} → ${lastAttempt.score}` : 'butuh 2 attempt'}</span>
        </div>
        <div className="glass-card kpi">
          <span>Skor terbaik</span>
          <strong>{bestAttempt ? bestAttempt.score : '-'}</strong>
          {bestAttempt && <span>{bestAttempt.tryoutTitle}</span>}
        </div>
        <div className="glass-card kpi"><span>Perkiraan skor</span><strong>{est ?? '-'}</strong></div>
        <div className="glass-card kpi">
          <span>Subtes terlemah</span>
          <strong className="kpi-name">{weakest ? weakest.name : '-'}</strong>
          {weakest && <span>{weakest.value}% benar</span>}
        </div>
      </div>

      {data.length === 0 ? (
        <section className="glass-card panel">
          <h2>Progres harian</h2>
          <p className="hint">Belum ada data latihan. Kerjakan tryout pertamamu untuk mulai melihat progres di sini.</p>
          <Link to="/tryouts" className="btn btn-primary">Pilih tryout</Link>
        </section>
      ) : (
        <section className="glass-card panel">
          <div className="panel-head">
            <h2>Progres harian</h2>
            <div className="tabs">
              {[7, 14].map(r => <button key={r} className={`tab ${range === r ? 'on' : ''}`} onClick={() => { setRange(r); setSel(null) }}>{r} hari</button>)}
            </div>
          </div>
          <div className="chart" role="group" aria-label="Sesi latihan per hari">
            {data.map((d, i) => (
              <button key={d.date} className={`col ${d === active ? 'on' : ''}`} onClick={() => setSel(i)} aria-label={`${d.date}: ${d.sessions} sesi`}>
                <span className="bar" style={{ height: `${Math.max((d.sessions / max) * 100, 4)}%` }} />
                <span className="label">{new Date(d.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span>
              </button>
            ))}
          </div>
          {active && (
            <p className="detail">
              <strong>{new Date(active.date).toLocaleDateString('id-ID', { day: 'numeric', month: 'long' })}</strong>: {active.sessions ? `${active.sessions} sesi latihan, skor rata-rata ${active.avg}.` : 'Belum ada latihan di hari ini.'}
            </p>
          )}
          {streakFromEnd === 0 && <p className="hint">Belum ada latihan hari ini.</p>}
        </section>
      )}

      {history.length > 0 && (
        <section className="glass-card panel history-panel">
          <div className="panel-head">
            <h2>Riwayat & perbandingan skor</h2>
            <span className="hint" style={{ margin: 0 }}>{history.length} attempt</span>
          </div>
          <p className="hint" style={{ marginTop: 0 }}>
            {lastDelta === null
              ? 'Kerjakan minimal dua tryout untuk melihat perbandingan skor.'
              : lastDelta === 0
                ? 'Skor terakhir sama dengan attempt sebelumnya.'
                : `Skor terakhir ${lastDelta > 0 ? 'naik' : 'turun'} ${Math.abs(lastDelta)} poin dibanding attempt sebelumnya.`}
            {bestAttempt && ` Skor terbaik: ${bestAttempt.score} (${bestAttempt.tryoutTitle}).`}
          </p>
          <div className="history-chart" role="group" aria-label="Grafik skor tiap attempt">
            {historyWithDelta.map(item => (
              <div
                key={item.id}
                className="history-col"
                title={`${item.tryoutTitle} · ${formatDate(item.createdAt)} · skor ${item.score}`}
              >
                <span className="history-score">{item.score}</span>
                <span className="history-bar-wrap">
                  <span className="history-bar" style={{ height: `${Math.max((item.score / 1000) * 100, 4)}%` }} />
                </span>
                <span className="history-date">
                  {new Date(item.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                </span>
              </div>
            ))}
          </div>
          <div className="history-list">
            {historyRows.map(item => (
              <Link key={item.id} to="/results" state={{ attemptId: item.id }} className="history-row">
                <div className="h-main">
                  <strong>{item.tryoutTitle}</strong>
                  <span>{formatDate(item.createdAt)} · {item.correct}/{item.total} benar</span>
                </div>
                <span className="h-score">{item.score}</span>
                <span className={`h-delta ${item.delta === null ? '' : item.delta > 0 ? 'up' : item.delta < 0 ? 'down' : 'flat'}`}>
                  {item.delta === null ? 'awal' : formatDelta(item.delta)}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="two-col">
        <section className="glass-card panel">
          <h2>Penguasaan subtes</h2>
          {masteryWithData.length === 0 ? (
            <p className="hint">Belum ada data. Kerjakan tryout dari tiap subtes untuk melihat penguasaanmu.</p>
          ) : (
            <>
              <div className="mastery">
                {mastery.map(m => (
                  <div key={m.code}>
                    <div className="m-row"><span>{m.name}</span><strong>{m.hasData ? `${m.value}%` : '-'}</strong></div>
                    <div className="track"><span className={m.hasData && m.value < 60 ? 'low' : ''} style={{ width: `${m.hasData ? m.value : 0}%` }} /></div>
                  </div>
                ))}
              </div>
              {weak.length >= 2 && <p className="hint">Perlu dilatih lebih dulu: {weak[0].name} dan {weak[1].name}.</p>}
            </>
          )}
        </section>

        <section className={`glass-card panel gate ${pro ? '' : 'gate-locked'}`}>
          <h2>Jarak ke passing grade</h2>
          <div className="gate-body">
            {est === null ? (
              <p className="big">Kerjakan tryout dulu untuk melihat perkiraan skor</p>
            ) : (
              <>
                <p className="big">{target ? (est >= target ? 'Sudah memenuhi' : `Kurang ${target - est} poin`) : 'Target belum diisi'}</p>
                <div className="track"><span style={{ width: `${target ? Math.min((est / target) * 100, 100) : 0}%` }} /></div>
                <p className="hint">Perkiraan {est} dari target {target || '...'}. {target ? (weak[0] && <>Fokus di {weak[0].name} untuk mengejar selisihnya.</>) : <Link to="/profile">Isi target di profil.</Link>}</p>
              </>
            )}
          </div>
          {!pro && (
            <div className="chat-lock">
              <p>Analisis passing grade khusus Premium.</p>
              <button className="btn btn-primary" onClick={() => setModal(true)}>Buka Premium</button>
            </div>
          )}
        </section>
      </div>
      {modal && <UpgradeModal onClose={() => setModal(false)} onPaid={onPaid} />}
    </div>
  )
}
