import { useCallback, useEffect, useRef, useState } from 'react'
import { getAdminUsers } from '../api/admin'
import { apiErrorMessage } from '../api/client'

const STATUS_TABS = [
  { value: 'all', label: 'Semua' },
  { value: 'premium', label: 'Premium' },
  { value: 'free', label: 'Gratis' },
]

function formatDate(value) {
  if (!value) return '-'
  return new Date(value).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
}

function formatDateOnly(value) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('id-ID', { dateStyle: 'medium' })
}

export default function AdminUsers() {
  const [status, setStatus] = useState('all')
  const [search, setSearch] = useState('')
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const reqRef = useRef(0)

  const load = useCallback(async () => {
    const requestId = ++reqRef.current
    setLoading(true)
    setError('')
    try {
      const data = await getAdminUsers({
        ...(status !== 'all' ? { status } : {}),
        ...(search.trim() ? { q: search.trim() } : {}),
      })
      if (requestId !== reqRef.current) return
      setUsers(data.users || [])
    } catch (err) {
      if (requestId !== reqRef.current) return
      setUsers([])
      setError(apiErrorMessage(err, 'Gagal memuat daftar pengguna.'))
    } finally {
      if (requestId === reqRef.current) setLoading(false)
    }
  }, [status, search])

  useEffect(() => {
    const timer = setTimeout(() => { load() }, 250)
    return () => clearTimeout(timer)
  }, [load])

  const premiumCount = users.filter(user => user.isPremium).length
  const freeCount = users.length - premiumCount

  return (
    <div className="glass-card panel">
      <div className="q-toolbar">
        <div className="tabs" style={{ margin: 0 }}>
          {STATUS_TABS.map(tab => (
            <button
              key={tab.value}
              type="button"
              className={`tab ${status === tab.value ? 'on' : ''}`}
              onClick={() => setStatus(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="q-search"
          placeholder="Cari nama, username, atau email..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <button className="btn btn-glass" type="button" onClick={load} disabled={loading}>
          {loading ? 'Memuat...' : 'Muat ulang'}
        </button>
      </div>

      {error && <div className="error" role="alert">{error}</div>}

      {loading && users.length === 0 ? (
        <p className="admin-empty">Memuat daftar pengguna...</p>
      ) : users.length === 0 ? (
        !error && <p className="admin-empty">Tidak ada pengguna yang cocok.</p>
      ) : (
        <>
          <p className="hint" style={{ marginTop: 0, marginBottom: 12 }}>
            {users.length} pengguna ditemukan · {premiumCount} premium · {freeCount} gratis
          </p>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Nama</th>
                  <th>Email</th>
                  <th>Status</th>
                  <th>Premium s.d.</th>
                  <th>Terdaftar</th>
                </tr>
              </thead>
              <tbody>
                {users.map(user => (
                  <tr key={user.id}>
                    <td>{user.id}</td>
                    <td>
                      {user.name}
                      {user.isAdmin && (
                        <span className="badge" style={{ marginLeft: 6, padding: '1px 10px' }}>Admin</span>
                      )}
                      <span className="muted">@{user.username}</span>
                      {(user.school || user.ptn) && (
                        <span className="muted">
                          {[user.school, user.ptn].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </td>
                    <td>{user.email}</td>
                    <td>
                      <span className={`pay-status ${user.isPremium ? 'paid' : 'pending'}`}>
                        {user.isPremium ? 'Premium' : 'Gratis'}
                      </span>
                    </td>
                    <td>{user.isPremium ? formatDateOnly(user.premiumUntil) : '-'}</td>
                    <td>{formatDate(user.createdAt)}</td>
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
