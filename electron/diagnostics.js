const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const JSZip = require('jszip')

const SENSITIVE_KEY = /(api[-_]?key|apikey|token|password|passwd|secret|authorization|cookie|credential|privatekey|smtp.*pass|^pass$)/i

function redactValue(value, key = '', depth = 0) {
  if (depth > 8) return '[depth-limit]'
  if (SENSITIVE_KEY.test(key)) {
    return value ? '***REDACTED***' : ''
  }
  if (Array.isArray(value)) return value.slice(0, 200).map((item) => redactValue(item, '', depth + 1))
  if (value && typeof value === 'object') {
    const result = {}
    for (const [childKey, childValue] of Object.entries(value)) {
      result[childKey] = redactValue(childValue, childKey, depth + 1)
    }
    return result
  }
  if (typeof value === 'string' && value.length > 4000) return `${value.slice(0, 4000)}...[truncated]`
  return value
}

function listDataFiles(dataDir) {
  try {
    return fs.readdirSync(dataDir, { withFileTypes: true }).slice(0, 400).map((entry) => {
      const fullPath = path.join(dataDir, entry.name)
      try {
        const stat = fs.statSync(fullPath)
        return { name: entry.name, type: entry.isDirectory() ? 'dir' : 'file', size: stat.size, modifiedAt: stat.mtime.toISOString() }
      } catch {
        return { name: entry.name, type: entry.isDirectory() ? 'dir' : 'file' }
      }
    })
  } catch {
    return []
  }
}

async function createDiagnosticsBundle(payload = {}) {
  const {
    app,
    getDataDir,
    getSettings,
    getStatus,
    getSystemInfo,
    getExtraSummary,
    errorLogger
  } = payload
  const now = new Date()
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`
  const logFile = errorLogger?.getLogFile?.() || ''
  const dataDir = getDataDir ? getDataDir() : ''
  const recentErrors = errorLogger?.readRecent ? errorLogger.readRecent(500) : ''
  const settings = getSettings ? getSettings() : {}
  const status = getStatus ? getStatus() : null
  const systemInfo = getSystemInfo ? getSystemInfo() : {}
  let extra = {}
  try {
    extra = getExtraSummary ? getExtraSummary() : {}
  } catch {
    extra = {}
  }

  const meta = {
    generatedAt: now.toISOString(),
    app: {
      name: app?.getName?.() || 'ToAS工具箱',
      version: app?.getVersion?.() || '',
      packaged: Boolean(app?.isPackaged)
    },
    runtime: {
      electron: process.versions.electron,
      chrome: process.versions.chrome,
      node: process.versions.node,
      platform: process.platform,
      arch: process.arch,
      release: os.release(),
      hostname: os.hostname()
    },
    paths: {
      dataDir,
      userData: app?.getPath?.('userData') || '',
      logFile
    },
    summary: extra
  }

  const zip = new JSZip()
  zip.file('meta.json', JSON.stringify(meta, null, 2))
  zip.file('settings.redacted.json', JSON.stringify(redactValue(settings), null, 2))
  zip.file('system-info.json', JSON.stringify({ status, systemInfo, redacted: false }, null, 2))
  zip.file('data-files.json', JSON.stringify(listDataFiles(dataDir), null, 2))
  if (recentErrors) zip.file('error.log', recentErrors)
  else zip.file('error.log', '（暂无错误日志）\n')

  const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } })
  const options = {
    title: '导出诊断包',
    defaultPath: path.join(app?.getPath?.('downloads') || os.homedir(), `toas-diagnostic-${stamp}.zip`),
    filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }]
  }
  const dialogResult = payload.parent
    ? await payload.dialog.showSaveDialog(payload.parent, options)
    : await payload.dialog.showSaveDialog(options)
  if (dialogResult.canceled || !dialogResult.filePath) return { ok: false, canceled: true }
  await fs.promises.writeFile(dialogResult.filePath, buffer)
  return { ok: true, path: dialogResult.filePath, size: buffer.length }
}

module.exports = { redactValue, listDataFiles, createDiagnosticsBundle }
