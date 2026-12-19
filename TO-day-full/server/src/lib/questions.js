export const QUESTION_TYPES = ['single', 'multiple', 'short']

const IMAGE_URL_RE = /^https?:\/\/\S+$/i
const IMAGE_DATA_RE = /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/]+={0,2}$/i
const MAX_IMAGE_LENGTH = 4 * 1024 * 1024

export function parseJsonArray(value) {
  if (Array.isArray(value)) return value
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function parseQuestionChoices(value) {
  const choices = parseJsonArray(value)
  if (!choices) return null
  return choices.map(choice => String(choice ?? '').trim())
}

export function resolveQuestionType(row) {
  const choices = parseQuestionChoices(row?.choices)
  if (!choices) return 'short'
  return row?.question_type === 'multiple' ? 'multiple' : 'single'
}

export function parseChoiceIndexes(value) {
  if (Array.isArray(value)) {
    return value.map(item => String(item).trim()).filter(item => /^\d+$/.test(item))
  }
  if (typeof value !== 'string') return []
  const trimmed = value.trim()
  if (!trimmed) return []
  if (trimmed.startsWith('[')) {
    const array = parseJsonArray(trimmed)
    if (!array) return []
    return array.map(item => String(item).trim()).filter(item => /^\d+$/.test(item))
  }
  return /^\d+$/.test(trimmed) ? [trimmed] : []
}

function normalizeShort(value) {
  return String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
}

export function isCorrect(question, given) {
  const type = resolveQuestionType(question)
  if (type === 'short') {
    return normalizeShort(given) === normalizeShort(question.answer)
  }
  if (type === 'multiple') {
    const key = [...new Set(parseChoiceIndexes(question.answer))].sort()
    const mine = [...new Set(parseChoiceIndexes(given))].sort()
    return key.length > 0 && key.length === mine.length && key.every((value, index) => value === mine[index])
  }
  if (given === undefined || given === null || String(given) === '') return false
  return String(given) === String(question.answer)
}

function validateImageUrl(value) {
  if (value === undefined || value === null) return { imageUrl: null }
  if (typeof value !== 'string') return { error: 'URL gambar tidak valid.' }
  const imageUrl = value.trim()
  if (!imageUrl) return { imageUrl: null }
  if (imageUrl.length > MAX_IMAGE_LENGTH) {
    return { error: 'Gambar terlalu besar. Maksimal sekitar 3 MB.' }
  }
  if (!IMAGE_URL_RE.test(imageUrl) && !IMAGE_DATA_RE.test(imageUrl)) {
    return { error: 'Gambar harus berupa URL http(s) atau file gambar yang diunggah.' }
  }
  return { imageUrl }
}

export function normalizeQuestionInput(body) {
  const subtest = typeof body?.subtest === 'string' ? body.subtest.trim().toUpperCase() : ''
  const stem = typeof body?.stem === 'string' ? body.stem.trim() : ''
  const explain = typeof body?.explain === 'string' ? body.explain.trim() : ''

  if (!subtest) return { error: 'Subtes wajib dipilih.' }
  if (!stem) return { error: 'Teks soal wajib diisi.' }
  if (stem.length > 10000) return { error: 'Teks soal terlalu panjang.' }
  if (!explain) return { error: 'Pembahasan wajib diisi.' }
  if (explain.length > 10000) return { error: 'Pembahasan terlalu panjang.' }

  let type = typeof body?.type === 'string' ? body.type.trim().toLowerCase() : ''
  if (!type) {
    if (Array.isArray(body?.choices)) {
      type = Array.isArray(body?.answer) ? 'multiple' : 'single'
    } else if (typeof body?.answer === 'string' && body.answer.trim()) {
      type = 'short'
    }
  }
  if (!QUESTION_TYPES.includes(type)) {
    return { error: 'Tipe soal tidak valid.' }
  }

  let choices = null
  if (type !== 'short') {
    if (!Array.isArray(body?.choices)) return { error: 'Pilihan jawaban wajib diisi.' }
    choices = body.choices.map(choice => String(choice ?? '').trim())
    if (choices.length < 2) return { error: 'Pilihan ganda minimal 2 opsi.' }
    if (choices.length > 6) return { error: 'Pilihan ganda maksimal 6 opsi.' }
    if (choices.some(choice => !choice)) return { error: 'Semua pilihan jawaban wajib diisi.' }
  }

  let answer
  if (type === 'short') {
    answer = String(body?.answer ?? '').trim()
    if (!answer) return { error: 'Kunci jawaban isian wajib diisi.' }
  } else if (type === 'single') {
    const raw = body?.answer
    if (raw === '' || raw === null || raw === undefined) {
      return { error: 'Kunci jawaban wajib dipilih.' }
    }
    const index = Number(raw)
    if (!Number.isInteger(index) || index < 0 || index >= choices.length) {
      return { error: 'Kunci jawaban tidak valid.' }
    }
    answer = String(index)
  } else {
    const raw = Array.isArray(body?.answer) ? body.answer : parseJsonArray(body?.answer)
    if (!raw || raw.length === 0) return { error: 'Pilih minimal satu kunci jawaban benar.' }
    const indexes = raw.map(value => Number(value))
    if (indexes.some(index => !Number.isInteger(index) || index < 0 || index >= choices.length)) {
      return { error: 'Kunci jawaban tidak valid.' }
    }
    answer = JSON.stringify([...new Set(indexes)].sort((a, b) => a - b))
  }

  const image = validateImageUrl(body?.imageUrl)
  if (image.error) return { error: image.error }

  return {
    data: {
      subtest,
      stem,
      explain,
      choices,
      answer,
      type,
      imageUrl: image.imageUrl,
    },
  }
}
