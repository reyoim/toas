const path = require('node:path')

// 把 shell 命令中的 cd 解析为新的远程工作目录，供 Tab 补全定位相对路径
function unquoteShellWord(input) {
  const text = String(input || '')
  let out = ''
  let quote = ''
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (quote) {
      if (ch === quote) {
        quote = ''
      } else if (quote === '"' && ch === '\\' && i + 1 < text.length) {
        out += text[i + 1]
        i += 1
      } else {
        out += ch
      }
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      continue
    }
    if (ch === '\\' && i + 1 < text.length) {
      out += text[i + 1]
      i += 1
      continue
    }
    out += ch
  }
  return out
}

function splitShellSegments(command) {
  const text = String(command || '')
  const segments = []
  let current = ''
  let quote = ''
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (quote) {
      current += ch
      if (ch === quote) quote = ''
      else if (ch === '\\' && quote === '"' && i + 1 < text.length) {
        current += text[i + 1]
        i += 1
      }
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      current += ch
      continue
    }
    if (ch === '\\' && i + 1 < text.length) {
      current += ch + text[i + 1]
      i += 1
      continue
    }
    if (ch === ';' || ch === '\n') {
      segments.push(current)
      current = ''
      continue
    }
    if ((ch === '&' && text[i + 1] === '&') || (ch === '|' && text[i + 1] === '|')) {
      segments.push(current)
      current = ''
      i += 1
      continue
    }
    current += ch
  }
  segments.push(current)
  return segments
}

function updateCwdFromCommand(cwd, home, command) {
  const fallbackHome = home || '/'
  let current = cwd || fallbackHome
  for (const segment of splitShellSegments(command)) {
    const trimmed = segment.replace(/\s+#.*$/, '').trim()
    const match = trimmed.match(/^(?:builtin\s+)?cd(?:\s+(.+))?$/)
    if (!match) continue
    let raw = String(match[1] || '').trim()
    if (raw.startsWith('-- ')) raw = raw.slice(3).trim()
    if (!raw) {
      current = fallbackHome
      continue
    }
    if (raw === '-' || /\$\(|`/.test(raw)) continue
    const target = unquoteShellWord(raw)
    if (!target || target === '-') continue
    let resolvedPath = target
    if (target === '~') {
      resolvedPath = fallbackHome
    } else if (target.startsWith('~/')) {
      resolvedPath = path.posix.join(fallbackHome, target.slice(2))
    } else if (target.startsWith('~')) {
      continue
    }
    if (!resolvedPath.startsWith('/')) {
      current = path.posix.resolve(current, resolvedPath)
    } else {
      current = path.posix.normalize(resolvedPath)
    }
  }
  return current
}

function parseToken(raw) {
  let value = ''
  let quote = ''
  let startedQuote = ''
  let openQuote = ''
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]
    if (quote) {
      if (ch === quote) {
        quote = ''
        continue
      }
      if (quote === '"' && ch === '\\' && i + 1 < raw.length) {
        const next = raw[i + 1]
        if ('"\\$`'.includes(next)) value += next
        else value += `\\${next}`
        i += 1
        continue
      }
      value += ch
      continue
    }
    if (ch === "'" || ch === '"') {
      if (!startedQuote && !value) startedQuote = ch
      quote = ch
      continue
    }
    if (ch === '\\' && i + 1 < raw.length) {
      value += raw[i + 1]
      i += 1
      continue
    }
    value += ch
  }
  openQuote = quote
  return { value, quote: startedQuote, openQuote }
}

function parseCompletionInput(line) {
  const text = String(line || '')
  let tokenStart = 0
  let quote = ''
  let escaped = false
  let inToken = false
  let completedTokens = 0
  let segmentCommandRaw = ''
  let segmentHasCommand = false
  const finishToken = (endIndex) => {
    const raw = text.slice(tokenStart, endIndex)
    if (!raw) return
    completedTokens += 1
    if (!segmentHasCommand) {
      segmentCommandRaw = raw
      segmentHasCommand = true
    }
  }
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (escaped) {
      escaped = false
      inToken = true
      continue
    }
    if (quote) {
      inToken = true
      if (ch === quote) quote = ''
      else if (ch === '\\' && quote === '"' && i + 1 < text.length) {
        i += 1
      }
      continue
    }
    if (ch === "'" || ch === '"') {
      quote = ch
      inToken = true
      continue
    }
    if (ch === '\\') {
      escaped = true
      inToken = true
      continue
    }
    if (ch === ';' || ch === '|' || ch === '&') {
      if (inToken) {
        finishToken(i)
        inToken = false
      }
      if ((ch === '&' && text[i + 1] === '&') || (ch === '|' && text[i + 1] === '|')) i += 1
      segmentCommandRaw = ''
      segmentHasCommand = false
      tokenStart = i + 1
      quote = ''
      continue
    }
    if (ch === '<' || ch === '>' || ch === '(' || ch === ')') {
      if (inToken) {
        finishToken(i)
        inToken = false
      }
      if (ch === '(' || ch === ')') {
        segmentCommandRaw = ''
        segmentHasCommand = false
      }
      tokenStart = i + 1
      quote = ''
      continue
    }
    if (/\s/.test(ch)) {
      if (inToken) {
        finishToken(i)
        inToken = false
      }
      tokenStart = i + 1
      quote = ''
      continue
    }
    inToken = true
  }
  const rawToken = text.slice(tokenStart)
  const currentIsCommand = !segmentHasCommand
  if (inToken && currentIsCommand) {
    segmentCommandRaw = rawToken
  }
  const token = parseToken(rawToken)
  const command = currentIsCommand ? token.value : parseToken(segmentCommandRaw).value
  return {
    start: tokenStart,
    end: text.length,
    rawToken,
    token: token.value,
    quote: token.quote,
    openQuote: token.openQuote,
    isCurrentFirstToken: currentIsCommand,
    tokenIndex: completedTokens + (inToken ? 0 : 0),
    command
  }
}

function quoteCompletionValue(value, quote) {
  const text = String(value || '')
  if (quote === "'") {
    return `'${text.replace(/'/g, "'\\''")}'`
  }
  if (quote === '"') {
    return `"${text.replace(/(["\\$`])/g, '\\$1')}"`
  }
  // 无引号输入：为空格和 shell 特殊字符补反斜杠，保留 / . - _ 等常见路径字符
  return text.replace(/([\\\s"'`$&|;<>()*?[\]{}!#])/g, '\\$1')
}

function longestCommonPrefix(values) {
  const list = (Array.isArray(values) ? values : []).map((item) => String(item ?? ''))
  if (!list.length) return ''
  let prefix = list[0]
  for (let i = 1; i < list.length; i += 1) {
    const value = list[i]
    let j = 0
    while (j < prefix.length && j < value.length && prefix[j] === value[j]) j += 1
    prefix = prefix.slice(0, j)
    if (!prefix) break
  }
  return prefix
}

module.exports = {
  unquoteShellWord,
  splitShellSegments,
  updateCwdFromCommand,
  parseCompletionInput,
  parseToken,
  quoteCompletionValue,
  longestCommonPrefix
}
