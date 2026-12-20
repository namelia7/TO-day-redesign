import { useCallback, useEffect, useState } from 'react'
import { getAdminAnalytics } from '../api/admin'
import { apiErrorMessage } from '../api/client'

function formatRupiah(value) {
  return `Rp ${Number(value || 0).toLocaleString('id-ID')}`
}

function formatDateTime(value) {
  if (!value) return '-'
  return new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function formatDay(value) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
}

function paymentLabel(status) {
  if (status === 'paid') return 'Lunas'
  if (status === 'pending') return 'Menunggu'
  return 'Gagal'
}

export default function AdminAnalytics() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setData(await getAdminAnalytics())
    } catch (err) {
      setError(apiErrorMessage(err, 'Gagal memuat ringkasan admin.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => { load() }, 0)
    return () => clearTimeout(timer)
  }, [load])

  if (loading && !data) return <p className="admin-empty">Memuat ringkasan...</p>
  if (error && !data) return <div className="error" role="alert">{error}</div>

  const { summary, daily = [], topTryouts = [], recentPayments = [], recentUsers = [] } = data || {}
  if (!summary) return <div className="error" role="alert">Data ringkasan tidak tersedia.</div>

  const maxAttempts = Math.max(...daily.map(day => day.attempts), 1)
  const totalDailyAttempts = daily.reduce((sum, day) => sum + day.attempts, 0)

  return (
    <div className="stack">
      {error && <div className="error" role="alert">{error}</div>}

      <div className="kpis analytics-kpis">
        <div className="glass-card kpi">
          <span>Total pengguna</span>
          <strong>{summary.users}</strong>
          <span>{summary.students} siswa terdaftar</span>
        </div>
        <div className="glass-card kpi">
          <span>Premium</span>
          <strong>{summary.premiumUsers}</strong>
          <span>{summary.premiumRate}% dari siswa</span>
        </div>
        <div className="glass-card kpi">
          <span>Gratis</span>
          <strong>{summary.freeUsers}</strong>
          <span>akun freemium</span>
        </div>
        <div className="glass-card kpi">
          <span>Pendapatan 30 hari</span>
          <strong className="kpi-money">{formatRupiah(summary.revenue30d)}</strong>
          <span>total {formatRupiah(summary.revenue)}</span>
        </div>
        <div className="glass-card kpi">
          <span>User aktif 7 hari</span>
          <strong>{summary.activeUsers7d}</strong>
          <span>pernah mengerjakan</span>
        </div>
        <div className="glass-card kpi">
          <span>Transaksi pending</span>
          <strong>{summary.pendingPayments}</strong>
          <span>{summary.failedPayments} gagal</span>
        </div>
        <div className="glass-card kpi">
          <span>Total attempt</span>
          <strong>{summary.attempts}</strong>
          <span>rata-rata skor {summary.avgScore}</span>
        </div>
        <div className="glass-card kpi">
          <span>Laporan soal</span>
          <strong>{summary.openReports}</strong>
          <span>{summary.resolvedReports} selesai</span>
        </div>
      </div>

      <section className="glass-card panel">
        <div className="panel-head">
          <h2>Aktivitas 14 hari</h2>
          <button className="btn btn-glass" type="button" onClick={load} disabled={loading}>
            {loading ? 'Memuat...' : 'Muat ulang'}
          </button>
        </div>
        <div className="chart admin-activity-chart" role="group" aria-label="Jumlah attempt per hari">
          {daily.map(day => (
            <div
              key={day.date}
              className="col"
              title={`${formatDay(day.date)}: ${day.attempts} attempt, ${day.users} user baru, ${formatRupiah(day.revenue)}`}
            >
              <span className="bar" style={{ height: `${Math.max((day.attempts / maxAttempts) * 100, 4)}%` }} />
              <span className="label">{formatDay(day.date)}</span>
            </div>
          ))}
        </div>
        <p className="hint">
          {totalDailyAttempts} attempt dalam 14 hari · {summary.tryouts} tryout · {summary.questions} soal.
        </p>
      </section>

      <section className="glass-card panel">
        <h2>Tryout terpopuler</h2>
        {topTryouts.length === 0 ? (
          <p className="admin-empty">Belum ada tryout.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Tryout</th>
                  <th>Tipe</th>
                  <th>Attempt</th>
                  <th>Rata-rata skor</th>
                </tr>
              </thead>
              <tbody>
                {topTryouts.map(tryout => (
                  <tr key={tryout.id}>
                    <td>
                      {tryout.title}
                      <span className="muted">{tryout.id}</span>
                    </td>
                    <td>{tryout.type}{tryout.subtest ? ` · ${tryout.subtest}` : ''}</td>
                    <td>{tryout.attempts}</td>
                    <td>{tryout.attempts > 0 ? tryout.avgScore : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="two-col">
        <section className="glass-card panel">
          <h2>Pembayaran terbaru</h2>
          {recentPayments.length === 0 ? (
            <p className="admin-empty">Belum ada pembayaran.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Pembeli</th>
                    <th>Nominal</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentPayments.map(payment => (
                    <tr key={payment.id}>
                      <td>
                        {payment.orderId || `#${payment.id}`}
                        <span className="muted">{formatDateTime(payment.createdAt)}</span>
                      </td>
                      <td>
                        {payment.user?.name}
                        <span className="muted">{payment.user?.email}</span>
                      </td>
                      <td>{formatRupiah(payment.amount)}</td>
                      <td>
                        <span className={`pay-status ${payment.status}`}>{paymentLabel(payment.status)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="glass-card panel">
          <h2>Pengguna terbaru</h2>
          {recentUsers.length === 0 ? (
            <p className="admin-empty">Belum ada pengguna.</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Nama</th>
                    <th>Status</th>
                    <th>Terdaftar</th>
                  </tr>
                </thead>
                <tbody>
                  {recentUsers.map(user => (
                    <tr key={user.id}>
                      <td>
                        {user.name}
                        <span className="muted">@{user.username} · {user.email}</span>
                      </td>
                      <td>
                        <span className={`pay-status ${user.isPremium ? 'paid' : 'pending'}`}>
                          {user.isPremium ? 'Premium' : 'Gratis'}
                        </span>
                      </td>
                      <td>{formatDateTime(user.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
