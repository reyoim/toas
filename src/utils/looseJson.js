// 宽松 JSON 解析：兼容未加引号的键名、单引号字符串、尾随逗号与注释
function buildSyntaxError(source, index, message) {
  const safeIndex = Math.max(0, Math.min(index, source.length))
  const before = source.slice(0, safeIndex)
  const lines = before.split('\n')
  const line = lines.length
  const column = lines[lines.length - 1].length + 1
  return new SyntaxError(`${message}（第 ${line} 行第 ${column} 列）`)
}

export function parseLooseJson(input) {
  const source = String(input ?? '')
  let index = 0

  function fail(message, at = index) {
    throw buildSyntaxError(source, at, message)
  }

  function skipIgnored() {
    while (index < source.length) {
      const ch = source[index]
      if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v' || ch === '\uFEFF') {
        index += 1
        continue
      }
      if (ch === '/' && source[index + 1] === '/') {
        index += 2
        while (index < source.length && source[index] !== '\n' && source[index] !== '\r') index += 1
        continue
      }
      if (ch === '/' && source[index + 1] === '*') {
        index += 2
        const end = source.indexOf('*/', index)
        if (end < 0) fail('块注释未闭合', index)
        index = end + 2
        continue
      }
      break
    }
  }

  function parseString() {
    const quote = source[index]
    const start = index
    index += 1
    let result = ''
    while (index < source.length) {
      const ch = source[index]
      if (ch === quote) {
        index += 1
        return result
      }
      if (ch === '\\') {
        index += 1
        if (index >= source.length) fail('字符串转义不完整', start)
        const esc = source[index]
        index += 1
        if (esc === 'n') result += '\n'
        else if (esc === 'r') result += '\r'
        else if (esc === 't') result += '\t'
        else if (esc === 'b') result += '\b'
        else if (esc === 'f') result += '\f'
        else if (esc === 'v') result += '\v'
        else if (esc === '0') result += '\0'
        else if (esc === 'x') {
          const hex = source.slice(index, index + 2)
          if (!/^[0-9a-fA-F]{2}$/.test(hex)) fail('无效的十六进制转义', index)
          result += String.fromCharCode(Number.parseInt(hex, 16))
          index += 2
        } else if (esc === 'u') {
          if (source[index] === '{') {
            const end = source.indexOf('}', index + 1)
            const hex = end > 0 ? source.slice(index + 1, end) : ''
            if (!/^[0-9a-fA-F]{1,6}$/.test(hex)) fail('无效的 Unicode 转义', index)
            const codePoint = Number.parseInt(hex, 16)
            if (codePoint > 0x10ffff) fail('无效的 Unicode 码点', index)
            result += String.fromCodePoint(codePoint)
            index = end + 1
          } else {
            const hex = source.slice(index, index + 4)
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('无效的 Unicode 转义', index)
            result += String.fromCharCode(Number.parseInt(hex, 16))
            index += 4
          }
        } else if (esc === '\n') {
          // 续行反斜杠
        } else if (esc === '\r') {
          if (source[index] === '\n') index += 1
        } else {
          result += esc
        }
        continue
      }
      if (ch === '\n' || ch === '\r') fail('字符串未闭合', start)
      result += ch
      index += 1
    }
    fail('字符串未闭合', start)
    return result
  }

  function parseNumber() {
    const match = source.slice(index).match(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/)
    if (!match) fail('无效的数字')
    const start = index
    index += match[0].length
    const value = Number(match[0])
    if (!Number.isFinite(value)) fail('数字超出范围', start)
    return value
  }

  function parseIdentifier() {
    const match = source.slice(index).match(/^[A-Za-z_$][A-Za-z0-9_$]*/)
    if (!match) return null
    index += match[0].length
    return match[0]
  }

  function parseKey() {
    skipIgnored()
    const ch = source[index]
    if (ch === '"' || ch === "'") return parseString()
    const ident = parseIdentifier()
    if (ident) return ident
    const start = index
    while (index < source.length) {
      const current = source[index]
      if (current === ':' || current === ',' || current === '}' || current === '\n' || current === '\r') break
      index += 1
    }
    const key = source.slice(start, index).trim()
    if (!key) fail('缺少对象的键名', start)
    return key
  }

  function parseObject() {
    index += 1
    const result = {}
    skipIgnored()
    if (source[index] === '}') {
      index += 1
      return result
    }
    while (index < source.length) {
      skipIgnored()
      if (source[index] === '}') {
        index += 1
        return result
      }
      const key = parseKey()
      skipIgnored()
      if (source[index] !== ':') fail('对象的键后缺少冒号')
      index += 1
      skipIgnored()
      if (index >= source.length || source[index] === '}' || source[index] === ',') fail('冒号后缺少值')
      result[key] = parseValue()
      skipIgnored()
      const ch = source[index]
      if (ch === ',') {
        index += 1
        skipIgnored()
        if (source[index] === '}') {
          index += 1
          return result
        }
        continue
      }
      if (ch === '}') {
        index += 1
        return result
      }
      fail('对象中缺少逗号或右花括号')
    }
    fail('对象未闭合')
    return result
  }

  function parseArray() {
    index += 1
    const result = []
    skipIgnored()
    if (source[index] === ']') {
      index += 1
      return result
    }
    while (index < source.length) {
      skipIgnored()
      if (source[index] === ']') {
        index += 1
        return result
      }
      result.push(parseValue())
      skipIgnored()
      const ch = source[index]
      if (ch === ',') {
        index += 1
        skipIgnored()
        if (source[index] === ']') {
          index += 1
          return result
        }
        continue
      }
      if (ch === ']') {
        index += 1
        return result
      }
      fail('数组中缺少逗号或右方括号')
    }
    fail('数组未闭合')
    return result
  }

  function parseValue() {
    skipIgnored()
    if (index >= source.length) fail('内容不完整')
    const ch = source[index]
    if (ch === '{') return parseObject()
    if (ch === '[') return parseArray()
    if (ch === '"' || ch === "'") return parseString()
    if (ch === '-' || ch === '+' || ch === '.' || (ch >= '0' && ch <= '9')) return parseNumber()
    const ident = parseIdentifier()
    if (ident) {
      if (ident === 'true') return true
      if (ident === 'false') return false
      if (ident === 'null' || ident === 'undefined') return null
      if (ident === 'NaN' || ident === 'Infinity') return null
      fail(`无法识别的值：${ident}`, index - ident.length)
    }
    fail('无法识别的内容')
    return null
  }

  skipIgnored()
  // 兼容直接粘贴带变量声明的 JS 配置片段，如 export const NAV_PAGES = [...]
  const declaration = source.slice(index).match(
    /^(?:export\s+default\s+|(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*\s*=\s*|module\.exports\s*=\s*)/
  )
  if (declaration) {
    index += declaration[0].length
    skipIgnored()
  }
  if (index >= source.length) fail('内容为空')
  const values = [parseValue()]
  skipIgnored()
  while (index < source.length) {
    // 兼容从代码中复制的对象片段：允许末尾逗号/分号，也允许逗号分隔的多个对象合并为数组
    let separated = false
    while (source[index] === ',' || source[index] === ';') {
      separated = true
      index += 1
      skipIgnored()
    }
    if (index >= source.length) break
    if (!separated) fail('存在多余内容')
    values.push(parseValue())
    skipIgnored()
  }
  return values.length === 1 ? values[0] : values
}
