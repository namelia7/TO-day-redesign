import { useCallback, useEffect, useState } from 'react'
import { getAdminReports, setAdminReportResolved } from '../api/admin'
import { apiErrorMessage } from '../api/client'
import { SUBTESTS } from '../api/tryouts'

const STATUS_TABS = [
  { value: 'all', label: 'Semua' },
  { value: 'open', label: 'Belum selesai' },
  { value: 'resolved', label: 'Selesai' },
]

function formatDate(value) {
  if (!value) return '-'
  return new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function preview(text, max = 120) {
  const value = String(text ?? '')
  return value.length > max ? `${value.slice(0, max)}…` : value
}

export default function AdminReports() {
  const [status, setStatus] = useState('all')
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getAdminReports(status)
      setReports(data.reports || [])
    } catch (err) {
      setReports([])
      setError(apiErrorMessage(err, 'Gagal memuat laporan soal.'))
    } finally {
      setLoading(false)
    }
  }, [status])

  useEffect(() => {
    const timer = setTimeout(() => { load() }, 0)
    return () => clearTimeout(timer)
  }, [load])

  const toggleResolved = async (report) => {
    const resolved = !report.resolvedAt
    setBusyId(report.id)
    setError('')
    setMessage('')
    try {
      await setAdminReportResolved(report.id, resolved)
      await load()
      setMessage(resolved ? 'Laporan ditandai selesai.' : 'Laporan dibuka kembali.')
    } catch (err) {
      setError(apiErrorMessage(err, 'Gagal memperbarui status laporan.'))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="glass-card panel">
      <div className="q-toolbar">
        <div className="tabs" style={{ margin: 0 }}>
          {STATUS_TABS.map(tab => (
            <button
              key={tab.value}
              type="button"
              className={`tab ${status === tab.value ? 'on' : ''}`}
              onClick={() => { setStatus(tab.value); setMessage('') }}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button className="btn btn-glass" type="button" onClick={load} disabled={loading}>
          {loading ? 'Memuat...' : 'Muat ulang'}
        </button>
      </div>

      {message && <div className="saved" role="status" style={{ marginBottom: 12 }}>{message}</div>}
      {error && <div className="error" role="alert">{error}</div>}

      {reports.length === 0 ? (
        <p className="admin-empty">
          {loading ? 'Memuat laporan...' : 'Belum ada laporan soal pada filter ini.'}
        </p>
      ) : (
        <>
          <p className="hint" style={{ marginTop: 0, marginBottom: 12 }}>
            {reports.length} laporan ditemukan.
          </p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Pelapor</th>
                  <th>Soal</th>
                  <th>Alasan</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {reports.map(report => (
                  <tr key={report.id}>
                    <td>
                      <strong>{formatDate(report.createdAt)}</strong>
                      {report.resolvedAt && (
                        <span className="muted">Selesai: {formatDate(report.resolvedAt)}</span>
                      )}
                    </td>
                    <td>
                      {report.user?.name || '-'}
                      <span className="muted">@{report.user?.username || '-'}</span>
                      <span className="muted">{report.user?.email}</span>
                    </td>
                    <td className="admin-report-question">
                      <strong>{report.questionId}</strong>
                      <span className="muted">
                        {SUBTESTS[report.question?.subtest] || report.question?.subtest}
                      </span>
                      <span className="report-stem">{preview(report.question?.stem)}</span>
                      {report.question?.imageUrl && (
                        <img
                          className="report-thumb"
                          src={report.question.imageUrl}
                          alt="Gambar soal yang dilaporkan"
                        />
                      )}
                    </td>
                    <td className="report-reason">{report.reason}</td>
                    <td>
                      <span className={`pay-status ${report.resolvedAt ? 'paid' : 'pending'}`}>
                        {report.resolvedAt ? 'Selesai' : 'Belum selesai'}
                      </span>
                      <div className="admin-actions" style={{ marginTop: 8 }}>
                        <button
                          type="button"
                          className="btn btn-glass"
                          disabled={busyId === report.id}
                          onClick={() => toggleResolved(report)}
                        >
                          {busyId === report.id
                            ? 'Memproses...'
                            : report.resolvedAt ? 'Buka lagi' : 'Tandai selesai'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
