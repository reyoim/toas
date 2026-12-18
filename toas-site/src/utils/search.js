export function normalizeSearchText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFKC')
}

export function tokenizeSearchQuery(query) {
  return normalizeSearchText(query)
    .split(/\s+/)
    .filter(Boolean)
}

export function scoreSearchField(text, token) {
  const value = normalizeSearchText(text)
  if (!value || !token) return 0
  if (value === token) return 120
  if (value.startsWith(token)) return 90
  const index = value.indexOf(token)
  if (index >= 0) {
    const prev = index > 0 ? value[index - 1] : ''
    return index === 0 || /[\s\-_/·.,，。:：|（）()]/.test(prev) ? 70 : 45
  }
  let cursor = 0
  for (let i = 0; i < value.length && cursor < token.length; i += 1) {
    if (value[i] === token[cursor]) cursor += 1
  }
  if (cursor === token.length) return 20
  return 0
}

export function scoreSearchItem(tokens, fields) {
  if (!Array.isArray(tokens) || !tokens.length) return 0
  let total = 0
  for (const token of tokens) {
    let best = 0
    for (const field of fields || []) {
      if (!field || field.text === undefined || field.text === null) continue
      const text = Array.isArray(field.text) ? field.text.join(' ') : field.text
      const score = scoreSearchField(text, token) * (field.weight ?? 1)
      if (score > best) best = score
    }
    if (!best) return -1
    total += best
  }
  return total
}

export function filterSearchItems(items, query, getFields) {
  const list = Array.isArray(items) ? items : []
  const tokens = tokenizeSearchQuery(query)
  if (!tokens.length) return list.slice()
  return list
    .map((item, index) => ({ item, index, score: scoreSearchItem(tokens, getFields(item)) }))
    .filter((entry) => entry.score >= 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((entry) => entry.item)
}
