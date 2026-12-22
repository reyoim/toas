const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const net = require('node:net')
const { runFile, runPowerShell, runElevatedPowerShell, psQuote } = require('./win-utils')

function normalizeHost(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  const host = raw.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim()
  if (!/^[A-Za-z0-9._:[\]-]+$/.test(host) || host.startsWith('-')) return ''
  return host
}

function parsePingOutput(output) {
  const text = String(output || '')
  let times = Array.from(text.matchAll(/(?:time|时间)[=<]\s*(\d+)\s*ms/gi)).map((match) => Number(match[1]))
  let received = times.length
  // 系统语言导致标签乱码时，按含 TTL 的回复行提取耗时与接收数
  if (!received) {
    const replyLines = text.split(/\r?\n/).filter((line) => /TTL[=:]/i.test(line))
    const fallbackTimes = []
    for (const line of replyLines) {
      const match = line.match(/[=<]\s*(\d+)\s*ms/i)
      if (match) fallbackTimes.push(Number(match[1]))
    }
    if (replyLines.length) {
      received = replyLines.length
      times = fallbackTimes
    }
  }
  const ttlMatch = text.match(/TTL[=:]\s*(\d+)/i)
  const lossMatch = text.match(/\((\d+)%\s*(?:loss|丢失)\)/i)
  return {
    received,
    timeMs: times,
    minMs: times.length ? Math.min(...times) : null,
    maxMs: times.length ? Math.max(...times) : null,
    avgMs: times.length ? Number((times.reduce((sum, item) => sum + item, 0) / times.length).toFixed(1)) : null,
    ttl: ttlMatch ? Number(ttlMatch[1]) : null,
    lossPercent: lossMatch ? Number(lossMatch[1]) : null
  }
}

async function pingHost(payload = {}) {
  const host = normalizeHost(payload.host)
  if (!host) return { ok: false, error: '请输入正确的域名或 IP 地址' }
  const count = Math.min(20, Math.max(1, Number(payload.count) || 4))
  const timeoutPerPacket = Math.min(10000, Math.max(500, Number(payload.timeout) || 2000))
  // 通过 PowerShell 捕获并统一转成 UTF8，避免中文系统下 ping 输出编码不一致
  const script = [
    '$pingEncoding = [System.Text.Encoding]::Default',
    '[Console]::OutputEncoding = $pingEncoding',
    `$out = & ping.exe -n ${count} -w ${timeoutPerPacket} '${psQuote(host)}' 2>&1 | Out-String`,
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '[Console]::Out.Write($out)',
    'exit $LASTEXITCODE'
  ].join('; ')
  const result = await runPowerShell(script, Math.max(10000, count * (timeoutPerPacket + 500)))
  const output = String(result.stdout || '').trim() || String(result.stderr || '').trim()
  const summary = parsePingOutput(output)
  const ok = summary.received > 0
  return {
    ok,
    host,
    count,
    output,
    summary,
    error: ok ? '' : output || 'Ping 失败'
  }
}

function parseNetstatOutput(output, processMap = new Map()) {
  const rows = []
  const lines = String(output || '').split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || !/^(TCP|UDP)\s+/i.test(trimmed)) continue
    const parts = trimmed.split(/\s+/)
    const protocol = parts[0].toUpperCase()
    const local = parts[1] || ''
    let foreign = ''
    let state = ''
    let pid = 0
    if (protocol === 'TCP') {
      foreign = parts[2] || ''
      state = parts[3] || ''
      pid = Number(parts[4]) || 0
    } else {
      foreign = parts[2] || ''
      state = 'UDP'
      pid = Number(parts[3]) || 0
    }
    const localMatch = local.match(/^(.*):(\d+)$/)
    const port = localMatch ? Number(localMatch[2]) : 0
    const address = localMatch ? localMatch[1] : local
    rows.push({
      protocol,
      address,
      port,
      local,
      foreign,
      state,
      pid,
      process: processMap.get(pid) || ''
    })
  }
  return rows
}

async function readProcessNameMap() {
  const result = await runFile('tasklist.exe', ['/FO', 'CSV', '/NH'], { timeout: 12000, encoding: 'buffer' })
  const map = new Map()
  for (const line of String(result.stdout || '').split(/\r?\n/)) {
    const match = line.match(/^"([^"]+)","(\d+)"/)
    if (match) map.set(Number(match[2]), match[1])
  }
  return map
}

