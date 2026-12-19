import { useCallback, useEffect, useRef, useState } from 'react'
import {
  createAdminQuestion,
  createAdminTryout,
  getAdminTryouts,
  getAdminTryoutQuestions,
  updateAdminQuestion,
} from '../api/admin'
import { apiErrorMessage } from '../api/client'
import { SUBTESTS } from '../api/tryouts'

const TYPE_OPTIONS = [
  { value: 'single', label: 'Pilihan ganda (satu jawaban)' },
  { value: 'multiple', label: 'Pilihan ganda (pilih beberapa)' },
  { value: 'short', label: 'Isian singkat' },
]
const TYPE_LABELS = {
  single: 'Pilihan ganda',
  multiple: 'Pilih beberapa',
  short: 'Isian singkat',
}
const DEFAULT_CHOICES = ['', '', '', '']
const MAX_IMAGE_BYTES = 2 * 1024 * 1024

function parseAnswerIndexes(value) {
  if (Array.isArray(value)) return value.map(String)
  if (typeof value !== 'string') return []
  const trimmed = value.trim()
  if (!trimmed) return []
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      return Array.isArray(parsed) ? parsed.map(String) : []
    } catch {
      return []
    }
  }
  return [trimmed]
}

function inferType(question) {
  if (['single', 'multiple', 'short'].includes(question.type)) return question.type
  if (!Array.isArray(question.choices)) return 'short'
  return 'single'
}

function toDraft(question) {
  const type = inferType(question)
  const choices = Array.isArray(question.choices) && question.choices.length >= 2
    ? question.choices.map(choice => String(choice))
    : [...DEFAULT_CHOICES]

  let answer
  if (type === 'short') {
    answer = String(question.answer ?? '')
  } else if (type === 'multiple') {
    answer = parseAnswerIndexes(question.answer).filter(index => Number(index) < choices.length)
  } else {
    const index = Number(question.answer)
    answer = Number.isInteger(index) && index >= 0 && index < choices.length ? String(index) : '0'
  }

  return {
    id: question.id,
    subtest: question.subtest_code,
    type,
    stem: question.stem,
    imageUrl: question.imageUrl || question.image_url || '',
    choices,
    answer,
    explain: question.explain,
    tryoutCount: question.tryout_count ?? 0,
  }
}

function emptyDraft(subtest = 'PU') {
  return {
    id: null,
    subtest,
    type: 'single',
    stem: '',
    imageUrl: '',
    choices: [...DEFAULT_CHOICES],
    answer: '0',
    explain: '',
    tryoutCount: 0,
  }
}

function emptyTryoutDraft() {
  return {
    title: '',
    type: 'utbk',
    subtest: 'PU',
    premium: false,
    durationMinutes: '30',
    desc: '',
  }
}

function preview(text, max = 150) {
  const value = String(text ?? '')
  return value.length > max ? `${value.slice(0, max)}…` : value
}

function tryoutMeta(tryout) {
  const items = [
    tryout.type === 'utbk' ? 'Simulasi UTBK' : 'Kuis subtes',
    tryout.premium ? 'Premium' : 'Gratis',
    `${tryout.question_count ?? 0} soal`,
    `${Math.floor((tryout.duration_seconds ?? tryout.duration ?? 0) / 60)} menit`,
  ]
  return items.join(' · ')
}

