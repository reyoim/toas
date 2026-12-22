const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const ONE_DAY = 24 * 60 * 60 * 1000
const MAX_SCAN_ENTRIES = 300000
const MAX_SCAN_MS = 45000

function getTempTargets() {
  const targets = []
  const userTemp = path.resolve(os.tmpdir())
  if (userTemp) targets.push({ id: 'user-temp', name: '用户临时文件', path: userTemp })
  const winTemp = process.env.SystemRoot ? path.join(process.env.SystemRoot, 'Temp') : 'C:\\Windows\\Temp'
  if (path.resolve(winTemp) !== userTemp) targets.push({ id: 'windows-temp', name: '系统临时文件', path: winTemp })
  return targets
}

function summarizeScan(items) {
  const totalSize = items.reduce((sum, item) => sum + (item.size || 0), 0)
  return { totalSize, count: items.length }
}

async function scanDirectory(dir, options = {}) {
  const root = path.resolve(String(dir || ''))
  const maxEntries = Number(options.maxEntries) || MAX_SCAN_ENTRIES
  const maxMs = Number(options.maxMs) || MAX_SCAN_MS
  const startedAt = Date.now()
  let entries = 0
  let truncated = false
  const stack = [root]
  const files = []
  const dirs = []
  while (stack.length) {
    if (Date.now() - startedAt > maxMs || entries >= maxEntries) {
      truncated = true
      break
    }
    const current = stack.pop()
    let list
    try {
      list = await fs.promises.readdir(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of list) {
      entries += 1
      if (entries >= maxEntries) {
        truncated = true
        break
      }
      const fullPath = path.join(current, entry.name)
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        stack.push(fullPath)
        dirs.push(fullPath)
        continue
      }
      if (!entry.isFile()) continue
      try {
        const stat = await fs.promises.stat(fullPath)
        files.push({ path: fullPath, size: stat.size, mtimeMs: stat.mtimeMs })
      } catch {
        // 忽略无权限/临时消失的文件
      }
    }
  }
  return { files, dirs, entries, truncated, elapsedMs: Date.now() - startedAt }
}

async function scanTempFiles() {
  const targets = getTempTargets()
  const result = []
  let totalSize = 0
  let totalCount = 0
  for (const target of targets) {
    const scan = await scanDirectory(target.path, { maxEntries: 120000, maxMs: 25000 })
    const cleanable = scan.files.filter((item) => Date.now() - item.mtimeMs >= ONE_DAY)
    const size = cleanable.reduce((sum, item) => sum + item.size, 0)
    totalSize += size
    totalCount += cleanable.length
    result.push({
      id: target.id,
      name: target.name,
      path: target.path,
      exists: fs.existsSync(target.path),
      totalSize: scan.files.reduce((sum, item) => sum + item.size, 0),
      totalCount: scan.files.length,
      cleanableSize: size,
      cleanableCount: cleanable.length,
      truncated: scan.truncated
    })
  }
  return {
    ok: true,
    targets: result,
    totalSize,
    totalCount,
    olderThanHours: 24,
    note: '仅统计超过 24 小时未修改的临时文件，正在使用或被占用的文件会自动跳过'
  }
}

async function cleanTempFiles(payload = {}) {
  const ids = Array.isArray(payload.ids) && payload.ids.length ? new Set(payload.ids) : null
  const targets = getTempTargets().filter((target) => !ids || ids.has(target.id))
  let freedBytes = 0
  let deletedCount = 0
  let skippedCount = 0
  for (const target of targets) {
    const scan = await scanDirectory(target.path, { maxEntries: 120000, maxMs: 25000 })
    const cleanable = scan.files.filter((item) => Date.now() - item.mtimeMs >= ONE_DAY)
    for (const file of cleanable) {
      try {
        await fs.promises.unlink(file.path)
        freedBytes += file.size
        deletedCount += 1
      } catch {
        skippedCount += 1
      }
    }
    const dirs = scan.dirs.slice().sort((a, b) => b.length - a.length)
    for (const dir of dirs) {
      try {
        const remain = await fs.promises.readdir(dir)
        if (!remain.length) await fs.promises.rmdir(dir)
      } catch {
        // 非空或无权限的目录保留
      }
    }
  }
  return { ok: true, freedBytes, deletedCount, skippedCount, targets: targets.map((item) => item.name) }
}

