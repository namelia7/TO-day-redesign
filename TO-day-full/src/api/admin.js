import api from './client'

export async function getAdminQuestions(params = {}) {
  const res = await api.get('/admin/questions', { params })
  return res.data // { questions }
}

export async function createAdminQuestion(payload) {
  const res = await api.post('/admin/questions', payload)
  return res.data // { question, tryoutId }
}

export async function updateAdminQuestion(id, payload) {
  const res = await api.put(`/admin/questions/${id}`, payload)
  return res.data // { question }
}

export async function getAdminTryouts() {
  const res = await api.get('/admin/tryouts')
  return res.data // { tryouts }
}

export async function createAdminTryout(payload) {
  const res = await api.post('/admin/tryouts', payload)
  return res.data // { tryout }
}

export async function getAdminTryoutQuestions(tryoutId, params = {}) {
  const res = await api.get(`/admin/tryouts/${tryoutId}/questions`, { params })
  return res.data // { tryout, questions }
}

export async function getAdminReports(status = 'all') {
  const res = await api.get('/admin/reports', {
    params: status && status !== 'all' ? { status } : {},
  })
  return res.data // { reports }
}

export async function setAdminReportResolved(id, resolved = true) {
  const res = await api.patch(`/admin/reports/${id}`, { resolved })
  return res.data // { ok, id, resolvedAt }
}

export async function getAdminUsers(params = {}) {
  const res = await api.get('/admin/users', { params })
  return res.data // { users }
}

export async function getAdminAnalytics() {
  const res = await api.get('/admin/analytics')
  return res.data // { summary, daily, topTryouts, recentPayments, recentUsers }
}
