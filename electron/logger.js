const fs = require('node:fs')
const path = require('node:path')

const MAX_LOG_BYTES = 1024 * 1024

function createErrorLogger(options = {}) {
  const getLogFile = options.getLogFile
  const maxBytes = Number(options.maxBytes) || MAX_LOG_BYTES
  let installed = false
  let originalConsoleError = null

  function append(level, scope, message, meta) {
    if (level !== 'error') return
    try {
      const filePath = getLogFile()
      if (!filePath) return
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      try {
        const stat = fs.statSync(filePath)
        if (stat.size > maxBytes) {
          const rotated = `${filePath}.1`
          try { fs.rmSync(rotated, { force: true }) } catch { /* ignore */ }
          fs.renameSync(filePath, rotated)
        }
      } catch {
        // 文件不存在时忽略
      }
      const errorText = message instanceof Error ? `${message.name}: ${message.message}\n${message.stack || ''}` : String(message ?? '')
      const extra = meta === undefined ? '' : ` ${safeJson(meta)}`
      const line = `[${new Date().toISOString()}] [ERROR] [${scope || 'app'}] ${errorText}${extra}\n`
      fs.appendFileSync(filePath, line, 'utf8')
    } catch {
      // 日志写入失败不能影响主流程
    }
  }

  function error(scope, message, meta) {
    append('error', scope, message, meta)
  }

  function readRecent(maxLines = 300) {
    try {
      const filePath = getLogFile()
      if (!filePath || !fs.existsSync(filePath)) return ''
      const content = fs.readFileSync(filePath, 'utf8')
      const lines = content.trimEnd().split(/\r?\n/)
      return lines.slice(-Math.max(1, maxLines)).join('\n')
    } catch {
      return ''
    }
  }

  function installConsoleErrorHook() {
    if (installed) return
    installed = true
    originalConsoleError = console.error.bind(console)
    console.error = (...args) => {
      try {
        const text = args.map((item) => (item instanceof Error ? item.stack || item.message : typeof item === 'string' ? item : safeJson(item))).join(' ')
        append('error', 'console', text)
      } catch {
        // ignore
      }
      originalConsoleError(...args)
    }
  }

  function installProcessHooks() {
    process.on('uncaughtException', (error) => {
      append('error', 'uncaughtException', error instanceof Error ? error : String(error))
    })
    process.on('unhandledRejection', (reason) => {
      append('error', 'unhandledRejection', reason instanceof Error ? reason : String(reason))
    })
  }

  return {
    error,
    readRecent,
    installConsoleErrorHook,
    installProcessHooks,
    getLogFile
  }
}

function safeJson(value) {
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

module.exports = { createErrorLogger, safeJson }