async function findLargeFiles(payload = {}) {
  let dir = String(payload.dir || '').trim()
  if (!dir) {
    try { dir = require('electron').app.getPath('downloads') } catch { dir = os.homedir() }
  }
  if (payload.dir && !path.isAbsolute(dir)) return { ok: false, error: '请输入绝对路径' }
  if (!fs.existsSync(dir)) return { ok: false, error: '目录不存在' }
  const minSizeMb = Math.max(1, Number(payload.minSizeMb) || 100)
  const limit = Math.min(500, Math.max(10, Number(payload.limit) || 100))
  const scan = await scanDirectory(dir, { maxEntries: MAX_SCAN_ENTRIES, maxMs: MAX_SCAN_MS })
  const minBytes = minSizeMb * 1024 * 1024
  const files = scan.files
    .filter((item) => item.size >= minBytes)
    .sort((a, b) => b.size - a.size)
    .slice(0, limit)
    .map((item) => ({ ...item, modifiedAt: new Date(item.mtimeMs).toISOString() }))
  return {
    ok: true,
    dir: path.resolve(dir),
    minSizeMb,
    files,
    totalMatched: scan.files.filter((item) => item.size >= minBytes).length,
    scannedCount: scan.files.length,
    truncated: scan.truncated,
    elapsedMs: scan.elapsedMs
  }
}

function buildDirectoryUsage(root, scan) {
  const totalSize = scan.files.reduce((sum, item) => sum + item.size, 0)
  const topLevel = new Map()
  const extensions = new Map()
  for (const file of scan.files) {
    const relative = path.relative(root, file.path)
    const first = relative.split(path.sep)[0] || path.basename(file.path)
    const bucket = topLevel.get(first) || { name: first, size: 0, count: 0, isFile: !relative.includes(path.sep) }
    bucket.size += file.size
    bucket.count += 1
    topLevel.set(first, bucket)
    const ext = path.extname(file.path).toLowerCase() || '(无扩展名)'
    const extBucket = extensions.get(ext) || { ext, size: 0, count: 0 }
    extBucket.size += file.size
    extBucket.count += 1
    extensions.set(ext, extBucket)
  }
  const largestFiles = scan.files
    .slice()
    .sort((a, b) => b.size - a.size)
    .slice(0, 20)
    .map((item) => ({ path: item.path, relative: path.relative(root, item.path), size: item.size, mtimeMs: item.mtimeMs }))
  return {
    ok: true,
    dir: root,
    totalSize,
    fileCount: scan.files.length,
    dirCount: scan.dirs.length,
    truncated: scan.truncated,
    elapsedMs: scan.elapsedMs,
    children: Array.from(topLevel.values()).sort((a, b) => b.size - a.size).slice(0, 30),
    extensions: Array.from(extensions.values()).sort((a, b) => b.size - a.size).slice(0, 15),
    largestFiles
  }
}

async function analyzeDirectory(payload = {}) {
  const dir = String(payload.dir || '').trim()
  if (!dir || !path.isAbsolute(dir)) return { ok: false, error: '请输入绝对路径' }
  if (!fs.existsSync(dir)) return { ok: false, error: '目录不存在' }
  const stat = await fs.promises.stat(dir)
  if (!stat.isDirectory()) return { ok: false, error: '目标不是目录' }
  const scan = await scanDirectory(dir)
  return buildDirectoryUsage(path.resolve(dir), scan)
}

module.exports = {
  getTempTargets,
  summarizeScan,
  scanDirectory,
  scanTempFiles,
  cleanTempFiles,
  findLargeFiles,
  analyzeDirectory,
  buildDirectoryUsage,
  ONE_DAY
}