async function getPortOccupancy(payload = {}) {
  const portFilter = Number(payload.port) || 0
  const [netstatResult, processMap] = await Promise.all([
    runFile('netstat.exe', ['-ano'], { timeout: 15000, encoding: 'buffer' }),
    readProcessNameMap()
  ])
  if (netstatResult.error && !netstatResult.stdout) {
    return { ok: false, error: netstatResult.stderr || netstatResult.error?.message || '读取端口失败' }
  }
  const all = parseNetstatOutput(netstatResult.stdout, processMap)
  const list = portFilter > 0 ? all.filter((item) => item.port === portFilter) : all
  const deduped = []
  const seen = new Set()
  for (const item of list) {
    const key = `${item.protocol}|${item.local}|${item.foreign}|${item.state}|${item.pid}`
    if (seen.has(key)) continue
    seen.add(key)
    deduped.push(item)
  }
  return { ok: true, list: deduped, total: all.length, filtered: Boolean(portFilter) }
}

async function testPortConnectivity(payload = {}) {
  let host = String(payload.host || '').trim()
  let port = Number(payload.port) || 0
  if (!port) {
    const parsed = parseHostPort(host, 80)
    if (parsed) {
      host = parsed.host
      port = parsed.port
    }
  }
  host = normalizeHost(host)
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
    return { ok: false, error: '请输入正确的主机和端口（1-65535）' }
  }
  const timeout = Math.min(15000, Math.max(500, Number(payload.timeout) || 3000))
  const startedAt = Date.now()
  return new Promise((resolve) => {
    const socket = net.connect({ host, port })
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve({ host, port, elapsedMs: Date.now() - startedAt, ...result })
    }
    socket.setTimeout(timeout)
    socket.once('connect', () => finish({ ok: true }))
    socket.once('timeout', () => finish({ ok: false, error: `连接超时（${timeout}ms）` }))
    socket.once('error', (error) => finish({ ok: false, error: error?.message || '连接失败' }))
  })
}

function parseHostPort(value, defaultPort = 80) {
  const raw = String(value || '').trim()
  if (!raw) return null
  const ipv6 = raw.match(/^\[([^\]]+)\]:(\d+)$/)
  if (ipv6) return { host: ipv6[1], port: Number(ipv6[2]) }
  const withPort = raw.match(/^(.+):(\d+)$/)
  if (withPort && !/^[A-Za-z]:$/.test(withPort[1])) return { host: withPort[1], port: Number(withPort[2]) }
  return { host: raw, port: defaultPort }
}

function getHostsPath() {
  const root = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
  return path.join(root, 'System32', 'drivers', 'etc', 'hosts')
}

function parseHosts(content) {
  const entries = []
  const lines = String(content || '').split(/\r?\n/)
  lines.forEach((line, index) => {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) return
    const withoutComment = trimmed.split('#')[0].trim()
    const parts = withoutComment.split(/\s+/)
    if (parts.length < 2) return
    entries.push({
      line: index + 1,
      ip: parts[0],
      hosts: parts.slice(1),
      raw: line
    })
  })
  return entries
}

function readHostsFile() {
  const filePath = getHostsPath()
  try {
    const content = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : ''
    return { ok: true, path: filePath, content, entries: parseHosts(content), writable: fs.existsSync(filePath) ? checkWritable(filePath) : false }
  } catch (error) {
    return { ok: false, error: error?.message || '读取 hosts 文件失败', path: filePath }
  }
}

function checkWritable(filePath) {
  try {
    fs.accessSync(filePath, fs.constants.W_OK)
    return true
  } catch {
    return false
  }
}

