import { useCallback, useEffect, useState } from 'react'
import {
  createAdminQuestion,
  getAdminQuestions,
  getAdminTryouts,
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
    tryoutId: '',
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
    tryoutId: '',
  }
}

function preview(text, max = 150) {
  const value = String(text ?? '')
  return value.length > max ? `${value.slice(0, max)}…` : value
}

export default function AdminQuestions() {
  const [questions, setQuestions] = useState([])
  const [tryouts, setTryouts] = useState([])
  const [filterSubtest, setFilterSubtest] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await getAdminQuestions({
        ...(filterSubtest ? { subtest: filterSubtest } : {}),
        ...(search.trim() ? { q: search.trim() } : {}),
      })
      setQuestions(data.questions || [])
    } catch (err) {
      setQuestions([])
      setError(apiErrorMessage(err, 'Gagal memuat bank soal.'))
    } finally {
      setLoading(false)
    }
  }, [filterSubtest, search])

  const loadTryouts = useCallback(async () => {
    try {
      const data = await getAdminTryouts()
      setTryouts(data.tryouts || [])
    } catch {
      setTryouts([])
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => { load() }, 250)
    return () => clearTimeout(timer)
  }, [load])

  useEffect(() => {
    const timer = setTimeout(() => { loadTryouts() }, 0)
    return () => clearTimeout(timer)
  }, [loadTryouts])

  const openCreate = () => {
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
    if (!draft) return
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
        setQuestions(prev => prev.map(q => (
          q.id === saved.id ? { ...q, ...saved, tryout_count: q.tryout_count } : q
        )))
        setDraft(null)
        setMessage(`Soal ${saved.id} berhasil disimpan.`)
      } else {
        const data = await createAdminQuestion({
          ...payload,
          tryoutId: draft.tryoutId || undefined,
        })
        const saved = data.question
        const attached = data.tryoutId ? tryouts.find(t => t.id === data.tryoutId) : null
        await Promise.all([load(), loadTryouts()])
        setDraft(null)
        setMessage(
          attached
            ? `Soal ${saved.id} berhasil ditambahkan ke ${attached.title}.`
            : `Soal ${saved.id} berhasil ditambahkan ke bank soal.`
        )
      }
    } catch (err) {
      setFormError(apiErrorMessage(err, 'Gagal menyimpan soal.'))
    } finally {
      setSaving(false)
    }
  }

  const isMultiple = draft?.type === 'multiple'
  const isDataImage = !!draft?.imageUrl?.startsWith('data:')

  return (
    <>
      {message && <div className="saved" role="status" style={{ marginBottom: 12 }}>{message}</div>}

      {draft && (
        <div className="glass-card panel q-editor">
          <div className="panel-head">
            <h2>{draft.id ? `Edit soal ${draft.id}` : 'Tambah soal baru'}</h2>
            <span className="hint" style={{ marginTop: 0 }}>
              {draft.id
                ? `Dipakai di ${draft.tryoutCount ?? 0} tryout`
                : 'ID soal dibuat otomatis'}
            </span>
          </div>

          <form onSubmit={save} className="q-form">
            <label htmlFor="q-subtest">Subtes</label>
            <select id="q-subtest" value={draft.subtest} onChange={e => setField('subtest', e.target.value)}>
              {Object.entries(SUBTESTS).map(([code, name]) => (
                <option key={code} value={code}>{code} - {name}</option>
              ))}
            </select>

            {draft.id ? (
              <p className="hint" style={{ marginTop: 0 }}>
                Soal ini terhubung ke {draft.tryoutCount ?? 0} tryout.
              </p>
            ) : (
              <>
                <label htmlFor="q-tryout">Tambahkan ke tryout (opsional)</label>
                <select
                  id="q-tryout"
                  value={draft.tryoutId}
                  onChange={e => setField('tryoutId', e.target.value)}
                >
                  <option value="">Hanya simpan di bank soal</option>
                  {tryouts.map(t => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.type === 'utbk' ? 'UTBK' : (SUBTESTS[t.subtest] || t.subtest || 'Subtes')}, {t.question_count} soal)
                    </option>
                  ))}
                </select>
              </>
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
          <input
            type="search"
            className="q-search"
            placeholder="Cari teks soal..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          <button className="btn btn-primary" type="button" onClick={openCreate}>
            + Tambah soal
          </button>
          <button className="btn btn-glass" onClick={load} disabled={loading}>
            {loading ? 'Memuat...' : 'Muat ulang'}
          </button>
        </div>

        {error && <div className="error" role="alert">{error}</div>}

        {questions.length === 0 ? (
          <p className="admin-empty">{loading ? 'Memuat soal...' : 'Tidak ada soal yang cocok.'}</p>
        ) : (
          <>
            <p className="hint" style={{ marginTop: 0, marginBottom: 12 }}>
              {questions.length} soal ditemukan.
            </p>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Subtes</th>
                    <th>Soal</th>
                    <th>Tipe</th>
                    <th>Dipakai</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {questions.map(q => (
                    <tr key={q.id}>
                      <td><strong>{q.id}</strong></td>
                      <td>{SUBTESTS[q.subtest_code] || q.subtest_code}</td>
                      <td className="q-stem-cell">
                        {preview(q.stem)}
                        {q.imageUrl && <span className="muted">Bergambar</span>}
                      </td>
                      <td>{TYPE_LABELS[q.type] || (q.choices ? 'Pilihan ganda' : 'Isian')}</td>
                      <td>{q.tryout_count} tryout</td>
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