export default function AdminQuestions() {
  const [tryouts, setTryouts] = useState([])
  const [loadingTryouts, setLoadingTryouts] = useState(true)
  const [tryoutError, setTryoutError] = useState('')
  const [selectedTryout, setSelectedTryout] = useState(null)
  const [tryoutDraft, setTryoutDraft] = useState(null)
  const [savingTryout, setSavingTryout] = useState(false)
  const [tryoutFormError, setTryoutFormError] = useState('')

  const [questions, setQuestions] = useState([])
  const [loadingQuestions, setLoadingQuestions] = useState(false)
  const [questionsError, setQuestionsError] = useState('')
  const [filterSubtest, setFilterSubtest] = useState('')
  const [search, setSearch] = useState('')

  const [message, setMessage] = useState('')
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const questionReq = useRef(0)
  const selectedId = selectedTryout?.id || ''

  const loadTryouts = useCallback(async (silent = false) => {
    if (!silent) setLoadingTryouts(true)
    setTryoutError('')
    try {
      const data = await getAdminTryouts()
      setTryouts(data.tryouts || [])
    } catch (err) {
      if (!silent) setTryoutError(apiErrorMessage(err, 'Gagal memuat daftar tryout.'))
    } finally {
      if (!silent) setLoadingTryouts(false)
    }
  }, [])

  const loadQuestions = useCallback(async () => {
    if (!selectedId) return
    const requestId = ++questionReq.current
    setLoadingQuestions(true)
    setQuestionsError('')
    try {
      const data = await getAdminTryoutQuestions(selectedId, {
        ...(filterSubtest ? { subtest: filterSubtest } : {}),
        ...(search.trim() ? { q: search.trim() } : {}),
      })
      if (requestId !== questionReq.current) return
      setQuestions(data.questions || [])
      if (data.tryout) {
        const updated = data.tryout
        setSelectedTryout(prev => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev))
        setTryouts(prev => prev.map(t => (t.id === updated.id ? { ...t, ...updated } : t)))
      }
    } catch (err) {
      if (requestId !== questionReq.current) return
      setQuestions([])
      setQuestionsError(apiErrorMessage(err, 'Gagal memuat soal tryout.'))
    } finally {
      if (requestId === questionReq.current) setLoadingQuestions(false)
    }
  }, [selectedId, filterSubtest, search])

  useEffect(() => {
    const timer = setTimeout(() => { loadTryouts() }, 0)
    return () => clearTimeout(timer)
  }, [loadTryouts])

  useEffect(() => {
    if (!selectedId) return
    const timer = setTimeout(() => { loadQuestions() }, 250)
    return () => clearTimeout(timer)
  }, [selectedId, loadQuestions])

  const openTryout = (tryout) => {
    questionReq.current += 1
    setSelectedTryout(tryout)
    setQuestions([])
    setQuestionsError('')
    setLoadingQuestions(true)
    setFilterSubtest('')
    setSearch('')
    setDraft(null)
    setFormError('')
    setMessage('')
    setTryoutDraft(null)
    setTryoutFormError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const backToTryouts = () => {
    questionReq.current += 1
    setSelectedTryout(null)
    setQuestions([])
    setQuestionsError('')
    setLoadingQuestions(false)
    setFilterSubtest('')
    setSearch('')
    setDraft(null)
    setFormError('')
    setMessage('')
    loadTryouts()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openTryoutCreate = () => {
    setTryoutDraft(emptyTryoutDraft())
    setTryoutFormError('')
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const setTryoutField = (key, value) => {
    setTryoutDraft(prev => (prev ? { ...prev, [key]: value } : prev))
  }

  const saveTryout = async (e) => {
    e.preventDefault()
    if (!tryoutDraft) return
    setTryoutFormError('')
    const minutes = Number(tryoutDraft.durationMinutes)
    if (!Number.isFinite(minutes) || minutes <= 0) {
      setTryoutFormError('Durasi harus lebih dari 0 menit.')
      return
    }
    const durationSeconds = Math.round(minutes * 60)
    if (durationSeconds < 60 || durationSeconds > 6 * 60 * 60) {
      setTryoutFormError('Durasi harus antara 1 dan 360 menit.')
      return
    }

    setSavingTryout(true)
    setMessage('')
    try {
      const data = await createAdminTryout({
        title: tryoutDraft.title,
        type: tryoutDraft.type,
        subtest: tryoutDraft.type === 'subtest' ? tryoutDraft.subtest : null,
        premium: !!tryoutDraft.premium,
        durationSeconds,
        desc: tryoutDraft.desc,
      })
      const saved = data.tryout
      questionReq.current += 1
      setTryoutDraft(null)
      setTryouts(prev => [...prev.filter(t => t.id !== saved.id), saved])
      setSelectedTryout(saved)
      setQuestions([])
      setQuestionsError('')
      setLoadingQuestions(true)
      setFilterSubtest('')
      setSearch('')
      setDraft(null)
      setMessage(`Tryout "${saved.title}" berhasil dibuat. Silakan tambahkan soal ke tryout ini.`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setTryoutFormError(apiErrorMessage(err, 'Gagal membuat tryout.'))
    } finally {
      setSavingTryout(false)
    }
  }

  const openCreate = () => {
    if (!selectedTryout) return
    setDraft(emptyDraft(filterSubtest || 'PU'))
    setFormError('')
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openEdit = (question) => {
    setDraft(toDraft(question))
    setFormError('')
    setMessage('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const setField = (key, value) => {
    setDraft(prev => (prev ? { ...prev, [key]: value } : prev))
  }

  const setType = (type) => {
    setDraft(prev => {
      if (!prev) return prev
      const choices = prev.choices && prev.choices.length >= 2 ? prev.choices : [...DEFAULT_CHOICES]
      if (type === 'short') {
        return { ...prev, type, answer: typeof prev.answer === 'string' ? prev.answer : '' }
      }
      if (type === 'multiple') {
        const previous = Array.isArray(prev.answer)
          ? prev.answer.map(String).filter(index => Number(index) < choices.length)
          : null
        const singleIndex = Number(prev.answer)
        const answer = previous
          ?? (Number.isInteger(singleIndex) && singleIndex >= 0 && singleIndex < choices.length
            ? [String(singleIndex)]
            : [])
        return { ...prev, type, choices, answer }
      }
      const rawIndex = Array.isArray(prev.answer) ? Number(prev.answer[0]) : Number(prev.answer)
      const answer = Number.isInteger(rawIndex) && rawIndex >= 0 && rawIndex < choices.length
        ? String(rawIndex)
        : '0'
      return { ...prev, type, choices, answer }
    })
  }

  const setChoice = (index, value) => {
    setDraft(prev => {
      if (!prev || !prev.choices) return prev
      const choices = prev.choices.map((choice, i) => (i === index ? value : choice))
      return { ...prev, choices }
    })
  }

  const addChoice = () => {
    setDraft(prev => {
      if (!prev || !prev.choices || prev.choices.length >= 6) return prev
      return { ...prev, choices: [...prev.choices, ''] }
    })
  }

  const removeChoice = (index) => {
    setDraft(prev => {
      if (!prev || !prev.choices || prev.choices.length <= 2) return prev
      const choices = prev.choices.filter((_, i) => i !== index)
      if (Array.isArray(prev.answer)) {
        const answer = prev.answer
          .map(Number)
          .filter(value => value !== index)
          .map(value => String(value > index ? value - 1 : value))
        return { ...prev, choices, answer }
      }
      let answer = prev.answer
      if (Number(answer) === index) answer = '0'
      else if (Number(answer) > index) answer = String(Number(answer) - 1)
      return { ...prev, choices, answer }
    })
  }

  const toggleMultiple = (index) => {
    setDraft(prev => {
      if (!prev) return prev
      const key = String(index)
      const previous = Array.isArray(prev.answer) ? prev.answer.map(String) : []
      const next = previous.includes(key)
        ? previous.filter(value => value !== key)
        : [...previous, key]
      next.sort((a, b) => Number(a) - Number(b))
      return { ...prev, answer: next }
    })
  }

  const onImageFile = (e) => {
    const input = e.target
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setFormError('File harus berupa gambar.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setFormError('Ukuran gambar maksimal 2 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setFormError('')
      setField('imageUrl', typeof reader.result === 'string' ? reader.result : '')
    }
    reader.onerror = () => setFormError('Gagal membaca file gambar.')
    reader.readAsDataURL(file)
  }

  const save = async (e) => {
    e.preventDefault()
    if (!draft || !selectedTryout) return
    setFormError('')
    if (draft.type === 'multiple' && (!Array.isArray(draft.answer) || draft.answer.length === 0)) {
      setFormError('Pilih minimal satu kunci jawaban benar.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const payload = {
        subtest: draft.subtest,
        type: draft.type,
        stem: draft.stem,
        choices: draft.type === 'short' ? null : draft.choices,
        answer: draft.type === 'short'
          ? draft.answer
          : draft.type === 'multiple'
            ? draft.answer.map(String)
            : String(draft.answer),
        explain: draft.explain,
        imageUrl: draft.imageUrl,
      }

      if (draft.id) {
        const data = await updateAdminQuestion(draft.id, payload)
        const saved = data.question
        await loadQuestions()
        setDraft(null)
        setMessage(`Soal ${saved.id} berhasil disimpan.`)
      } else {
        const data = await createAdminQuestion({
          ...payload,
          tryoutId: selectedTryout.id,
        })
        const saved = data.question
        await Promise.all([loadQuestions(), loadTryouts(true)])
        setDraft(null)
        setMessage(`Soal ${saved.id} berhasil ditambahkan ke ${selectedTryout.title}.`)
      }
    } catch (err) {
      setFormError(apiErrorMessage(err, 'Gagal menyimpan soal.'))
    } finally {
      setSaving(false)
    }
  }

  const isMultiple = draft?.type === 'multiple'
  const isDataImage = !!draft?.imageUrl?.startsWith('data:')

  if (!selectedTryout) {
    return (
      <>
        {message && <div className="saved" role="status" style={{ marginBottom: 12 }}>{message}</div>}

        {tryoutDraft && (
          <div className="glass-card panel q-editor">
            <div className="panel-head">
              <h2>Tambah tryout baru</h2>
              <span className="hint" style={{ marginTop: 0 }}>Soal bisa ditambahkan setelah tryout dibuat</span>
            </div>
            <form onSubmit={saveTryout} className="q-form">
              <label htmlFor="t-title">Judul tryout</label>
              <input
                id="t-title"
                type="text"
                value={tryoutDraft.title}
                onChange={e => setTryoutField('title', e.target.value)}
                placeholder="Contoh: Simulasi UTBK 4"
                maxLength={150}
                required
              />

              <label htmlFor="t-type">Tipe tryout</label>
              <select
                id="t-type"
                value={tryoutDraft.type}
                onChange={e => setTryoutField('type', e.target.value)}
              >
                <option value="utbk">Simulasi UTBK (paket lengkap)</option>
                <option value="subtest">Kuis per subtes</option>
              </select>

              {tryoutDraft.type === 'subtest' && (
                <>
                  <label htmlFor="t-subtest">Subtes</label>
                  <select
                    id="t-subtest"
                    value={tryoutDraft.subtest}
                    onChange={e => setTryoutField('subtest', e.target.value)}
                  >
                    {Object.entries(SUBTESTS).map(([code, name]) => (
                      <option key={code} value={code}>{code} - {name}</option>
                    ))}
                  </select>
                </>
              )}

              <label htmlFor="t-duration">Durasi (menit)</label>
              <input
                id="t-duration"
                type="number"
                min="1"
                max="360"
                step="1"
                value={tryoutDraft.durationMinutes}
                onChange={e => setTryoutField('durationMinutes', e.target.value)}
                required
              />

              <label className="q-check-row" htmlFor="t-premium">
                <input
                  id="t-premium"
                  type="checkbox"
                  checked={tryoutDraft.premium}
                  onChange={e => setTryoutField('premium', e.target.checked)}
                />
                <span>Khusus akun Premium</span>
              </label>

              <label htmlFor="t-desc">Deskripsi (opsional)</label>
              <textarea
                id="t-desc"
                rows={3}
                value={tryoutDraft.desc}
                onChange={e => setTryoutField('desc', e.target.value)}
                maxLength={500}
                placeholder="Deskripsi singkat isi tryout"
              />

              {tryoutFormError && <div className="error" role="alert">{tryoutFormError}</div>}

              <div className="form-actions">
                <button className="btn btn-primary" type="submit" disabled={savingTryout}>
                  {savingTryout ? 'Menyimpan...' : 'Simpan tryout'}
                </button>
                <button
                  type="button"
                  className="btn btn-glass"
                  onClick={() => { setTryoutDraft(null); setTryoutFormError('') }}
                  disabled={savingTryout}
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="glass-card panel">
          <div className="q-toolbar">
            <div className="q-toolbar-title">
              <strong>Daftar Tryout</strong>
              <span className="hint" style={{ marginTop: 0 }}>
                Klik tryout untuk melihat dan mengelola soalnya.
              </span>
            </div>
            <div className="admin-actions" style={{ marginLeft: 'auto' }}>
              <button className="btn btn-primary" type="button" onClick={openTryoutCreate}>
                + Tambah tryout
              </button>
              <button
                className="btn btn-glass"
                type="button"
                onClick={() => loadTryouts()}
                disabled={loadingTryouts}
              >
                {loadingTryouts ? 'Memuat...' : 'Muat ulang'}
              </button>
            </div>
          </div>

          {tryoutError && <div className="error" role="alert">{tryoutError}</div>}

          {loadingTryouts && tryouts.length === 0 ? (
            <p className="admin-empty">Memuat daftar tryout...</p>
          ) : tryouts.length === 0 ? (
            !tryoutError && (
              <p className="admin-empty">Belum ada tryout. Klik "+ Tambah tryout" untuk membuat.</p>
            )
          ) : (
            <div className="card-grid">
              {tryouts.map(t => (
                <button
                  key={t.id}
                  type="button"
                  className="glass-card tryout-card admin-tryout-card"
                  onClick={() => openTryout(t)}
                >
                  <span className="tc-tags">
                    <span className="badge">{t.type === 'utbk' ? 'Mirip UTBK' : 'Kuis subtes'}</span>
                    <span className={`badge ${t.premium ? 'badge-pro' : 'badge-free'}`}>
                      {t.premium ? 'Premium' : 'Gratis'}
                    </span>
                  </span>
                  <h3>{t.title}</h3>
                  <p>{t.desc || 'Tanpa deskripsi.'}</p>
                  <p className="meta">
                    {t.question_count} soal, {Math.floor(t.duration / 60)} menit
                    {t.type === 'subtest' && t.subtest ? `, ${SUBTESTS[t.subtest] || t.subtest}` : ''}
                  </p>
                  <span className="btn btn-glass btn-block">Lihat soal</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </>
    )
  }

  return (
    <>
      {message && <div className="saved" role="status" style={{ marginBottom: 12 }}>{message}</div>}

      <div className="glass-card panel q-tryout-head">
        <div className="q-toolbar" style={{ marginBottom: 0 }}>
          <button className="btn btn-glass" type="button" onClick={backToTryouts}>
            ← Semua Tryout
          </button>
          <div className="q-toolbar-title">
            <strong>{selectedTryout.title}</strong>
            <span className="hint" style={{ marginTop: 0 }}>{tryoutMeta(selectedTryout)}</span>
          </div>
        </div>
        {selectedTryout.desc && <p className="q-tryout-desc">{selectedTryout.desc}</p>}
      </div>

      {draft && (
        <div className="glass-card panel q-editor">
          <div className="panel-head">
            <h2>{draft.id ? `Edit soal ${draft.id}` : 'Tambah soal baru'}</h2>
            <span className="hint" style={{ marginTop: 0 }}>
              {draft.id
                ? `Dipakai di ${draft.tryoutCount ?? 0} tryout`
                : `Untuk tryout: ${selectedTryout.title}`}
            </span>
          </div>

          <form onSubmit={save} className="q-form">
            <label htmlFor="q-subtest">Subtes</label>
            <select id="q-subtest" value={draft.subtest} onChange={e => setField('subtest', e.target.value)}>
              {Object.entries(SUBTESTS).map(([code, name]) => (
                <option key={code} value={code}>{code} - {name}</option>
              ))}
            </select>

            {draft.id && (
              <p className="hint" style={{ marginTop: 0 }}>
                Soal ini terhubung ke {draft.tryoutCount ?? 0} tryout.
              </p>
            )}

            <label htmlFor="q-stem">Pertanyaan</label>
            <textarea
              id="q-stem"
              rows={5}
              value={draft.stem}
              onChange={e => setField('stem', e.target.value)}
              required
            />

            <label htmlFor="q-type">Tipe soal</label>
            <select id="q-type" value={draft.type} onChange={e => setType(e.target.value)}>
              {TYPE_OPTIONS.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>

            {draft.type !== 'short' && draft.choices ? (
              <div className="q-choices">
                <span className="q-label">
                  {isMultiple
                    ? 'Pilihan jawaban (centang semua kunci jawaban benar)'
                    : 'Pilihan jawaban (pilih radio untuk kunci)'}
                </span>
                {draft.choices.map((choice, index) => {
                  const checked = isMultiple
                    ? Array.isArray(draft.answer) && draft.answer.map(String).includes(String(index))
                    : String(draft.answer) === String(index)
                  return (
                    <div className="q-choice-row" key={index}>
                      <input
                        type={isMultiple ? 'checkbox' : 'radio'}
                        name={isMultiple ? undefined : 'q-answer'}
                        checked={checked}
                        onChange={() => (isMultiple
                          ? toggleMultiple(index)
                          : setField('answer', String(index)))}
                        aria-label={`Kunci jawaban ${String.fromCharCode(65 + index)}`}
                      />
                      <span className="q-choice-key">{String.fromCharCode(65 + index)}</span>
                      <input
                        type="text"
                        value={choice}
                        onChange={e => setChoice(index, e.target.value)}
                        placeholder={`Pilihan ${String.fromCharCode(65 + index)}`}
                        required
                      />
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => removeChoice(index)}
                        disabled={draft.choices.length <= 2}
                      >
                        Hapus
                      </button>
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="btn btn-glass"
                  onClick={addChoice}
                  disabled={draft.choices.length >= 6}
                >
                  Tambah pilihan
                </button>
              </div>
            ) : (
              <>
                <label htmlFor="q-answer">Kunci jawaban (isian)</label>
                <input
                  id="q-answer"
                  type="text"
                  value={draft.answer}
                  onChange={e => setField('answer', e.target.value)}
                  required
                />
              </>
            )}

            <label htmlFor="q-image-url">Gambar soal (opsional)</label>
            <input
              id="q-image-url"
              type="url"
              value={isDataImage ? '' : draft.imageUrl}
              onChange={e => setField('imageUrl', e.target.value)}
              placeholder="https://contoh.com/gambar-soal.png"
            />
            <div className="q-image-upload">
              <input
                id="q-image-file"
                type="file"
                accept="image/*"
                onChange={onImageFile}
                aria-label="Unggah file gambar soal"
              />
              <span className="hint" style={{ marginTop: 0 }}>
                Maks. 2 MB. {isDataImage ? 'Gambar sudah diunggah.' : 'Atau tempel URL gambar di atas.'}
              </span>
            </div>
            {draft.imageUrl && (
              <div className="q-image-preview">
                <img src={draft.imageUrl} alt="Pratinjau gambar soal" />
                <div className="q-image-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setField('imageUrl', '')}
                  >
                    Hapus gambar
                  </button>
                </div>
              </div>
            )}

            <label htmlFor="q-explain">Pembahasan</label>
            <textarea
              id="q-explain"
              rows={4}
              value={draft.explain}
              onChange={e => setField('explain', e.target.value)}
              required
            />

            {formError && <div className="error" role="alert">{formError}</div>}

            <div className="form-actions">
              <button className="btn btn-primary" type="submit" disabled={saving}>
                {saving
                  ? 'Menyimpan...'
                  : draft.id ? 'Simpan perubahan' : 'Simpan soal'}
              </button>
              <button type="button" className="btn btn-glass" onClick={() => setDraft(null)}>
                Batal
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="glass-card panel">
        <div className="q-toolbar">
          <input
            type="search"
            className="q-search"
            placeholder="Cari soal di tryout ini..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <select
            aria-label="Filter subtes"
            value={filterSubtest}
            onChange={e => setFilterSubtest(e.target.value)}
          >
            <option value="">Semua subtes</option>
            {Object.entries(SUBTESTS).map(([code, name]) => (
              <option key={code} value={code}>{code} - {name}</option>
            ))}
          </select>
          <button className="btn btn-primary" type="button" onClick={openCreate}>
            + Tambah soal
          </button>
          <button className="btn btn-glass" type="button" onClick={loadQuestions} disabled={loadingQuestions}>
            {loadingQuestions ? 'Memuat...' : 'Muat ulang'}
          </button>
        </div>

        {questionsError && <div className="error" role="alert">{questionsError}</div>}

        {loadingQuestions ? (
          <p className="admin-empty">Memuat soal...</p>
        ) : questions.length === 0 ? (
          !questionsError && (
            <p className="admin-empty">
              {search.trim() || filterSubtest
                ? 'Tidak ada soal yang cocok dengan filter.'
                : 'Belum ada soal pada tryout ini. Klik "+ Tambah soal" untuk menambahkan.'}
            </p>
          )
        ) : (
          <>
            <p className="hint" style={{ marginTop: 0, marginBottom: 12 }}>
              {questions.length} soal ditemukan.
            </p>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>No</th>
                    <th>ID</th>
                    <th>Subtes</th>
                    <th>Soal</th>
                    <th>Tipe</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {questions.map((q, index) => (
                    <tr key={q.id}>
                      <td>{index + 1}</td>
                      <td><strong>{q.id}</strong></td>
                      <td>{SUBTESTS[q.subtest_code] || q.subtest_code}</td>
                      <td className="q-stem-cell">
                        {preview(q.stem)}
                        {q.imageUrl && <span className="muted">Bergambar</span>}
                      </td>
                      <td>{TYPE_LABELS[q.type] || (q.choices ? 'Pilihan ganda' : 'Isian')}</td>
                      <td>
                        <button className="btn btn-glass" type="button" onClick={() => openEdit(q)}>
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  )
}
