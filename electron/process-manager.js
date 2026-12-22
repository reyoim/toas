const os = require('node:os')
const { runPowerShell, runElevatedPowerShell } = require('./win-utils')

const PROTECTED_NAMES = new Set([
  'system',
  'idle',
  'registry',
  'memory compression',
  'smss',
  'csrss',
  'wininit',
  'services',
  'lsass',
  'winlogon',
  'dwm'
])

const PROCESS_SCRIPT = [
  '$items = Get-Process | ForEach-Object {',
  '  $p = $_',
  "  $path = ''; try { $path = $p.Path } catch {}",
  "  $start = ''; try { $start = $p.StartTime.ToString('o') } catch {}",
  "  $cpu = $null; try { $cpu = [double]$p.CPU } catch {}",
  '  [pscustomobject]@{',
  '    pid = $p.Id',
  '    name = $p.ProcessName',
  '    path = $path',
  '    memory = [int64]$p.WorkingSet64',
  '    privateMemory = [int64]$p.PrivateMemorySize64',
  '    startTime = $start',
  '    cpuSeconds = $cpu',
  '    handles = $p.HandleCount',
  '    threads = @($p.Threads).Count',
  '  }',
  '}',
  "$items | ConvertTo-Json -Compress -Depth 3"
].join('\n')

function parseProcessList(output) {
  const text = String(output || '').trim()
  if (!text) return []
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    return []
  }
  const list = Array.isArray(parsed) ? parsed : [parsed]
  return list
    .filter((item) => item && Number.isFinite(Number(item.pid)))
    .map((item) => ({
      pid: Number(item.pid),
      name: String(item.name || ''),
      path: String(item.path || ''),
      memory: Number(item.memory) || 0,
      privateMemory: Number(item.privateMemory) || 0,
      startTime: String(item.startTime || ''),
      cpuSeconds: item.cpuSeconds === null || item.cpuSeconds === undefined ? null : Number(item.cpuSeconds),
      handles: Number(item.handles) || 0,
      threads: Number(item.threads) || 0
    }))
}

async function takeSnapshot() {
  const startedAt = Date.now()
  const result = await runPowerShell(PROCESS_SCRIPT, 20000)
  const elapsedMs = Date.now() - startedAt
  if (result.code !== 0 && !result.stdout.trim()) {
    throw new Error(result.stderr || result.error?.message || '读取进程列表失败')
  }
  return { at: Date.now(), elapsedMs, list: parseProcessList(result.stdout) }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function listProcesses(payload = {}) {
  const sortBy = payload.sortBy === 'memory' ? 'memory' : 'cpu'
  try {
    const first = await takeSnapshot()
    await sleep(600)
    const second = await takeSnapshot()
    const intervalSeconds = Math.max(0.2, (second.at - first.at) / 1000)
    const previous = new Map(first.list.map((item) => [item.pid, item]))
    const cores = Math.max(1, os.cpus().length)
    const list = second.list.map((item) => {
      const prev = previous.get(item.pid)
      let cpuPercent = 0
      if (prev && item.cpuSeconds !== null && prev.cpuSeconds !== null) {
        const delta = item.cpuSeconds - prev.cpuSeconds
        cpuPercent = Math.max(0, (delta / intervalSeconds / cores) * 100)
      }
      return {
        ...item,
        cpuPercent: Number(cpuPercent.toFixed(1)),
        protected: item.pid <= 4 || item.pid === process.pid || PROTECTED_NAMES.has(item.name.toLowerCase())
      }
    })
    list.sort((a, b) => {
      if (sortBy === 'memory') return b.memory - a.memory || b.cpuPercent - a.cpuPercent
      return b.cpuPercent - a.cpuPercent || b.memory - a.memory
    })
    return {
      ok: true,
      list,
      total: list.length,
      totalMemory: os.totalmem(),
      freeMemory: os.freemem(),
      cpuCount: cores,
      sortBy,
      sampledAt: new Date(second.at).toISOString()
    }
  } catch (error) {
    return { ok: false, error: error?.message || '获取进程列表失败' }
  }
}

async function killProcess(pid, options = {}) {
  const targetPid = Number(pid)
  if (!Number.isInteger(targetPid) || targetPid <= 0) return { ok: false, error: 'PID 不正确' }
  if (targetPid === process.pid) return { ok: false, error: '不能结束当前 ToAS 工具箱进程' }
  if (targetPid <= 4) return { ok: false, error: '系统核心进程无法结束' }
  const force = options.force !== false
  try {
    process.kill(targetPid, force ? 'SIGKILL' : 'SIGTERM')
    return { ok: true }
  } catch (error) {
    if (error?.code === 'ESRCH') return { ok: false, error: '进程不存在或已退出' }
  }
  const result = await runPowerShell(
    `$p = Get-Process -Id ${targetPid} -ErrorAction SilentlyContinue; if (-not $p) { 'NOT_FOUND' } elseif (@('System','Idle','csrss','wininit','services','lsass','winlogon','smss') -contains $p.ProcessName) { 'PROTECTED' } elseif (Stop-Process -Id ${targetPid} -Force -PassThru -ErrorAction SilentlyContinue) { 'OK' } else { 'FAILED' }`,
    15000
  )
  const output = result.stdout.trim()
  if (output.includes('OK')) return { ok: true }
  if (output.includes('NOT_FOUND')) return { ok: false, error: '进程不存在或已退出' }
  if (output.includes('PROTECTED')) return { ok: false, error: '该进程受系统保护，无法结束' }
  const elevatedScript = `$p = Get-Process -Id ${targetPid} -ErrorAction SilentlyContinue; if ($p) { Stop-Process -Id ${targetPid} -Force -ErrorAction Stop }`
  const elevated = await runElevatedPowerShell(elevatedScript, 60000)
  if (elevated.ok) return { ok: true, elevated: true }
  return { ok: false, error: elevated.error || '结束进程失败，可能需要管理员权限' }
}

module.exports = {
  parseProcessList,
  listProcesses,
  killProcess,
  PROTECTED_NAMES
}