async function writeHostsFile(payload = {}) {
  const content = String(payload.content ?? '')
  if (Buffer.byteLength(content, 'utf8') > 1024 * 1024) return { ok: false, error: 'hosts 内容过大（最大 1MB）' }
  const filePath = getHostsPath()
  const tempPath = path.join(os.tmpdir(), `toas-hosts-${Date.now()}.txt`)
  let backupPath = ''
  try {
    fs.writeFileSync(tempPath, content, 'utf8')
    if (fs.existsSync(filePath)) {
      backupPath = `${filePath}.toas-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`
      try {
        fs.copyFileSync(filePath, backupPath)
      } catch {
        backupPath = ''
      }
    }
    try {
      fs.writeFileSync(filePath, content, 'utf8')
      return { ok: true, path: filePath, backupPath, elevated: false }
    } catch (writeError) {
      const copyScript = `Copy-Item -LiteralPath '${psQuote(tempPath)}' -Destination '${psQuote(filePath)}' -Force`
      const elevated = await runElevatedPowerShell(copyScript, 60000)
      if (elevated.ok) {
        return { ok: true, path: filePath, backupPath, elevated: true }
      }
      return { ok: false, error: elevated.error || writeError?.message || '写入 hosts 失败' }
    }
  } catch (error) {
    return { ok: false, error: error?.message || '写入 hosts 文件失败' }
  } finally {
    try { fs.rmSync(tempPath, { force: true }) } catch { /* ignore */ }
  }
}

async function getLocalIpInfo() {
  const hostname = os.hostname()
  const interfaces = os.networkInterfaces()
  const baseAdapters = []
  for (const [name, list] of Object.entries(interfaces)) {
    for (const item of list || []) {
      baseAdapters.push({
        name,
        family: item.family,
        address: item.address,
        netmask: item.netmask,
        mac: item.mac,
        internal: item.internal,
        cidr: item.cidr || ''
      })
    }
  }
  let configs = []
  try {
    const result = await runPowerShell(
      "$items = Get-NetIPConfiguration | Where-Object { $_.NetAdapter.Status -ne 'Disconnected' } | ForEach-Object { $a = $_.IPv4Address; $d = $_.IPv4DefaultGateway; $r = $_.NetAdapter; [pscustomobject]@{ Name = $_.InterfaceAlias; Description = $_.InterfaceDescription; Status = $r.Status; Mac = $r.MacAddress; IPv4 = @($a | ForEach-Object { $_.IPAddress }); Mask = @($a | ForEach-Object { $_.PrefixLength }); Gateway = @($d | ForEach-Object { $_.NextHop }); Dns = @($_.DNSServer | Where-Object { $_.AddressFamily -eq 2 } | ForEach-Object { $_.ServerAddresses }) } }; if ($items) { $items | ConvertTo-Json -Compress -Depth 4 }",
      12000
    )
    if (result.code === 0 && result.stdout.trim()) {
      const parsed = JSON.parse(result.stdout.trim())
      configs = Array.isArray(parsed) ? parsed : [parsed]
    }
  } catch {
    configs = []
  }
  const adapters = configs.map((config) => ({
    name: String(config.Name || ''),
    description: String(config.Description || ''),
    status: String(config.Status || ''),
    mac: String(config.Mac || ''),
    ipv4: toArray(config.IPv4),
    prefixLength: toArray(config.Mask).map(Number),
    gateway: toArray(config.Gateway),
    dns: toArray(config.Dns).flatMap((item) => toArray(item))
  }))
  if (!adapters.length) {
    const grouped = new Map()
    for (const item of baseAdapters) {
      if (item.internal) continue
      if (!grouped.has(item.name)) grouped.set(item.name, { name: item.name, description: '', status: 'Up', mac: item.mac, ipv4: [], prefixLength: [], gateway: [], dns: [] })
      const adapter = grouped.get(item.name)
      if (item.family === 'IPv4') {
        adapter.ipv4.push(item.address)
        adapter.mac = adapter.mac || item.mac
        const prefix = item.netmask.split('.').reduce((sum, part) => sum + (Number(part) || 0).toString(2).split('1').length - 1, 0)
        adapter.prefixLength.push(prefix)
      }
    }
    adapters.push(...grouped.values())
  }
  const primaryIp = baseAdapters.find((item) => item.family === 'IPv4' && !item.internal)?.address || ''
  return { ok: true, hostname, primaryIp, adapters, interfaces: baseAdapters }
}

function toArray(value) {
  if (Array.isArray(value)) return value.flatMap((item) => toArray(item))
  if (value === undefined || value === null || value === '') return []
  if (typeof value === 'object') {
    return Object.values(value).flatMap((item) => toArray(item))
  }
  return [value]
}

module.exports = {
  normalizeHost,
  parsePingOutput,
  pingHost,
  parseNetstatOutput,
  getPortOccupancy,
  testPortConnectivity,
  parseHostPort,
  getHostsPath,
  parseHosts,
  readHostsFile,
  writeHostsFile,
  getLocalIpInfo
}
