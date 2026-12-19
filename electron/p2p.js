const dgram = require('node:dgram')
const http = require('node:http')
const os = require('node:os')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const { app, dialog, desktopCapturer, screen, BrowserWindow, shell, ipcMain } = require('electron')

const DISCOVERY_PORT = 47890
const DEFAULT_HTTP_PORT = 47891
const DEFAULT_REMOTE_PORT = 47891
const MAGIC = 'toas-p2p-v1'
const PEER_TIMEOUT_MS = 8000
const ANNOUNCE_INTERVAL_MS = 1500
const PRUNE_INTERVAL_MS = 2000
const MANUAL_PROBE_INTERVAL_MS = 4000
const MAX_JSON_BODY = 1024 * 1024
const MAX_LIST_ENTRIES = 500
const PROTOCOL_HEADER = '1'

const SCREEN_LIMITS = {
  minWidth: 640,
  maxWidth: 4096,
  minQuality: 35,
  maxQuality: 95
}
const STREAM_MAX_FPS = 120
const AUTH_ERROR_PATTERN = /授权|未授权|失效|不在线|离线|拒绝|撤销/

const VK_MAP = {
  Enter: 13,
  Backspace: 8,
  Tab: 9,
  Escape: 27,
  ' ': 32,
  Delete: 46,
  Insert: 45,
  Home: 36,
  End: 35,
  PageUp: 33,
  PageDown: 34,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  CapsLock: 20,
  PrintScreen: 44,
  ContextMenu: 93,
  Control: 17,
  Shift: 16,
  Alt: 18,
  Meta: 91,
  OS: 91,
  '-': 189,
  '=': 187,
  '[': 219,
  ']': 221,
  '\\': 220,
  ';': 186,
  "'": 222,
  ',': 188,
  '.': 190,
  '/': 191,
  '`': 192,
  F1: 112,
  F2: 113,
  F3: 114,
  F4: 115,
  F5: 116,
  F6: 117,
  F7: 118,
  F8: 119,
  F9: 120,
  F10: 121,
  F11: 122,
  F12: 123
}

const CODE_VK = {
  Enter: 13,
  NumpadEnter: 13,
  Backspace: 8,
  Tab: 9,
  Escape: 27,
  Space: 32,
  Delete: 46,
  Insert: 45,
  Home: 36,
  End: 35,
  PageUp: 33,
  PageDown: 34,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  CapsLock: 20,
  PrintScreen: 44,
  ContextMenu: 93,
  ShiftLeft: 16,
  ShiftRight: 16,
  ControlLeft: 17,
  ControlRight: 17,
  AltLeft: 18,
  AltRight: 18,
  MetaLeft: 91,
  MetaRight: 92,
  Minus: 189,
  Equal: 187,
  BracketLeft: 219,
  BracketRight: 221,
  Backslash: 220,
  Semicolon: 186,
  Quote: 222,
  Comma: 188,
  Period: 190,
  Slash: 191,
  Backquote: 192,
  Numpad0: 96,
  Numpad1: 97,
  Numpad2: 98,
  Numpad3: 99,
  Numpad4: 100,
  Numpad5: 101,
  Numpad6: 102,
  Numpad7: 103,
  Numpad8: 104,
  Numpad9: 105,
  NumpadMultiply: 106,
  NumpadAdd: 107,
  NumpadSubtract: 109,
  NumpadDecimal: 110,
  NumpadDivide: 111
}

function ipv4ToInt(ip) {
  const parts = String(ip || '').split('.').map((item) => Number(item))
  if (parts.length !== 4 || parts.some((item) => !Number.isInteger(item) || item < 0 || item > 255)) {
    return null
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0
}

function intToIpv4(value) {
  return [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255].join('.')
}

function getBroadcastTargets() {
  const targets = new Set(['255.255.255.255'])
  const interfaces = os.networkInterfaces()
  for (const list of Object.values(interfaces)) {
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue
      const address = ipv4ToInt(info.address)
      const mask = ipv4ToInt(info.netmask)
      if (address === null || mask === null || mask === 0 || mask === 0xffffffff) continue
      const broadcast = ((address & mask) | (~mask >>> 0)) >>> 0
      targets.add(intToIpv4(broadcast))
    }
  }
  return [...targets]
}

function ipv4Priority(ip) {
  if (/^192\.168\./.test(ip)) return 0
  if (/^10\./.test(ip)) return 1
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 2
  if (/^169\.254\./.test(ip)) return 9
  return 3
}

function getLocalIPv4Addresses() {
  const addresses = new Set()
  const interfaces = os.networkInterfaces()
  for (const list of Object.values(interfaces)) {
    for (const info of list || []) {
      if (info.family === 'IPv4' && !info.internal && !info.address.startsWith('169.254.')) {
        addresses.add(info.address)
      }
    }
  }
  return [...addresses].sort((left, right) => ipv4Priority(left) - ipv4Priority(right))
}

function sanitizeName(value, fallback) {
  const text = String(value || '').replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (!text) return fallback
  return text.slice(0, 80)
}

function friendlyError(error) {
  const code = String(error?.code || '')
  if (code === 'ECONNREFUSED') return '对方设备已离线或拒绝连接'
  if (code === 'EHOSTUNREACH' || code === 'ENETUNREACH') return '无法连接到对方设备，请检查是否在同一局域网'
  if (code === 'ETIMEDOUT' || /timeout/i.test(String(error?.message || ''))) return '连接超时，请稍后重试'
  return error?.message || '网络请求失败'
}

function jsonResponse(res, statusCode, payload) {
  if (res.writableEnded || res.destroyed) return
  const body = Buffer.from(JSON.stringify(payload))
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  })
  res.end(body)
}

function parseManualAddress(input) {
  const raw = String(input || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
  if (!raw) return null
  let host = raw
  let port = DEFAULT_REMOTE_PORT
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']')
    if (end <= 0) return null
    host = raw.slice(1, end)
    const rest = raw.slice(end + 1)
    if (rest.startsWith(':')) port = Number(rest.slice(1))
  } else if (raw.includes(':')) {
    const idx = raw.lastIndexOf(':')
    host = raw.slice(0, idx)
    port = Number(raw.slice(idx + 1))
  }
  host = host.trim()
  if (!host || /\s/.test(host)) return null
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null
  return { host, port }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > MAX_JSON_BODY) {
        req.destroy()
        reject(new Error('请求内容过大'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text ? JSON.parse(text) : {})
      } catch {
        reject(new Error('请求格式错误'))
      }
    })
    req.on('error', reject)
  })
}

function getInputScriptPath() {
  const unpacked = app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'p2p-input.ps1')
    : ''
  if (unpacked && fs.existsSync(unpacked)) return unpacked
  const local = path.join(__dirname, 'p2p-input.ps1')
  if (fs.existsSync(local)) return local
  return unpacked || local
}

function getWinKeyHookScriptPath() {
  const unpacked = app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'p2p-win-key-hook.ps1')
    : ''
  if (unpacked && fs.existsSync(unpacked)) return unpacked
  const local = path.join(__dirname, 'p2p-win-key-hook.ps1')
  if (fs.existsSync(local)) return local
  return unpacked || local
}

function buttonName(button) {
  if (button === 1) return 'middle'
  if (button === 2) return 'right'
  return 'left'
}

function resolveVirtualKey(event) {
  const key = String(event?.key || '')
  const code = String(event?.code || '')
  if (/^Key[A-Z]$/.test(code)) return code.charCodeAt(3)
  if (/^Digit[0-9]$/.test(code)) return 48 + Number(code.slice(5))
  if (/^F([1-9]|1[0-2])$/.test(code)) return 111 + Number(code.slice(1))
  if (CODE_VK[code]) return CODE_VK[code]
  if (key.length === 1) {
    const upper = key.toUpperCase()
    if (upper >= 'A' && upper <= 'Z') return upper.charCodeAt(0)
    if (key >= '0' && key <= '9') return key.charCodeAt(0)
  }
  return VK_MAP[key] || 0
}

function startP2P(options = {}) {
  const dataDir = options.dataDir || app.getPath('userData')
  const resolveAppVersion = () => {
    const raw = String(app.getVersion() || '').trim()
    const matched = raw.match(/^(\d+\.\d+\.\d+)-(\d+[a-zA-Z].*)$/)
    return matched ? `${matched[1]}.${matched[2]}` : raw
  }
  const appVersion = options.version || resolveAppVersion()
  const getWindow = typeof options.getWindow === 'function' ? options.getWindow : () => null
  const cloudAnnounceUrl = options.cloudUrl !== undefined
    ? String(options.cloudUrl || '')
    : 'http://8.148.5.18/api/p2p/announce'

  const deviceFile = path.join(dataDir, 'p2p-device.ryiod')
  let deviceId = ''
  let deviceName = ''
  let accessPassword = ''
  try {
    if (fs.existsSync(deviceFile)) {
      const saved = JSON.parse(fs.readFileSync(deviceFile, 'utf8'))
      deviceId = String(saved?.id || '')
      deviceName = String(saved?.name || '')
      accessPassword = String(saved?.password || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 64)
    }
  } catch {
    // 忽略损坏的设备配置文件
  }
  if (!deviceId) deviceId = crypto.randomUUID()
  if (!deviceName) deviceName = sanitizeName(os.hostname(), `ToAS-${deviceId.slice(0, 6)}`)
  const manualEndpoints = new Map()
  try {
    if (fs.existsSync(deviceFile)) {
      const saved = JSON.parse(fs.readFileSync(deviceFile, 'utf8'))
      for (const item of Array.isArray(saved?.manualPeers) ? saved.manualPeers : []) {
        const parsed = parseManualAddress(`${item?.ip || ''}:${item?.port || ''}`)
        if (parsed) manualEndpoints.set(`${parsed.host}:${parsed.port}`, parsed)
      }
    }
  } catch {
    // 忽略损坏的设备配置文件
  }
  function saveDeviceFile() {
    try {
      fs.mkdirSync(dataDir, { recursive: true })
      fs.writeFileSync(
        deviceFile,
        JSON.stringify({
          id: deviceId,
          name: deviceName,
          password: accessPassword,
          manualPeers: [...manualEndpoints.values()]
        }),
        'utf8'
      )
    } catch {
      // 忽略设备信息写入失败
    }
  }
  saveDeviceFile()

  const platformLabel = process.platform === 'win32' ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux'
  const peers = new Map()
  const incomingTokens = new Map()
  const outgoingTokens = new Map()
  const pendingAccess = new Set()
  const pendingConfirmations = new Map()
  const peerPasswords = new Map()
  const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 16, keepAliveMsecs: 15000 })

  let httpServer = null
  let servicePort = 0
  let httpError = ''
  let udpSocket = null
  let announceTimer = null
  let pruneTimer = null
  let manualProbeTimer = null
  let manualProbing = false
  let cloudTimer = null
  let cloudProbing = false
  let cloudError = ''
  let cloudLastOk = 0
  let discoveryError = ''
  let emitTimer = null
  let inputProcess = null
  let stopped = false
  // 控制端低级键盘钩子：开启远程控制时拦截本机 Win 键并转发到被控端
  let winKeyHookProcess = null
  let winKeyHookReady = false
  let winKeyHookEnabled = false
  let winKeyCaptureEnabled = false
  let winKeyCapturePeerId = ''
  const winKeyHookReadyWaiters = []
  const winKeyHookEnabledWaiters = []
  // 画面流订阅者
  const screenStreams = new Set()
  let screenStreamSeq = 0
  // 持续桌面视频流采集（隐藏渲染窗口，Chromium 桌面捕获管线 + VP8 编码）
  let screenCaptureWindow = null
  let screenCaptureWindowReady = null
  let screenCaptureConfig = null
  let activeCaptureId = ''
  let screenCaptureSeq = 0
  let screenCaptureStartTimer = null
  let screenCaptureSyncing = false
  let screenCaptureSyncAgain = false
  // 远程控制输入时临时降低视频码率，优先保证鼠标/键盘跟手性
  let lastRemoteInputAt = 0
  let captureBitrateRestoreTimer = null
  const pendingConnectRequests = new Map()
  // 输入注入状态（用于释放长按按键与鼠标按键）
  const pressedKeys = new Set()
  const pressedButtons = new Set()
  // 远端输入批量队列（保证顺序并合并连续的鼠标移动）
  const inputQueues = new Map()
  // 低延迟输入长连接：控制端持续发送 NDJSON 输入事件
  const inputStreams = new Map()
  const inputStreamBackoff = new Map()
  const inputStreamUnsupported = new Set()
  // 被控端当前活跃的输入流
  const activeInputStreams = new Set()
  // 控制端画面流连接
  const screenStreamClients = new Map()
  let screenStreamClientSeq = 0
  let lastInputWarningAt = 0

  function localAnnounce() {
    return {
      magic: MAGIC,
      type: 'announce',
      id: deviceId,
      name: deviceName,
      hasPassword: Boolean(accessPassword),
      port: servicePort,
      version: appVersion,
      platform: platformLabel,
      capabilities: ['files', 'screen', 'input'],
      ts: Date.now()
    }
  }

  function getStatusSnapshot() {
    return {
      ok: true,
      deviceId,
      deviceName,
      hasPassword: Boolean(accessPassword),
      platform: platformLabel,
      version: appVersion,
      httpPort: servicePort,
      discoveryPort: DISCOVERY_PORT,
      httpError,
      discoveryError,
      lanIps: getLocalIPv4Addresses(),
      cloudError,
      cloudLastOk,
      peers: [...peers.values()]
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
        .map((peer) => ({
          id: peer.id,
          name: peer.name,
          ip: peer.ip,
          port: peer.port,
          version: peer.version,
          platform: peer.platform,
          hasPassword: Boolean(peer.hasPassword),
          lastSeen: peer.lastSeen,
          manual: Boolean(peer.manual),
          cloud: Boolean(peer.cloud)
        })),
      authorized: [...incomingTokens.entries()].map(([token, grant]) => ({
        token,
        peerId: grant.peerId,
        peerName: grant.peerName,
        grantedAt: grant.grantedAt,
        autoApproved: Boolean(grant.autoApproved)
      })),
      connectedPeers: [...outgoingTokens.keys()]
    }
  }

  function emitUpdated() {
    const snapshot = getStatusSnapshot()
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win || win.isDestroyed()) continue
      try {
        win.webContents.send('p2p:updated', snapshot)
      } catch {
        // 忽略窗口通知失败
      }
    }
  }

  function emitUpdatedSoon() {
    if (stopped || emitTimer) return
    emitTimer = setTimeout(() => {
      emitTimer = null
      emitUpdated()
    }, 120)
  }

  function sendToRenderers(channel, payload) {
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win || win.isDestroyed()) continue
      try {
        win.webContents.send(channel, payload)
      } catch {
        // 忽略窗口通知失败
      }
    }
  }

  function handleDiscoveryMessage(message, rinfo) {
    if (!message || message.magic !== MAGIC || message.type !== 'announce') return
    const id = String(message.id || '').trim()
    if (!id || id === deviceId) return
    const port = Number(message.port)
    if (!Number.isInteger(port) || port <= 0 || port > 65535) return
    const name = sanitizeName(message.name, `ToAS-${id.slice(0, 6)}`)
    const prev = peers.get(id)
    const endpointKey = `${rinfo.address}:${port}`
    const manual = Boolean(prev?.manual) || manualEndpoints.has(endpointKey)
    if (manual && !manualEndpoints.has(endpointKey)) manualEndpoints.set(endpointKey, { host: rinfo.address, port })
    const hasPassword = Boolean(message.hasPassword)
    const changed =
      !prev ||
      prev.ip !== rinfo.address ||
      prev.port !== port ||
      prev.name !== name ||
      Boolean(prev.hasPassword) !== hasPassword
    if (prev) {
      prev.ip = rinfo.address
      prev.port = port
      prev.name = name
      prev.version = String(message.version || '')
      prev.platform = String(message.platform || '')
      prev.hasPassword = hasPassword
      prev.lastSeen = Date.now()
      prev.manual = manual
    } else {
      peers.set(id, {
        id,
        name,
        ip: rinfo.address,
        port,
        version: String(message.version || ''),
        platform: String(message.platform || ''),
        hasPassword,
        lastSeen: Date.now(),
        manual,
        cloud: false
      })
    }
    if (!prev && udpSocket) {
      try {
        const payload = Buffer.from(JSON.stringify(localAnnounce()))
        udpSocket.send(payload, rinfo.port, rinfo.address, () => {})
      } catch {
        // 忽略单播应答失败
      }
    }
    if (changed) emitUpdatedSoon()
  }

  function sendAnnounce() {
    if (!udpSocket || !servicePort) return
    const payload = Buffer.from(JSON.stringify(localAnnounce()))
    for (const target of getBroadcastTargets()) {
      try {
        udpSocket.send(payload, DISCOVERY_PORT, target, () => {})
      } catch {
        // 忽略单个网卡广播失败
      }
    }
  }

  function prunePeers() {
    const now = Date.now()
    let changed = false
    for (const [id, peer] of peers) {
      if (now - peer.lastSeen > PEER_TIMEOUT_MS) {
        peers.delete(id)
        outgoingTokens.delete(id)
        peerPasswords.delete(id)
        changed = true
      }
    }
    if (changed) emitUpdatedSoon()
  }

  function toPeerSummary(peer) {
    return {
      id: peer.id,
      name: peer.name,
      ip: peer.ip,
      port: peer.port,
      version: peer.version,
      platform: peer.platform,
      hasPassword: Boolean(peer.hasPassword),
      lastSeen: peer.lastSeen,
      manual: Boolean(peer.manual),
      cloud: Boolean(peer.cloud)
    }
  }

  async function probeManualEndpoint(endpoint, timeout = 2000) {
    try {
      const info = await requestPeer(
        { ip: endpoint.host, port: endpoint.port },
        'GET',
        '/api/p2p/info',
        { timeout }
      )
      if (!info?.ok || !info.id) return null
      return info
    } catch {
      return null
    }
  }

  async function probeManualPeers() {
    if (manualProbing || stopped || !manualEndpoints.size) return
    manualProbing = true
    let changed = false
    try {
      for (const [key, endpoint] of [...manualEndpoints.entries()]) {
        if (stopped) break
        const info = await probeManualEndpoint(endpoint)
        if (stopped) break
        if (!info) {
          for (const [id, peer] of peers) {
            if (peer.manual && peer.ip === endpoint.host && peer.port === endpoint.port) {
              peers.delete(id)
              outgoingTokens.delete(id)
              changed = true
            }
          }
          continue
        }
        if (info.id === deviceId) {
          manualEndpoints.delete(key)
          saveDeviceFile()
          changed = true
          continue
        }
        const prev = peers.get(info.id)
        const next = {
          id: String(info.id),
          name: sanitizeName(info.name, `ToAS-${String(info.id).slice(0, 6)}`),
          ip: endpoint.host,
          port: endpoint.port,
          version: String(info.version || ''),
          platform: String(info.platform || ''),
          hasPassword: Boolean(info.hasPassword),
          lastSeen: Date.now(),
          manual: true,
          cloud: Boolean(prev?.cloud)
        }
        if (
          !prev ||
          prev.ip !== next.ip ||
          prev.port !== next.port ||
          prev.name !== next.name ||
          prev.version !== next.version ||
          Boolean(prev.hasPassword) !== next.hasPassword ||
          !prev.manual
        ) {
          changed = true
        }
        peers.set(next.id, { ...(prev || {}), ...next })
      }
    } finally {
      manualProbing = false
    }
    if (changed) emitUpdatedSoon()
  }

  async function addManualPeer(address) {
    const parsed = parseManualAddress(address)
    if (!parsed) return { ok: false, error: '地址格式不正确，请输入类似 192.168.1.20 或 192.168.1.20:47891' }
    const info = await probeManualEndpoint(parsed, 3500)
    if (!info) {
      return {
        ok: false,
        error: '无法连接该地址，请确认对方已打开 ToAS工具箱 且已允许防火墙访问专用网络'
      }
    }
    if (info.id === deviceId) return { ok: false, error: '不能手动连接本机地址' }
    const key = `${parsed.host}:${parsed.port}`
    manualEndpoints.set(key, parsed)
    saveDeviceFile()
    const peer = {
      id: String(info.id),
      name: sanitizeName(info.name, `ToAS-${String(info.id).slice(0, 6)}`),
      ip: parsed.host,
      port: parsed.port,
      version: String(info.version || ''),
      platform: String(info.platform || ''),
      hasPassword: Boolean(info.hasPassword),
      lastSeen: Date.now(),
      manual: true,
      cloud: false
    }
    peers.set(peer.id, peer)
    emitUpdatedSoon()
    return { ok: true, peer: toPeerSummary(peer) }
  }

  function postCloudAnnounce() {
    return new Promise((resolve, reject) => {
      const url = new URL(cloudAnnounceUrl)
      const payload = Buffer.from(
        JSON.stringify({
          id: deviceId,
          name: deviceName,
          version: appVersion,
          platform: platformLabel,
          port: servicePort,
          lanIps: getLocalIPv4Addresses()
        })
      )
      const req = http.request(
        {
          host: url.hostname,
          port: url.port || (url.protocol === 'https:' ? 443 : 80),
          path: `${url.pathname}${url.search}`,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Length': payload.length
          },
          timeout: 4000,
          agent: httpAgent
        },
        (res) => {
          const chunks = []
          res.on('data', (chunk) => chunks.push(chunk))
          res.on('end', () => {
            try {
              const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')
              if (res.statusCode !== 200 || !parsed?.ok) {
                reject(new Error(parsed?.error || parsed?.message || '云端发现服务异常'))
                return
              }
              resolve(parsed)
            } catch {
              reject(new Error('云端发现服务响应异常'))
            }
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('请求超时')))
      req.on('error', reject)
      req.write(payload)
      req.end()
    })
  }

  async function probeCloudPeers(remotePeers) {
    let reachable = 0
    let attempted = 0
    let changed = false
    let sawOther = false
    const targets = []
    for (const item of (Array.isArray(remotePeers) ? remotePeers : []).slice(0, 20)) {
      if (!item || typeof item !== 'object') continue
      const id = String(item.id || '').trim()
      if (!id || id === deviceId) continue
      sawOther = true
      const port = Number(item.port)
      if (!Number.isInteger(port) || port <= 0 || port > 65535) continue
      const ips = (Array.isArray(item.lanIps) ? item.lanIps : [])
        .map((ip) => String(ip || '').trim())
        .filter((ip) => ip && /^[0-9a-fA-F:.]+$/.test(ip))
        .sort((left, right) => ipv4Priority(left) - ipv4Priority(right))
        .slice(0, 8)
      if (!ips.length) continue
      attempted += ips.length
      targets.push({ id, item, port, ips })
    }
    if (!targets.length) return { reachable, attempted, changed, sawOther }

    const results = await Promise.all(
      targets.map(async (target) => {
        const probes = await Promise.all(
          target.ips.map(async (ip) => ({ ip, info: await probeManualEndpoint({ host: ip, port: target.port }, 900) }))
        )
        const hit = probes.find((entry) => entry.info && String(entry.info.id) === target.id)
        return { ...target, hit }
      })
    )
    if (stopped) return { reachable, attempted, changed, sawOther }

    for (const target of results) {
      if (!target.hit) continue
      const found = { ip: target.hit.ip, info: target.hit.info }
      reachable += 1
      const prev = peers.get(target.id)
      const next = {
        id: target.id,
        name: sanitizeName(found.info.name || target.item.name, `ToAS-${target.id.slice(0, 6)}`),
        ip: found.ip,
        port: target.port,
        version: String(found.info.version || target.item.version || ''),
        platform: String(found.info.platform || target.item.platform || ''),
        hasPassword: Boolean(found.info.hasPassword),
        lastSeen: Date.now(),
        manual: Boolean(prev?.manual),
        cloud: true
      }
      if (
        !prev ||
        prev.ip !== next.ip ||
        prev.port !== next.port ||
        prev.name !== next.name ||
        prev.version !== next.version ||
        Boolean(prev.hasPassword) !== next.hasPassword ||
        !prev.cloud
      ) {
        changed = true
      }
      peers.set(target.id, { ...(prev || {}), ...next })
    }
    return { reachable, attempted, changed, sawOther }
  }

  async function cloudAnnounceTick() {
    if (cloudProbing || stopped || !servicePort || !cloudAnnounceUrl) return
    cloudProbing = true
    try {
      const result = await postCloudAnnounce()
      if (stopped) return
      cloudLastOk = Date.now()
      const remotePeers = Array.isArray(result?.peers) ? result.peers : []
      const probe = await probeCloudPeers(remotePeers)
      if (stopped) return
      if (probe.sawOther && probe.attempted > 0 && probe.reachable === 0) {
        cloudError = '发现同网络设备但无法直连，可能被路由器跨频段隔离'
      } else {
        cloudError = ''
      }
      if (probe.changed) emitUpdatedSoon()
      emitUpdatedSoon()
    } catch (error) {
      if (!stopped) {
        cloudError = friendlyError(error)
        emitUpdatedSoon()
      }
    } finally {
      cloudProbing = false
    }
  }

  function getConfig() {
    return {
      ok: true,
      deviceName,
      accessPassword,
      hasPassword: Boolean(accessPassword)
    }
  }

  function updateConfig(payload) {
    const rawName = payload && typeof payload.deviceName === 'string' ? payload.deviceName : deviceName
    const nextName = rawName.replace(/[\u0000-\u001f\u007f]/g, '').trim()
    if (!nextName) return { ok: false, error: '远程名称不能为空' }
    if (nextName.length > 40) return { ok: false, error: '远程名称不能超过 40 个字符' }
    let nextPassword = accessPassword
    if (payload && typeof payload.accessPassword === 'string') {
      const cleaned = payload.accessPassword.replace(/[\u0000-\u001f\u007f]/g, '')
      if (cleaned.length > 64) return { ok: false, error: '连接密码不能超过 64 个字符' }
      nextPassword = cleaned
    }
    const nameChanged = nextName !== deviceName
    deviceName = nextName
    accessPassword = nextPassword
    saveDeviceFile()
    if (nameChanged) {
      sendAnnounce()
      cloudAnnounceTick().catch(() => {})
    }
    emitUpdatedSoon()
    return { ok: true, ...getConfig() }
  }

  function verifyAccessPassword(input) {
    if (!accessPassword) return false
    const left = crypto.createHash('sha256').update(String(input || '')).digest()
    const right = crypto.createHash('sha256').update(accessPassword).digest()
    return crypto.timingSafeEqual(left, right)
  }

  function removeManualPeer(peerId) {
    const id = String(peerId || '')
    const peer = peers.get(id)
    if (peer?.manual) {
      manualEndpoints.delete(`${peer.ip}:${peer.port}`)
      peers.delete(id)
      outgoingTokens.delete(id)
      peerPasswords.delete(id)
      saveDeviceFile()
      emitUpdatedSoon()
      return { ok: true }
    }
    let removed = false
    for (const [key, endpoint] of [...manualEndpoints.entries()]) {
      if (`${endpoint.host}:${endpoint.port}` === `${peer?.ip || ''}:${peer?.port || ''}`) {
        manualEndpoints.delete(key)
        removed = true
      }
    }
    if (removed) saveDeviceFile()
    return { ok: true }
  }

  function startDiscovery() {
    return new Promise((resolve) => {
      const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
      udpSocket = socket
      let resolved = false
      const finish = () => {
        if (resolved) return
        resolved = true
        resolve()
      }
      socket.on('error', (error) => {
        discoveryError = error?.message || '局域网发现服务启动失败'
        emitUpdatedSoon()
        try {
          socket.close()
        } catch {
          // 忽略关闭异常
        }
        if (udpSocket === socket) udpSocket = null
        finish()
      })
      socket.on('message', (buffer, rinfo) => {
        try {
          handleDiscoveryMessage(JSON.parse(buffer.toString('utf8')), rinfo)
        } catch {
          // 忽略非法广播数据
        }
      })
      socket.bind(DISCOVERY_PORT, '0.0.0.0', () => {
        discoveryError = ''
        try {
          socket.setBroadcast(true)
        } catch {
          // 忽略广播设置失败
        }
        sendAnnounce()
        announceTimer = setInterval(sendAnnounce, ANNOUNCE_INTERVAL_MS)
        pruneTimer = setInterval(prunePeers, PRUNE_INTERVAL_MS)
        manualProbeTimer = setInterval(() => {
          probeManualPeers().catch(() => {})
        }, MANUAL_PROBE_INTERVAL_MS)
        probeManualPeers().catch(() => {})
        emitUpdatedSoon()
        finish()
      })
    })
  }

  function requestPeer(peer, method, pathname, options = {}) {
    return new Promise((resolve, reject) => {
      const body = options.body ? Buffer.from(JSON.stringify(options.body)) : null
      const headers = { Accept: 'application/json', 'x-toas-p2p': PROTOCOL_HEADER }
      if (body) {
        headers['Content-Type'] = 'application/json; charset=utf-8'
        headers['Content-Length'] = body.length
      }
      if (options.token) headers['x-toas-token'] = options.token
      const req = http.request(
        {
          host: peer.ip,
          port: peer.port,
          path: pathname,
          method,
          headers,
          agent: httpAgent,
          timeout: options.timeout || 15000
        },
        (res) => {
          const chunks = []
          res.on('data', (chunk) => chunks.push(chunk))
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8')
            let parsed = null
            try {
              parsed = text ? JSON.parse(text) : {}
            } catch {
              resolve({ ok: false, _status: res.statusCode, error: '对方响应格式错误' })
              return
            }
            if (parsed && typeof parsed === 'object') parsed._status = res.statusCode
            resolve(parsed)
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('请求超时')))
      req.on('error', reject)
      if (typeof options.onRequest === 'function') {
        try {
          options.onRequest(req)
        } catch {
          // 忽略请求注册回调异常
        }
      }
      if (body) req.write(body)
      req.end()
    })
  }

  async function ensureOutgoingToken(peerId, password, allowCachedPassword = false, requestOptions = {}) {
    const peer = peers.get(peerId)
    if (!peer) return { ok: false, error: '对方设备不在线' }
    const existing = outgoingTokens.get(peerId)
    if (existing) {
      return { ok: true, token: existing, autoApproved: false }
    }
    let submitted = ''
    if (typeof password === 'string') {
      submitted = password.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 64)
    } else if (allowCachedPassword) {
      submitted = peerPasswords.get(peerId) || ''
    }
    let result
    try {
      result = await requestPeer(peer, 'POST', '/api/p2p/request-access', {
        body: { fromId: deviceId, fromName: deviceName, password: submitted },
        timeout: 120000,
        onRequest: requestOptions?.onRequest
      })
    } catch (error) {
      if (requestOptions?.cancelled?.()) return { ok: false, code: 'CANCELED', error: '已取消连接' }
      return { ok: false, error: friendlyError(error) }
    }
    if (requestOptions?.cancelled?.()) return { ok: false, code: 'CANCELED', error: '已取消连接' }
    if (!result?.ok || !result.token) {
      if (result?.code === 'INVALID_PASSWORD') {
        peerPasswords.delete(peerId)
        return { ok: false, error: result.error || '连接密码错误' }
      }
      return {
        ok: false,
        error: result?.error || '对方未允许访问，请确认对方已在弹窗中点击「允许」'
      }
    }
    outgoingTokens.set(peerId, String(result.token))
    prewarmInputProcess()
    prewarmScreenCapture()
    if (submitted) {
      peerPasswords.set(peerId, submitted)
    } else {
      peerPasswords.delete(peerId)
    }
    emitUpdatedSoon()
    return {
      ok: true,
      token: String(result.token),
      autoApproved: Boolean(result.autoApproved)
    }
  }

  async function callPeerAuthorized(peerId, method, pathname, body, timeout = 15000) {
    const tokenRes = await ensureOutgoingToken(peerId, undefined, true)
    if (!tokenRes.ok) return tokenRes
    const peer = peers.get(peerId)
    if (!peer) return { ok: false, error: '对方设备不在线' }
    try {
      const result = await requestPeer(peer, method, pathname, {
        token: tokenRes.token,
        body,
        timeout
      })
      if (result?._status === 403) {
        invalidateOutgoingSession(peerId, result.error || '访问授权已失效，请重新连接')
        return { ok: false, error: result.error || '访问授权已失效，请重新连接' }
      }
      return result || { ok: false, error: '对方没有响应' }
    } catch (error) {
      return { ok: false, error: friendlyError(error) }
    }
  }

  function getLocalRootDrives() {
    if (process.platform === 'win32') {
      const list = []
      for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
        const root = `${letter}:\\`
        try {
          fs.accessSync(root, fs.constants.R_OK)
          list.push({
            name: `本地磁盘 (${letter}:)`,
            path: root,
            isDir: true,
            isDrive: true,
            size: null,
            mtime: null
          })
        } catch {
          // 磁盘不存在或无权限
        }
      }
      return list
    }
    return [{ name: '根目录', path: '/', isDir: true, isDrive: true, size: null, mtime: null }]
  }

  async function listLocalDirectory(remotePath) {
    const raw = String(remotePath || '').trim()
    if (!raw || raw === '__root__') {
      return { ok: true, path: '', parent: '', isRoot: true, entries: getLocalRootDrives() }
    }
    const dir = path.resolve(raw)
    let dirents
    try {
      dirents = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch (error) {
      return { ok: false, error: `无法读取目录：${error.message}` }
    }
    const selected = dirents.slice(0, MAX_LIST_ENTRIES)
    const entries = await Promise.all(
      selected.map(async (dirent) => {
        const full = path.join(dir, dirent.name)
        let stat = null
        try {
          stat = await fs.promises.stat(full)
        } catch {
          stat = null
        }
        const isDir = stat ? stat.isDirectory() : dirent.isDirectory()
        return {
          name: dirent.name,
          path: full,
          isDir,
          isDrive: false,
          size: stat && stat.isFile() ? stat.size : null,
          mtime: stat ? stat.mtimeMs : null
        }
      })
    )
    entries.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name, 'zh-CN'))
    let parent = path.dirname(dir)
    if (parent === dir) parent = ''
    return { ok: true, path: dir, parent, isRoot: false, entries }
  }

  async function handleLocalDownload(req, res, filePath) {
    const target = path.resolve(String(filePath || ''))
    let stat
    try {
      stat = await fs.promises.stat(target)
    } catch {
      jsonResponse(res, 404, { ok: false, error: '文件不存在或无法访问' })
      return
    }
    if (!stat.isFile()) {
      jsonResponse(res, 400, { ok: false, error: '只能下载文件' })
      return
    }
    const name = path.basename(target)
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Length': stat.size,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    })
    const stream = fs.createReadStream(target)
    stream.on('error', () => {
      if (!res.writableEnded) res.destroy()
    })
    stream.pipe(res)
  }

  function clampNumber(value, min, max, fallback) {
    const num = Number(value)
    if (!Number.isFinite(num)) return fallback
    return Math.min(max, Math.max(min, Math.round(num)))
  }

  function prewarmInputProcess() {
    if (process.platform === 'win32') getInputProcess()
  }

  function getInputProcess() {
    if (inputProcess && !inputProcess.killed && inputProcess.exitCode === null) return inputProcess
    const scriptPath = getInputScriptPath()
    if (!fs.existsSync(scriptPath)) return null
    try {
      inputProcess = spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-WindowStyle',
          'Hidden',
          '-File',
          scriptPath
        ],
        { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }
      )
      inputProcess.on('exit', () => {
        inputProcess = null
      })
      inputProcess.on('error', () => {
        inputProcess = null
      })
    } catch {
      inputProcess = null
    }
    return inputProcess
  }

  function sendInputLine(line) {
    const child = getInputProcess()
    if (!child?.stdin || child.stdin.destroyed) return
    try {
      child.stdin.write(`${line}\n`)
    } catch {
      // 忽略输入进程写入异常
    }
  }

  function releaseAllInputs() {
    for (const button of pressedButtons) sendInputLine(`up ${button}`)
    pressedButtons.clear()
    for (const vk of pressedKeys) sendInputLine(`keyup ${vk}`)
    pressedKeys.clear()
  }

  const inputDisplayMetricsCache = new Map()
  let inputDisplayMetricsBound = false

  function bindInputDisplayMetricEvents() {
    if (inputDisplayMetricsBound) return
    inputDisplayMetricsBound = true
    try {
      const invalidate = () => inputDisplayMetricsCache.clear()
      for (const eventName of ['display-metrics-changed', 'display-added', 'display-removed']) {
        try {
          screen.on(eventName, invalidate)
        } catch {
          // 忽略
        }
      }
    } catch {
      // 忽略
    }
  }

  function getInputDisplayMetrics(displayIndex) {
    bindInputDisplayMetricEvents()
    const now = Date.now()
    const hasIndex = Number.isInteger(displayIndex) && displayIndex >= 0
    const cacheKey = hasIndex ? `idx:${displayIndex}` : 'primary'
    const cached = inputDisplayMetricsCache.get(cacheKey)
    // 高频率鼠标移动直接命中缓存，避免每次输入都同步查询显示器列表
    if (cached && now - cached.cachedAt < 8000) return cached
    const displays = screen.getAllDisplays()
    const primary = screen.getPrimaryDisplay()
    const index = hasIndex && displayIndex < displays.length
      ? displayIndex
      : Math.max(0, displays.findIndex((item) => item.id === primary.id))
    const display = displays[index] || primary
    const bounds = display.bounds || { x: 0, y: 0, width: display.size.width, height: display.size.height }
    const size = display.size
    // 与截屏采集使用同一物理像素矩形，避免 DPI 缩放导致鼠标位置偏移
    let rect = null
    try {
      if (typeof screen.dipToScreenRect === 'function') {
        rect = screen.dipToScreenRect(null, bounds)
      }
    } catch {
      rect = null
    }
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) {
      const scale = Number(display.scaleFactor) || 1
      rect = {
        x: Math.round(bounds.x * scale),
        y: Math.round(bounds.y * scale),
        width: Math.max(1, Math.round(bounds.width * scale)),
        height: Math.max(1, Math.round(bounds.height * scale))
      }
    }
    const metrics = { bounds, size, rect, cachedAt: now }
    inputDisplayMetricsCache.clear()
    inputDisplayMetricsCache.set(cacheKey, metrics)
    return metrics
  }

  function applyLocalInput(event, displayIndex) {
    if (!event || typeof event !== 'object' || process.platform !== 'win32') return
    if (event.type === 'reset') {
      releaseAllInputs()
      return
    }
    noteRemoteInputActivity()
    if (event.type === 'mouseMove' || event.type === 'mouseDown' || event.type === 'mouseUp') {
      const nx = Number(event.x)
      const ny = Number(event.y)
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) return
      const clampedX = Math.min(1, Math.max(0, nx))
      const clampedY = Math.min(1, Math.max(0, ny))
      const { rect } = getInputDisplayMetrics(displayIndex)
      const pointX = Math.round(rect.x + clampedX * rect.width)
      const pointY = Math.round(rect.y + clampedY * rect.height)
      sendInputLine(`move ${pointX} ${pointY}`)
      const button = buttonName(event.button)
      if (event.type === 'mouseDown') {
        pressedButtons.add(button)
        sendInputLine(`down ${button}`)
      }
      if (event.type === 'mouseUp') {
        pressedButtons.delete(button)
        sendInputLine(`up ${button}`)
      }
      return
    }
    if (event.type === 'wheel') {
      const raw = Number(event.deltaY)
      if (!Number.isFinite(raw) || raw === 0) return
      const notches = Math.max(-10, Math.min(10, Math.round(-raw / 100)))
      const delta = (notches || (raw < 0 ? 1 : -1)) * 120
      sendInputLine(`wheel ${Math.max(-1200, Math.min(1200, delta))}`)
      return
    }
    if (event.type === 'keyDown' || event.type === 'keyUp') {
      const vk = resolveVirtualKey(event)
      if (!vk) return
      if (event.type === 'keyDown') {
        pressedKeys.add(vk)
        sendInputLine(`keydown ${vk}`)
      } else {
        pressedKeys.delete(vk)
        sendInputLine(`keyup ${vk}`)
      }
      return
    }
    if (event.type === 'keydown') {
      const vk = resolveVirtualKey(event)
      if (!vk) return
      let mods = 0
      if (event.ctrlKey) mods |= 1
      if (event.altKey) mods |= 2
      if (event.shiftKey) mods |= 4
      if (event.metaKey) mods |= 8
      sendInputLine(`key ${vk} ${mods}`)
    }
  }

  function buildStreamPacket(header, payload) {
    const headerBuffer = Buffer.from(JSON.stringify(header), 'utf8')
    const payloadLength = payload && payload.length ? payload.length : 0
    const packet = Buffer.allocUnsafe(4 + headerBuffer.length + payloadLength)
    packet.writeUInt32BE(headerBuffer.length, 0)
    headerBuffer.copy(packet, 4)
    if (payloadLength) payload.copy(packet, 4 + headerBuffer.length)
    return packet
  }

  function removeScreenStream(subscriber) {
    if (!subscriber) return
    subscriber.closed = true
    screenStreams.delete(subscriber)
    try {
      if (!subscriber.res.writableEnded) subscriber.res.end()
    } catch {
      // 忽略
    }
  }

  function handleScreenStream(req, res, url, token) {
    const displayParam = url.searchParams.get('display')
    const displayIndex = displayParam === null || displayParam === '' ? undefined : Number(displayParam)
    const fpsOption = clampNumber(url.searchParams.get('fps'), 1, STREAM_MAX_FPS, 60)
    res.writeHead(200, {
      'Content-Type': 'application/x-toas-frames',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no'
    })
    try {
      res.flushHeaders()
    } catch {
      // 忽略
    }
    const subscriber = {
      res,
      token: String(token || ''),
      displayIndex: Number.isInteger(displayIndex) ? displayIndex : undefined,
      widthOption: url.searchParams.get('width'),
      qualityOption: url.searchParams.get('quality'),
      bitrateOption: url.searchParams.get('bitrate'),
      maxFps: fpsOption,
      waitKeyframe: true,
      lastKeyframeRequestAt: 0,
      closed: false
    }
    screenStreams.add(subscriber)
    if (activeCaptureId) {
      // 已有采集会话时新加入的观看端立即请求关键帧，避免等待周期关键帧
      setTimeout(() => requestScreenCaptureKeyframe(), 0)
    }
    const cleanup = () => {
      if (subscriber.closed) return
      subscriber.closed = true
      screenStreams.delete(subscriber)
      if (!screenStreams.size) {
        stopScreenCaptureSession()
      } else {
        scheduleScreenCaptureSync()
      }
    }
    res.on('close', cleanup)
    res.on('error', cleanup)
    req.on('aborted', cleanup)
    try {
      res.socket?.setNoDelay?.(true)
      res.socket?.setKeepAlive?.(true, 5000)
    } catch {
      // 忽略
    }
    scheduleScreenCaptureSync()
    requestScreenCaptureKeyframe()
  }

  function closeScreenStreamsForToken(token, message) {
    const key = String(token || '')
    if (!key) return
    let closedAny = false
    const text = message || '访问授权已撤销，请重新连接'
    for (const subscriber of [...screenStreams]) {
      if (!subscriber.token || subscriber.token !== key) continue
      subscriber.closed = true
      screenStreams.delete(subscriber)
      closedAny = true
      try {
        if (!subscriber.res.writableEnded) {
          subscriber.res.write(buildStreamPacket({ error: text, size: 0 }, null))
          subscriber.res.end()
        }
      } catch {
        // 忽略
      }
    }
    if (closedAny) {
      if (!screenStreams.size) {
        stopScreenCaptureSession()
      } else {
        scheduleScreenCaptureSync()
      }
    }
  }

  function closeActiveInputStreamsForToken(token, message) {
    const key = String(token || '')
    const text = message || '访问授权已撤销，请重新连接'
    for (const item of [...activeInputStreams]) {
      if (!item || item.closed) continue
      if (key && item.token !== key) continue
      item.close(text)
    }
  }

  function revokeIncomingToken(token, message) {
    const key = String(token || '')
    if (!key || !incomingTokens.has(key)) return false
    incomingTokens.delete(key)
    const text = message || '访问授权已撤销，请重新连接'
    closeScreenStreamsForToken(key, text)
    closeActiveInputStreamsForToken(key, text)
    releaseAllInputs()
    emitUpdatedSoon()
    return true
  }

  function getCaptureAssetPath(fileName) {
    const unpacked = app.isPackaged
      ? path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', fileName)
      : ''
    if (unpacked && fs.existsSync(unpacked)) return unpacked
    const local = path.join(__dirname, fileName)
    if (fs.existsSync(local)) return local
    return unpacked || local
  }

  function createScreenCaptureWindow() {
    if (screenCaptureWindow && !screenCaptureWindow.isDestroyed()) return screenCaptureWindow
    if (screenCaptureWindowReady) return screenCaptureWindow
    screenCaptureWindowReady = new Promise((resolve) => {
      let done = false
      const finish = (ok) => {
        if (done) return
        done = true
        resolve(Boolean(ok))
      }
      let win = null
      const fail = (message) => {
        finish(false)
        if (screenCaptureWindow === win) {
          screenCaptureWindow = null
          screenCaptureWindowReady = null
        }
        try {
          if (win && !win.isDestroyed()) win.destroy()
        } catch {
          // 忽略
        }
        if (activeCaptureId && !stopped) handleScreenCaptureFailure(message)
      }
      try {
        win = new BrowserWindow({
          show: false,
          width: 640,
          height: 360,
          skipTaskbar: true,
          focusable: false,
          webPreferences: {
            preload: getCaptureAssetPath('p2p-capture-preload.js'),
            backgroundThrottling: false,
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
            spellcheck: false,
            devTools: false
          }
        })
        screenCaptureWindow = win
        try {
          win.setMenuBarVisibility(false)
        } catch {
          // 忽略
        }
        win.on('closed', () => {
          if (screenCaptureWindow === win) {
            screenCaptureWindow = null
            screenCaptureWindowReady = null
          }
          if (activeCaptureId && !stopped) handleScreenCaptureFailure('屏幕采集窗口已关闭')
        })
        win.webContents.on('render-process-gone', () => {
          fail('屏幕采集进程异常退出')
        })
        win.webContents.once('did-finish-load', () => finish(true))
        win.webContents.once('did-fail-load', (_event, code, description) => {
          fail(`屏幕采集窗口加载失败：${description || code}`)
        })
        win.loadFile(getCaptureAssetPath('p2p-capture.html')).catch(() => fail('屏幕采集窗口加载失败'))
      } catch {
        if (screenCaptureWindow === win) {
          screenCaptureWindow = null
          screenCaptureWindowReady = null
        }
        finish(false)
      }
    })
    return screenCaptureWindow
  }

  function prewarmScreenCapture() {
    if (stopped) return
    if (!screenCaptureWindow || screenCaptureWindow.isDestroyed()) createScreenCaptureWindow()
  }

  function stopScreenCaptureSession() {
    if (screenCaptureStartTimer) {
      clearTimeout(screenCaptureStartTimer)
      screenCaptureStartTimer = null
    }
    if (captureBitrateRestoreTimer) {
      clearTimeout(captureBitrateRestoreTimer)
      captureBitrateRestoreTimer = null
    }
    const id = activeCaptureId
    activeCaptureId = ''
    screenCaptureConfig = null
    if (id && screenCaptureWindow && !screenCaptureWindow.isDestroyed()) {
      try {
        screenCaptureWindow.webContents.send('p2p:capture:stop', id)
      } catch {
        // 忽略
      }
    }
  }

  function handleScreenCaptureFailure(message) {
    if (stopped) return
    stopScreenCaptureSession()
    if (!screenStreams.size) return
    const text = String(message || '屏幕采集失败')
    const packet = buildStreamPacket({ error: text, size: 0 }, null)
    for (const subscriber of [...screenStreams]) {
      subscriber.closed = true
      screenStreams.delete(subscriber)
      try {
        if (!subscriber.res.writableEnded) {
          subscriber.res.write(packet)
          subscriber.res.end()
        }
      } catch {
        // 忽略
      }
    }
  }

  function requestScreenCaptureKeyframe() {
    if (!activeCaptureId) return
    if (!screenCaptureWindow || screenCaptureWindow.isDestroyed()) return
    try {
      screenCaptureWindow.webContents.send('p2p:capture:keyframe', activeCaptureId)
    } catch {
      // 忽略
    }
  }

  const CONTROL_INPUT_BITRATE_CAP = 5000000

  function applyScreenCaptureInputBitrate(active) {
    if (!screenCaptureConfig || !activeCaptureId) return
    // 手动码率保持固定，不再随操作自动降低
    if (screenCaptureConfig.manualBitrate) return
    const baseBitrate = Number(screenCaptureConfig.baseBitrate) || Number(screenCaptureConfig.bitrate) || 0
    if (!baseBitrate) return
    const baseFps = Number(screenCaptureConfig.baseFps) || Number(screenCaptureConfig.fps) || 60
    // 高码率档位在操作期间临时降低码率，优先保证鼠标跟手，帧率与分辨率保持不变
    const reduceForInput = active && baseBitrate > 6000000
    const target = reduceForInput ? Math.min(baseBitrate, CONTROL_INPUT_BITRATE_CAP) : baseBitrate
    const targetFps = baseFps
    if (
      Number(screenCaptureConfig.currentBitrate) === target &&
      Number(screenCaptureConfig.currentMaxFps) === targetFps
    ) {
      return
    }
    screenCaptureConfig.currentBitrate = target
    screenCaptureConfig.currentMaxFps = targetFps
    if (!screenCaptureWindow || screenCaptureWindow.isDestroyed()) return
    try {
      screenCaptureWindow.webContents.send('p2p:capture:bitrate', {
        captureId: activeCaptureId,
        bitrate: target,
        maxFps: targetFps
      })
    } catch {
      // 忽略
    }
  }

  function scheduleCaptureBitrateRestore() {
    if (captureBitrateRestoreTimer) return
    captureBitrateRestoreTimer = setTimeout(() => {
      captureBitrateRestoreTimer = null
      if (!screenCaptureConfig) return
      if (Date.now() - lastRemoteInputAt < 1200) {
        scheduleCaptureBitrateRestore()
        return
      }
      applyScreenCaptureInputBitrate(false)
    }, 1300)
  }

  function noteRemoteInputActivity() {
    lastRemoteInputAt = Date.now()
    if (!screenCaptureConfig) return
    applyScreenCaptureInputBitrate(true)
    scheduleCaptureBitrateRestore()
  }

  function scheduleScreenCaptureSync() {
    if (stopped) return
    if (screenCaptureSyncing) {
      screenCaptureSyncAgain = true
      return
    }
    screenCaptureSyncing = true
    const run = async () => {
      const primary = [...screenStreams].find((item) => !item.closed)
      if (!primary) {
        stopScreenCaptureSession()
        return
      }
      try {
        const ok = await configureScreenCapture(primary)
        if (!ok) throw new Error('屏幕采集窗口不可用')
      } catch {
        if (!stopped && screenStreams.size) {
          handleScreenCaptureFailure('屏幕采集启动失败，请稍后重试')
        }
      }
    }
    run()
      .catch(() => {})
      .finally(() => {
        screenCaptureSyncing = false
        if (screenCaptureSyncAgain) {
          screenCaptureSyncAgain = false
          scheduleScreenCaptureSync()
        }
      })
  }

  async function configureScreenCapture(subscriber) {
    const displays = screen.getAllDisplays()
    if (!displays.length) throw new Error('未检测到显示器')
    const primaryDisplay = screen.getPrimaryDisplay()
    const primaryIndex = Math.max(0, displays.findIndex((item) => item.id === primaryDisplay.id))
    const index =
      Number.isInteger(subscriber.displayIndex) &&
      subscriber.displayIndex >= 0 &&
      subscriber.displayIndex < displays.length
        ? subscriber.displayIndex
        : primaryIndex
    const display = displays[index] || primaryDisplay
    const bounds = display.bounds || { x: 0, y: 0, width: display.size.width, height: display.size.height }
    let rect = null
    try {
      if (typeof screen.dipToScreenRect === 'function') {
        rect = screen.dipToScreenRect(null, bounds)
      }
    } catch {
      rect = null
    }
    if (!rect || !(rect.width > 0) || !(rect.height > 0)) {
      const scale = Number(display.scaleFactor) || 1
      rect = {
        x: Math.round(bounds.x * scale),
        y: Math.round(bounds.y * scale),
        width: Math.max(1, Math.round(bounds.width * scale)),
        height: Math.max(1, Math.round(bounds.height * scale))
      }
    }
    const rawWidth = Math.max(1, Math.round(rect.width))
    const rawHeight = Math.max(1, Math.round(rect.height))
    const maxWidth = clampNumber(subscriber.widthOption, SCREEN_LIMITS.minWidth, SCREEN_LIMITS.maxWidth, 1280)
    const quality = clampNumber(subscriber.qualityOption, SCREEN_LIMITS.minQuality, SCREEN_LIMITS.maxQuality, 60)
    let width = Math.min(rawWidth, maxWidth)
    let height = Math.max(1, Math.round((rawHeight * width) / rawWidth))
    width = Math.max(2, width - (width % 2))
    height = Math.max(2, height - (height % 2))
    const fps = clampNumber(subscriber.maxFps, 1, STREAM_MAX_FPS, 60)
    const pixelRate = width * height * fps
    // 观看端手动设置的码率优先；未设置时按分辨率、帧率与画质自动计算
    const requestedBitrate = Number(subscriber.bitrateOption)
    const manualBitrate =
      Number.isFinite(requestedBitrate) && requestedBitrate > 0
        ? clampNumber(requestedBitrate, 1500000, 30000000, 0)
        : 0
    const bitrate =
      manualBitrate ||
      Math.min(
        24000000,
        Math.max(2500000, Math.round(pixelRate * (0.075 + Math.max(0, quality - 55) * 0.0016)))
      )
    const key = `${display.id}:${index}:${width}x${height}:q${quality}:fps${fps}:b${bitrate}`
    if (screenCaptureConfig?.key === key && activeCaptureId && screenCaptureWindow && !screenCaptureWindow.isDestroyed()) {
      return true
    }
    stopScreenCaptureSession()
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1, height: 1 },
      fetchWindowIcons: false
    })
    if (!sources.length) return false
    const source =
      sources.find((item) => String(item.display_id) === String(display.id)) ||
      sources.find((item) => String(item.display_id) === String(primaryDisplay.id)) ||
      sources[index] ||
      sources[0]
    if (!source) return false
    const win = createScreenCaptureWindow()
    if (!win || win.isDestroyed()) return false
    const ready = await Promise.race([
      screenCaptureWindowReady || Promise.resolve(false),
      new Promise((resolve) => setTimeout(() => resolve(false), 5000))
    ])
    if (!ready || !win || win.isDestroyed()) return false
    try {
      win.setSkipTaskbar(true)
      win.setOpacity(0)
      win.setIgnoreMouseEvents(true)
    } catch {
      // 忽略
    }
    if (!win.isVisible()) {
      try {
        win.showInactive()
      } catch {
        // 忽略
      }
    }
    const captureId = `cap-${Date.now().toString(36)}-${++screenCaptureSeq}`
    activeCaptureId = captureId
    screenCaptureConfig = {
      key,
      captureId,
      displayIndex: index,
      displayCount: displays.length,
      width,
      height,
      fps,
      bitrate,
      baseBitrate: bitrate,
      currentBitrate: bitrate,
      baseFps: fps,
      currentMaxFps: fps,
      manualBitrate: manualBitrate > 0
    }
    try {
      win.webContents.send('p2p:capture:start', {
        captureId,
        sourceId: source.id,
        width,
        height,
        fps,
        bitrate
      })
    } catch {
      activeCaptureId = ''
      screenCaptureConfig = null
      return false
    }
    if (Date.now() - lastRemoteInputAt < 1500) {
      applyScreenCaptureInputBitrate(true)
    }
    if (screenCaptureStartTimer) clearTimeout(screenCaptureStartTimer)
    screenCaptureStartTimer = setTimeout(() => {
      screenCaptureStartTimer = null
      if (activeCaptureId === captureId) handleScreenCaptureFailure('屏幕采集启动超时')
    }, 7000)
    return true
  }

  function handleScreenCaptureChunk(event, payload) {
    if (!screenCaptureWindow || event.sender !== screenCaptureWindow.webContents) return
    if (!payload || !screenCaptureConfig || !activeCaptureId) return
    if (String(payload.captureId || '') !== activeCaptureId) return
    if (screenCaptureStartTimer) {
      clearTimeout(screenCaptureStartTimer)
      screenCaptureStartTimer = null
    }
    const config = screenCaptureConfig
    let data
    if (Buffer.isBuffer(payload.data)) data = payload.data
    else if (payload.data instanceof Uint8Array) {
      data = Buffer.from(payload.data.buffer, payload.data.byteOffset, payload.data.byteLength)
    } else {
      data = Buffer.from(payload.data || [])
    }
    if (!data.length) return
    const isKey = Boolean(payload.key)
    const seq = ++screenStreamSeq
    const header = {
      seq,
      key: isKey ? 1 : 0,
      ts: Number(payload.timestamp) || 0,
      width: Number(payload.width) || config.width,
      height: Number(payload.height) || config.height,
      displayIndex: config.displayIndex,
      displayCount: config.displayCount,
      size: data.length
    }
    const packet = buildStreamPacket(header, data)
    for (const subscriber of [...screenStreams]) {
      if (subscriber.closed || subscriber.res.writableEnded || subscriber.res.destroyed) continue
      if (subscriber.token && !incomingTokens.has(subscriber.token)) {
        closeScreenStreamsForToken(subscriber.token, '访问授权已撤销，请重新连接')
        continue
      }
      if (subscriber.displayIndex !== undefined && subscriber.displayIndex !== config.displayIndex) continue
      if (subscriber.waitKeyframe && !isKey) continue
      const buffered = Number(subscriber.res.writableLength) || 0
      if (!isKey) {
        if (subscriber.waitKeyframe) continue
        if (buffered > 131072) {
          subscriber.waitKeyframe = true
          const now = Date.now()
          if (now - (subscriber.lastKeyframeRequestAt || 0) > 800) {
            subscriber.lastKeyframeRequestAt = now
            requestScreenCaptureKeyframe()
          }
          continue
        }
      } else {
        // 关键帧体积较大，队列压力很高时先跳过，等待队列排空后的关键帧
        if (buffered > 1048576) continue
        subscriber.waitKeyframe = false
      }
      if (buffered > 2097152) continue
      try {
        subscriber.res.write(packet)
      } catch {
        subscriber.closed = true
        screenStreams.delete(subscriber)
      }
    }
  }

  function handleScreenCaptureError(event, payload) {
    if (!screenCaptureWindow || event.sender !== screenCaptureWindow.webContents) return
    if (!payload || String(payload.captureId || '') !== activeCaptureId) return
    handleScreenCaptureFailure(String(payload.message || '屏幕采集失败'))
  }

  function handleInputStream(req, res, token) {
    const tokenKey = String(token || '')
    let buffer = ''
    let closed = false
    const item = {
      token: tokenKey,
      req,
      res,
      closed: false,
      close: () => cleanup(true)
    }
    const cleanup = (destroyRequest) => {
      if (closed) return
      closed = true
      item.closed = true
      activeInputStreams.delete(item)
      if (!activeInputStreams.size) releaseAllInputs()
      try {
        if (!res.writableEnded) res.end()
      } catch {
        // 忽略
      }
      if (destroyRequest) {
        try {
          if (!req.destroyed) req.destroy()
        } catch {
          // 忽略
        }
      }
    }
    activeInputStreams.add(item)
    try {
      req.socket?.setNoDelay?.(true)
      req.socket?.setKeepAlive?.(true, 5000)
      req.socket?.setTimeout?.(0)
    } catch {
      // 忽略
    }
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Connection: 'keep-alive'
    })
    try {
      res.flushHeaders()
    } catch {
      // 忽略
    }
    const processLine = (line) => {
      const text = String(line || '').trim()
      if (!text) return
      let payload
      try {
        payload = JSON.parse(text)
      } catch {
        return
      }
      if (!payload || typeof payload !== 'object') return
      const hasItemDisplay = payload.displayIndex !== undefined && payload.displayIndex !== null
      const itemDisplay =
        hasItemDisplay && Number.isInteger(Number(payload.displayIndex))
          ? Number(payload.displayIndex)
          : undefined
      applyLocalInput(payload, itemDisplay)
    }
    req.on('data', (chunk) => {
      if (closed) return
      if (!incomingTokens.has(tokenKey)) {
        cleanup(true)
        return
      }
      buffer += chunk.toString('utf8')
      if (buffer.length > MAX_JSON_BODY) {
        buffer = ''
        cleanup(true)
        return
      }
      let idx
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 1)
        processLine(line)
      }
    })
    req.on('end', () => {
      if (buffer.trim()) processLine(buffer)
      cleanup(false)
    })
    req.on('aborted', () => cleanup(true))
    req.on('error', () => cleanup(true))
    res.on('close', () => cleanup(true))
    res.on('error', () => cleanup(true))
  }

  async function handleHttpRequest(req, res) {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const pathname = url.pathname
      if (req.method === 'OPTIONS') {
        res.writeHead(204)
        res.end()
        return
      }
      if (String(req.headers['x-toas-p2p'] || '') !== PROTOCOL_HEADER) {
        jsonResponse(res, 403, { ok: false, error: '非法请求来源' })
        return
      }
      if (pathname === '/api/p2p/info' && req.method === 'GET') {
        jsonResponse(res, 200, {
          ok: true,
          id: deviceId,
          name: deviceName,
          hasPassword: Boolean(accessPassword),
          version: appVersion,
          platform: platformLabel
        })
        return
      }
      if (pathname === '/api/p2p/request-access' && req.method === 'POST') {
        await handleAccessRequest(req, res)
        return
      }

      const token = String(req.headers['x-toas-token'] || '')
      const grant = incomingTokens.get(token)
      if (!grant) {
        jsonResponse(res, 403, { ok: false, error: '未授权或授权已失效' })
        return
      }

      if (pathname === '/api/p2p/files/list' && req.method === 'GET') {
        const result = await listLocalDirectory(url.searchParams.get('path') || '')
        jsonResponse(res, 200, result)
        return
      }
      if (pathname === '/api/p2p/files/download' && req.method === 'GET') {
        await handleLocalDownload(req, res, url.searchParams.get('path') || '')
        return
      }
      if (pathname === '/api/p2p/screen/stream' && req.method === 'GET') {
        await handleScreenStream(req, res, url, token)
        return
      }
      if (pathname === '/api/p2p/screen/keyframe' && (req.method === 'POST' || req.method === 'GET')) {
        requestScreenCaptureKeyframe()
        jsonResponse(res, 200, {
          ok: true,
          active: Boolean(activeCaptureId)
        })
        return
      }
      if (pathname === '/api/p2p/input-stream' && req.method === 'POST') {
        handleInputStream(req, res, token)
        return
      }
      if (pathname === '/api/p2p/input' && req.method === 'POST') {
        const body = await readJsonBody(req)
        const hasBodyDisplay = body?.displayIndex !== undefined && body?.displayIndex !== null
        const bodyDisplay = hasBodyDisplay && Number.isInteger(Number(body.displayIndex))
          ? Number(body.displayIndex)
          : undefined
        if (Array.isArray(body?.events)) {
          for (const item of body.events) {
            if (!item || typeof item !== 'object') continue
            const hasItemDisplay = item.displayIndex !== undefined && item.displayIndex !== null
            const itemDisplay = hasItemDisplay && Number.isInteger(Number(item.displayIndex))
              ? Number(item.displayIndex)
              : bodyDisplay
            applyLocalInput(item, itemDisplay)
          }
        } else {
          applyLocalInput(body, bodyDisplay)
        }
        jsonResponse(res, 200, { ok: true })
        return
      }
      if (pathname === '/api/p2p/revoke' && req.method === 'POST') {
        revokeIncomingToken(token, '访问授权已撤销，请重新连接')
        jsonResponse(res, 200, { ok: true })
        return
      }
      jsonResponse(res, 404, { ok: false, error: '接口不存在' })
    } catch (error) {
      jsonResponse(res, 500, { ok: false, error: error?.message || '服务处理失败' })
    }
  }

  async function handleAccessRequest(req, res) {
    let body
    try {
      body = await readJsonBody(req)
    } catch (error) {
      jsonResponse(res, 400, { ok: false, error: error?.message || '请求格式错误' })
      return
    }
    const fromId = String(body?.fromId || '').trim().slice(0, 100)
    const fromName = sanitizeName(body?.fromName, '未知设备')
    const remoteIp = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '')
    if (!fromId) {
      jsonResponse(res, 400, { ok: false, error: '缺少请求方设备信息' })
      return
    }
    for (const [token, grant] of incomingTokens) {
      if (grant.peerId === fromId) {
        jsonResponse(res, 200, { ok: true, token, hostName: deviceName })
        return
      }
    }
    const submittedPassword = String(body?.password || '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 64)
    if (accessPassword && submittedPassword) {
      if (verifyAccessPassword(submittedPassword)) {
        const token = crypto.randomBytes(24).toString('hex')
        incomingTokens.set(token, {
          peerId: fromId,
          peerName: fromName,
          grantedAt: Date.now(),
          autoApproved: true
        })
        prewarmInputProcess()
        prewarmScreenCapture()
        emitUpdatedSoon()
        jsonResponse(res, 200, { ok: true, token, hostName: deviceName, autoApproved: true })
        return
      }
      await new Promise((resolve) => setTimeout(resolve, 300))
      jsonResponse(res, 403, { ok: false, code: 'INVALID_PASSWORD', error: '连接密码错误' })
      return
    }
    if (pendingAccess.has(fromId)) {
      jsonResponse(res, 423, { ok: false, error: '对方正在等待本机确认访问请求' })
      return
    }
    pendingAccess.add(fromId)
    let allowed = false
    let cancelled = false
    const confirmation = requestAccessConfirmation({ fromId, fromName, ip: remoteIp })
    const onAborted = () => {
      if (res.writableEnded) return
      cancelled = true
      confirmation.cancel()
    }
    req.on('aborted', onAborted)
    res.on('close', onAborted)
    try {
      allowed = await confirmation.promise
    } finally {
      pendingAccess.delete(fromId)
      req.removeListener('aborted', onAborted)
      res.removeListener('close', onAborted)
    }
    if (cancelled || res.destroyed) return
    if (!allowed) {
      jsonResponse(res, 403, { ok: false, error: '对方拒绝了访问请求' })
      return
    }
    const token = crypto.randomBytes(24).toString('hex')
    incomingTokens.set(token, { peerId: fromId, peerName: fromName, grantedAt: Date.now() })
    prewarmInputProcess()
    prewarmScreenCapture()
    emitUpdatedSoon()
    jsonResponse(res, 200, { ok: true, token, hostName: deviceName })
  }

  function requestAccessConfirmation(info) {
    let cancelFn = () => {}
    const promise = new Promise((resolve) => {
      const win = getWindow()
      if (!win || win.isDestroyed()) {
        resolve(false)
        return
      }
      if (win.isMinimized()) win.restore()
      if (!win.isVisible()) win.show()
      win.focus()
      try {
        win.flashFrame(true)
      } catch {
        // 忽略任务栏闪烁失败
      }
      const requestId = crypto.randomUUID()
      let settled = false
      const finish = (allowed) => {
        if (settled) return
        settled = true
        const item = pendingConfirmations.get(requestId)
        if (item) {
          clearTimeout(item.timer)
          pendingConfirmations.delete(requestId)
        }
        resolve(Boolean(allowed))
      }
      const timer = setTimeout(() => {
        if (settled) return
        pendingConfirmations.delete(requestId)
        sendToRenderers('p2p:access-cancel', { requestId })
        finish(false)
      }, 120000)
      pendingConfirmations.set(requestId, { finish, timer })
      cancelFn = () => {
        if (settled) return
        sendToRenderers('p2p:access-cancel', { requestId })
        finish(false)
      }
      sendToRenderers('p2p:access-request', {
        requestId,
        peerId: info.fromId,
        peerName: info.fromName,
        ip: info.ip || '',
        requestedAt: Date.now()
      })
    })
    return {
      promise,
      cancel: () => cancelFn()
    }
  }

  function startHttpServer() {
    return new Promise((resolve) => {
      const server = http.createServer((req, res) => {
        handleHttpRequest(req, res).catch((error) => {
          jsonResponse(res, 500, { ok: false, error: error?.message || '服务处理失败' })
        })
      })
      httpServer = server
      // 输入长连接需要长期保持，禁用请求超时
      try {
        server.requestTimeout = 0
      } catch {
        // 忽略
      }
      const listen = (port) => {
        server.once('error', (error) => {
          if (error.code === 'EADDRINUSE' && port !== 0) {
            listen(0)
            return
          }
          httpError = error?.message || '远程服务启动失败'
          emitUpdatedSoon()
          resolve()
        })
        server.listen(port, '0.0.0.0', () => {
          servicePort = server.address()?.port || 0
          httpError = ''
          server.on('error', (error) => {
            httpError = error?.message || '远程服务异常'
            emitUpdatedSoon()
          })
          emitUpdatedSoon()
          resolve()
        })
      }
      listen(DEFAULT_HTTP_PORT)
    })
  }

  async function downloadRemoteFile(peerId, remotePath) {
    const tokenRes = await ensureOutgoingToken(peerId, undefined, true)
    if (!tokenRes.ok) return tokenRes
    const peer = peers.get(peerId)
    if (!peer) return { ok: false, error: '对方设备不在线' }
    const baseName = path.basename(String(remotePath || '')) || 'download'
    const win = getWindow()
    const saveOptions = {
      title: '保存远程文件',
      defaultPath: path.join(app.getPath('downloads'), baseName)
    }
    const saved = win && !win.isDestroyed()
      ? await dialog.showSaveDialog(win, saveOptions)
      : await dialog.showSaveDialog(saveOptions)
    if (saved.canceled || !saved.filePath) return { ok: false, canceled: true }
    const tempPath = `${saved.filePath}.part-${Date.now().toString(36)}`
    const remotePathText = String(remotePath || '')
    const reportProgress = (received, total, done) => {
      sendToRenderers('p2p:download-progress', {
        peerId,
        remotePath: remotePathText,
        received,
        total,
        done
      })
    }
    try {
      await new Promise((resolve, reject) => {
        const req = http.request(
          {
            host: peer.ip,
            port: peer.port,
            path: `/api/p2p/files/download?path=${encodeURIComponent(remotePathText)}`,
            method: 'GET',
            timeout: 30000,
            agent: httpAgent,
            headers: { 'x-toas-token': tokenRes.token, 'x-toas-p2p': PROTOCOL_HEADER }
          },
          (res) => {
            if (res.statusCode !== 200) {
              const chunks = []
              res.on('data', (chunk) => chunks.push(chunk))
              res.on('end', () => {
                let message = '下载失败'
                try {
                  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
                  if (parsed?.error) message = parsed.error
                } catch {
                  // 忽略解析失败
                }
                if (res.statusCode === 403) {
                  invalidateOutgoingSession(peerId, message)
                }
                reject(new Error(message))
              })
              return
            }
            const total = Number(res.headers['content-length']) || 0
            let received = 0
            let lastReport = 0
            reportProgress(0, total, false)
            res.on('data', (chunk) => {
              received += chunk.length
              const now = Date.now()
              if (now - lastReport >= 150) {
                lastReport = now
                reportProgress(received, total, false)
              }
            })
            const file = fs.createWriteStream(tempPath)
            let settled = false
            const fail = (error) => {
              if (settled) return
              settled = true
              try {
                file.destroy()
              } catch {
                // 忽略
              }
              reject(error)
            }
            res.on('error', fail)
            file.on('error', fail)
            file.on('finish', () => {
              if (settled) return
              settled = true
              reportProgress(received, total, true)
              resolve()
            })
            res.pipe(file)
          }
        )
        req.on('timeout', () => req.destroy(new Error('下载超时')))
        req.on('error', reject)
        req.end()
      })
      try {
        await fs.promises.rm(saved.filePath, { force: true })
      } catch {
        // 忽略旧文件删除失败
      }
      await fs.promises.rename(tempPath, saved.filePath)
      return { ok: true, path: saved.filePath }
    } catch (error) {
      try {
        await fs.promises.rm(tempPath, { force: true })
      } catch {
        // 忽略临时文件清理失败
      }
      return { ok: false, error: friendlyError(error) }
    }
  }

  function stopInputProcess() {
    if (!inputProcess) return
    try {
      inputProcess.kill()
    } catch {
      // 忽略
    }
    inputProcess = null
  }

  function ensureWinKeyHookProcess() {
    if (process.platform !== 'win32') return null
    if (winKeyHookProcess && !winKeyHookProcess.killed && winKeyHookProcess.exitCode === null) {
      return winKeyHookProcess
    }
    const scriptPath = getWinKeyHookScriptPath()
    if (!scriptPath || !fs.existsSync(scriptPath)) return null
    try {
      const child = spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-WindowStyle',
          'Hidden',
          '-File',
          scriptPath
        ],
        { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }
      )
      winKeyHookProcess = child
      winKeyHookReady = false
      winKeyHookEnabled = false
      let buffer = ''
      child.stdout.setEncoding('utf8')
      child.stdout.on('data', (chunk) => {
        buffer += chunk
        let index = buffer.indexOf('\n')
        while (index >= 0) {
          const line = buffer.slice(0, index).trim()
          buffer = buffer.slice(index + 1)
          if (line === 'ready') {
            winKeyHookReady = true
            syncWinKeyHookState()
            for (const waiter of winKeyHookReadyWaiters.splice(0)) {
              try {
                waiter(true)
              } catch {
                // 忽略
              }
            }
          } else if (line === 'enabled') {
            winKeyHookEnabled = true
            for (const waiter of winKeyHookEnabledWaiters.splice(0)) {
              try {
                waiter(true)
              } catch {
                // 忽略
              }
            }
          } else if (line === 'disabled') {
            winKeyHookEnabled = false
          } else if (line.startsWith('win ')) {
            const parts = line.split(' ')
            const action = parts[1]
            const vk = Number(parts[2]) || 91
            if (action === 'down' || action === 'up') forwardCapturedWinKey(action, vk)
          }
          index = buffer.indexOf('\n')
        }
      })
      const handleHookClosed = () => {
        if (winKeyHookProcess !== child) return
        winKeyHookProcess = null
        winKeyHookReady = false
        winKeyHookEnabled = false
        for (const waiter of winKeyHookReadyWaiters.splice(0)) {
          try {
            waiter(false)
          } catch {
            // 忽略
          }
        }
        for (const waiter of winKeyHookEnabledWaiters.splice(0)) {
          try {
            waiter(false)
          } catch {
            // 忽略
          }
        }
      }
      child.on('exit', handleHookClosed)
      child.on('error', handleHookClosed)
    } catch {
      winKeyHookProcess = null
      winKeyHookReady = false
    }
    return winKeyHookProcess
  }

  function writeWinKeyHook(line) {
    const child = winKeyHookProcess
    if (!child?.stdin || child.stdin.destroyed) return
    try {
      child.stdin.write(`${line}\n`)
    } catch {
      // 忽略
    }
  }

  function syncWinKeyHookState() {
    if (!winKeyHookProcess || !winKeyHookReady) return
    writeWinKeyHook(winKeyCaptureEnabled && winKeyCapturePeerId ? 'enable' : 'disable')
  }

  function setWinKeyCapture(peerId, enabled) {
    const nextPeerId = enabled ? String(peerId || '') : ''
    const nextEnabled = Boolean(enabled && nextPeerId)
    if (!nextEnabled) {
      for (const waiter of winKeyHookEnabledWaiters.splice(0)) {
        try {
          waiter(false)
        } catch {
          // 忽略
        }
      }
    }
    if (winKeyCaptureEnabled === nextEnabled && winKeyCapturePeerId === nextPeerId) {
      if (nextEnabled) {
        ensureWinKeyHookProcess()
        syncWinKeyHookState()
      }
      return
    }
    winKeyCaptureEnabled = nextEnabled
    winKeyCapturePeerId = nextPeerId
    if (nextEnabled) ensureWinKeyHookProcess()
    syncWinKeyHookState()
  }

  function waitForWinKeyHookReady(timeoutMs = 3000) {
    if (process.platform !== 'win32') return Promise.resolve(false)
    if (winKeyHookReady && winKeyHookProcess) return Promise.resolve(true)
    ensureWinKeyHookProcess()
    if (winKeyHookReady && winKeyHookProcess) return Promise.resolve(true)
    if (!winKeyHookProcess) return Promise.resolve(false)
    return new Promise((resolve) => {
      let settled = false
      let timer = null
      const finish = (ok) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        const idx = winKeyHookReadyWaiters.indexOf(finish)
        if (idx >= 0) winKeyHookReadyWaiters.splice(idx, 1)
        resolve(ok)
      }
      timer = setTimeout(() => finish(false), timeoutMs)
      winKeyHookReadyWaiters.push(finish)
    })
  }

  function waitForWinKeyHookEnabled(timeoutMs = 2000) {
    if (winKeyHookEnabled && winKeyCaptureEnabled && winKeyCapturePeerId) return Promise.resolve(true)
    if (!winKeyHookProcess || !winKeyHookReady) return Promise.resolve(false)
    return new Promise((resolve) => {
      let settled = false
      let timer = null
      const finish = (ok) => {
        if (settled) return
        settled = true
        if (timer) clearTimeout(timer)
        const idx = winKeyHookEnabledWaiters.indexOf(finish)
        if (idx >= 0) winKeyHookEnabledWaiters.splice(idx, 1)
        resolve(ok)
      }
      timer = setTimeout(() => finish(false), timeoutMs)
      winKeyHookEnabledWaiters.push(finish)
    })
  }

  function forwardCapturedWinKey(action, vk) {
    if (!winKeyCaptureEnabled || !winKeyCapturePeerId) return
    const event = {
      type: action === 'down' ? 'keyDown' : 'keyUp',
      key: 'Meta',
      code: vk === 92 ? 'MetaRight' : 'MetaLeft',
      ctrlKey: false,
      altKey: false,
      shiftKey: false,
      metaKey: true
    }
    try {
      enqueueRemoteInput(winKeyCapturePeerId, event)
    } catch {
      // 忽略输入转发异常
    }
  }

  function stopWinKeyHook() {
    winKeyCaptureEnabled = false
    winKeyCapturePeerId = ''
    winKeyHookEnabled = false
    for (const waiter of winKeyHookReadyWaiters.splice(0)) {
      try {
        waiter(false)
      } catch {
        // 忽略
      }
    }
    for (const waiter of winKeyHookEnabledWaiters.splice(0)) {
      try {
        waiter(false)
      } catch {
        // 忽略
      }
    }
    if (!winKeyHookProcess) return
    try {
      winKeyHookProcess.kill()
    } catch {
      // 忽略
    }
    winKeyHookProcess = null
    winKeyHookReady = false
  }

  function closeInputStream(peerId) {
    const id = String(peerId || '')
    if (!id) return
    const item = inputStreams.get(id)
    if (!item) return
    inputStreams.delete(id)
    item.closed = true
    item.ready = false
    try {
      item.req?.destroy()
    } catch {
      // 忽略
    }
    try {
      item.res?.destroy()
    } catch {
      // 忽略
    }
  }

  function clearInputQueue(peerId) {
    if (peerId) {
      const id = String(peerId)
      inputQueues.delete(id)
      closeInputStream(id)
      inputStreamBackoff.delete(id)
      inputStreamUnsupported.delete(id)
    } else {
      for (const id of [...inputStreams.keys()]) closeInputStream(id)
      inputStreams.clear()
      inputQueues.clear()
      inputStreamBackoff.clear()
      inputStreamUnsupported.clear()
    }
  }

  function notifyInputWarning(message) {
    const now = Date.now()
    if (now - lastInputWarningAt < 1500) return
    lastInputWarningAt = now
    sendToRenderers('p2p:input-warning', { message })
  }

  function writeInputStreamEvent(item, inputEvent) {
    if (!item || item.closed || !item.req || item.req.destroyed || item.req.writableEnded) return false
    try {
      item.req.write(`${JSON.stringify(inputEvent)}\n`)
      return true
    } catch {
      return false
    }
  }

  function enqueueBatchInput(peerId, inputEvent) {
    const id = String(peerId || '')
    let queue = inputQueues.get(id)
    if (!queue) {
      queue = { items: [], sending: false }
      inputQueues.set(id, queue)
    }
    const last = queue.items[queue.items.length - 1]
    if (
      last &&
      last.type === 'mouseMove' &&
      inputEvent.type === 'mouseMove' &&
      last.displayIndex === inputEvent.displayIndex
    ) {
      queue.items[queue.items.length - 1] = inputEvent
    } else if (queue.items.length < 256) {
      queue.items.push(inputEvent)
    }
    if (!queue.sending) flushInputQueue(id)
  }

  function ensureInputStream(peerId) {
    const id = String(peerId || '')
    if (!id || inputStreamUnsupported.has(id)) return null
    const existing = inputStreams.get(id)
    if (existing && !existing.closed) return existing
    if ((inputStreamBackoff.get(id) || 0) > Date.now()) return null
    const peer = peers.get(id)
    const token = outgoingTokens.get(id)
    if (!peer || !token) return null
    const item = {
      req: null,
      res: null,
      ready: false,
      closed: false,
      pending: [],
      token,
      fail: null
    }
    inputStreams.set(id, item)
    const handleFailure = (markUnsupported, invalidate, extraEvent) => {
      if (item.closed) return
      item.closed = true
      item.ready = false
      if (inputStreams.get(id) === item) inputStreams.delete(id)
      const pending = item.pending.splice(0)
      if (extraEvent) pending.push(extraEvent)
      try {
        item.req?.destroy()
      } catch {
        // 忽略
      }
      try {
        item.res?.destroy()
      } catch {
        // 忽略
      }
      if (markUnsupported) inputStreamUnsupported.add(id)
      else inputStreamBackoff.set(id, Date.now() + 1500)
      if (invalidate) {
        setTimeout(() => invalidateOutgoingSession(id, '访问授权已失效，请重新连接'), 0)
        return
      }
      if (pending.length && outgoingTokens.get(id) && peers.get(id)) {
        for (const ev of pending) enqueueBatchInput(id, ev)
      }
    }
    item.fail = (extraEvent) => handleFailure(false, false, extraEvent)
    let req
    try {
      req = http.request(
        {
          host: peer.ip,
          port: peer.port,
          path: '/api/p2p/input-stream',
          method: 'POST',
          agent: false,
          headers: {
            'x-toas-p2p': PROTOCOL_HEADER,
            'x-toas-token': token,
            'Content-Type': 'application/x-ndjson',
            Accept: 'application/json',
            Connection: 'keep-alive',
            'Transfer-Encoding': 'chunked'
          }
        },
        (res) => {
          item.res = res
          if (res.statusCode !== 200) {
            res.resume()
            handleFailure(
              res.statusCode === 400 || res.statusCode === 404 || res.statusCode === 405,
              res.statusCode === 403,
              null
            )
            return
          }
          res.on('data', () => {})
          res.on('end', () => handleFailure(false, false, null))
          res.on('close', () => handleFailure(false, false, null))
          res.on('error', () => handleFailure(false, false, null))
          if (item.closed) return
          item.ready = true
          // 服务端已接受流式输入，之前写入的事件已确认送达，无需再回退批量发送
          item.pending.length = 0
        }
      )
    } catch {
      inputStreams.delete(id)
      item.closed = true
      inputStreamBackoff.set(id, Date.now() + 1500)
      return null
    }
    req.on('socket', (socket) => {
      try {
        socket.setNoDelay(true)
        socket.setKeepAlive(true, 5000)
      } catch {
        // 忽略
      }
    })
    req.on('error', () => handleFailure(false, false, null))
    req.on('close', () => {
      if (!item.closed && !item.ready) handleFailure(false, false, null)
    })
    item.req = req
    try {
      req.flushHeaders()
    } catch {
      // 忽略
    }
    return item
  }

  function enqueueRemoteInput(peerId, inputEvent) {
    if (!inputEvent || typeof inputEvent !== 'object') return
    const id = String(peerId || '')
    const peer = peers.get(id)
    const token = outgoingTokens.get(id)
    if (!peer || !token) {
      if (inputEvent.type !== 'reset') notifyInputWarning('输入未发送：尚未获得授权或对方已离线')
      return
    }
    prewarmInputProcess()
    const stream = ensureInputStream(id)
    if (stream) {
      if (!stream.ready) {
        const pending = stream.pending
        const last = pending[pending.length - 1]
        if (
          last &&
          last.type === 'mouseMove' &&
          inputEvent.type === 'mouseMove' &&
          last.displayIndex === inputEvent.displayIndex
        ) {
          pending[pending.length - 1] = inputEvent
        } else if (pending.length < 128) {
          pending.push(inputEvent)
        } else {
          const idx = pending.findIndex((ev) => ev.type === 'mouseMove')
          if (idx >= 0) pending[idx] = inputEvent
        }
      }
      if (writeInputStreamEvent(stream, inputEvent)) return
      stream.fail?.(stream.ready ? inputEvent : null)
      return
    }
    enqueueBatchInput(id, inputEvent)
  }

  async function flushInputQueue(peerId) {
    const queue = inputQueues.get(peerId)
    if (!queue || queue.sending) return
    const peer = peers.get(peerId)
    const token = outgoingTokens.get(peerId)
    if (!peer || !token) {
      inputQueues.delete(peerId)
      return
    }
    if (!queue.items.length) {
      inputQueues.delete(peerId)
      return
    }
    queue.sending = true
    try {
      const batch = queue.items.splice(0, 64)
      const result = await requestPeer(peer, 'POST', '/api/p2p/input', {
        token,
        body: { events: batch },
        timeout: 5000
      })
      if (result?._status === 403) {
        queue.items.length = 0
        invalidateOutgoingSession(peerId, '访问授权已失效，请重新连接')
      }
    } catch {
      // 网络短暂抖动时丢弃本批事件，避免输入延迟不断堆积
    }
    queue.sending = false
    if (queue.items.length) {
      flushInputQueue(peerId)
    } else if (inputQueues.get(peerId) === queue) {
      inputQueues.delete(peerId)
    }
  }

  function sendStreamEnded(sender, streamId, error) {
    if (!sender || sender.isDestroyed()) return
    try {
      sender.send('p2p:screen-stream-ended', { streamId, error: error || '' })
    } catch {
      // 忽略
    }
  }

  function closeScreenStreamClient(streamId, notifyError, error) {
    const item = screenStreamClients.get(streamId)
    if (!item) return
    screenStreamClients.delete(streamId)
    item.closed = true
    try {
      item.req?.destroy()
    } catch {
      // 忽略
    }
    try {
      item.res?.destroy()
    } catch {
      // 忽略
    }
    if (notifyError) sendStreamEnded(item.sender, streamId, error || '远程画面流已断开')
  }

  function invalidateOutgoingSession(peerId, message, notify = true) {
    const id = String(peerId || '')
    if (!id) return false
    const hadToken = outgoingTokens.delete(id)
    const hadPassword = peerPasswords.delete(id)
    clearInputQueue(id)
    let closedStreams = false
    for (const [streamId, item] of [...screenStreamClients]) {
      if (item.peerId === id) {
        closeScreenStreamClient(streamId, false)
        closedStreams = true
      }
    }
    if (hadToken || hadPassword || closedStreams) {
      emitUpdatedSoon()
      if (notify) {
        sendToRenderers('p2p:session-revoked', {
          peerId: id,
          message: message || '访问授权已失效，请重新连接'
        })
      }
    }
    return hadToken
  }

  function stopRendererScreenStreams(senderId) {
    for (const [streamId, item] of [...screenStreamClients]) {
      if (!senderId || item.senderId === senderId) {
        closeScreenStreamClient(streamId, false)
      }
    }
  }

  async function startRemoteScreenStream(sender, peerId, params) {
    const id = String(peerId || '')
    const senderId = sender?.id
    // 进入远程桌面前提前拉起 Win 键拦截辅助进程（默认不拦截），开启控制时零延迟生效
    ensureWinKeyHookProcess()
    stopRendererScreenStreams(senderId)
    if (!sender || sender.isDestroyed()) return { ok: false, error: '窗口已关闭' }
    const tokenRes = await ensureOutgoingToken(id, undefined, true)
    if (!tokenRes.ok) return tokenRes
    const peer = peers.get(id)
    if (!peer) return { ok: false, error: '对方设备不在线' }
    const query = new URLSearchParams()
    if (params?.display !== undefined && params?.display !== null && Number.isInteger(Number(params.display))) {
      query.set('display', String(Number(params.display)))
    }
    if (params?.width) query.set('width', String(params.width))
    if (params?.quality) query.set('quality', String(params.quality))
    if (params?.fps) query.set('fps', String(params.fps))
    if (params?.bitrate) query.set('bitrate', String(params.bitrate))
    const suffix = query.toString() ? `?${query.toString()}` : ''
    const streamId = `stream-${Date.now().toString(36)}-${++screenStreamClientSeq}`
    return await new Promise((resolve) => {
      let settled = false
      let closed = false
      let streamItem = null
      let pending = Buffer.alloc(0)
      const finish = (error, notify) => {
        if (closed) return
        if (streamItem?.closed) {
          closed = true
          return
        }
        closed = true
        if (screenStreamClients.get(streamId)?.req) {
          const item = screenStreamClients.get(streamId)
          if (item) {
            screenStreamClients.delete(streamId)
            try {
              item.res?.destroy()
            } catch {
              // 忽略
            }
            try {
              item.req?.destroy()
            } catch {
              // 忽略
            }
          }
        }
        if (!settled) {
          settled = true
          resolve({ ok: false, error: error || '无法获取远程画面' })
          return
        }
        if (error && AUTH_ERROR_PATTERN.test(String(error))) {
          invalidateOutgoingSession(id, String(error))
        }
        if (notify) sendStreamEnded(sender, streamId, error)
      }
      let req
      try {
        req = http.request(
          {
            host: peer.ip,
            port: peer.port,
            path: `/api/p2p/screen/stream${suffix}`,
            method: 'GET',
            agent: false,
            timeout: 9000,
            headers: {
              'x-toas-p2p': PROTOCOL_HEADER,
              'x-toas-token': tokenRes.token,
              Accept: 'application/x-toas-frames'
            }
          },
          (res) => {
            if (res.statusCode !== 200) {
              const chunks = []
              res.on('data', (chunk) => chunks.push(chunk))
              res.on('end', () => {
                let message = '无法获取远程画面'
                try {
                  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
                  if (parsed?.error) message = parsed.error
                } catch {
                  // 忽略
                }
                if (res.statusCode === 403) {
                  invalidateOutgoingSession(id, message)
                }
                finish(message, false)
              })
              res.on('error', () => finish('无法获取远程画面', false))
              return
            }
            streamItem = {
              req,
              res,
              sender,
              senderId,
              peerId: id,
              peerIp: peer.ip,
              peerPort: peer.port,
              token: tokenRes.token,
              closed: false
            }
            screenStreamClients.set(streamId, streamItem)
            if (!settled) {
              settled = true
              resolve({ ok: true, streamId })
            }
            res.on('data', (chunk) => {
              if (closed) return
              pending = pending.length ? Buffer.concat([pending, chunk]) : chunk
              while (pending.length >= 4) {
                const headerLen = pending.readUInt32BE(0)
                if (headerLen <= 0 || headerLen > 8192) {
                  finish('远程画面流数据异常', true)
                  return
                }
                if (pending.length < 4 + headerLen) break
                let header = null
                try {
                  header = JSON.parse(pending.subarray(4, 4 + headerLen).toString('utf8'))
                } catch {
                  finish('远程画面流数据异常', true)
                  return
                }
                if (header?.error) {
                  finish(String(header.error), true)
                  return
                }
                const size = Math.max(0, Number(header?.size) || 0)
                if (pending.length < 4 + headerLen + size) break
                const payloadBuffer = pending.subarray(4 + headerLen, 4 + headerLen + size)
                pending = pending.subarray(4 + headerLen + size)
                if (!sender.isDestroyed()) {
                  try {
                    sender.send('p2p:screen-frame', {
                      streamId,
                      seq: Number(header?.seq) || 0,
                      key: Boolean(header?.key),
                      timestamp: Number(header?.ts) || 0,
                      width: Number(header?.width) || 0,
                      height: Number(header?.height) || 0,
                      displayIndex: Number(header?.displayIndex) || 0,
                      displayCount: Number(header?.displayCount) || 1,
                      data: payloadBuffer
                    })
                  } catch {
                    // 渲染层已销毁
                  }
                }
              }
            })
            res.on('end', () => finish('远程画面流已结束', true))
            res.on('close', () => finish('远程画面流已断开', true))
            res.on('error', () => finish('远程画面流已断开', true))
          }
        )
      } catch (error) {
        resolve({ ok: false, error: friendlyError(error) })
        return
      }
      req.on('socket', (socket) => {
        try {
          socket.setKeepAlive(true, 5000)
          socket.setNoDelay(true)
        } catch {
          // 忽略
        }
      })
      req.on('timeout', () => req.destroy(new Error('连接远程桌面超时')))
      req.on('error', (error) => {
        finish(friendlyError(error), settled)
      })
      req.end()
    })
  }

  function registerIpc() {
    const { ipcMain } = require('electron')
    ipcMain.handle('p2p:get-status', () => getStatusSnapshot())
    ipcMain.handle('p2p:respond-access', (_event, requestId, allow) => {
      const item = pendingConfirmations.get(String(requestId || ''))
      if (!item) return { ok: false, error: '访问请求已失效' }
      const win = getWindow()
      if (win && !win.isDestroyed()) {
        try {
          win.flashFrame(false)
        } catch {
          // 忽略任务栏闪烁重置失败
        }
      }
      item.finish(Boolean(allow))
      return { ok: true }
    })
    ipcMain.handle('p2p:get-config', () => getConfig())
    ipcMain.handle('p2p:update-config', (_event, payload) => {
      try {
        return updateConfig(payload)
      } catch (error) {
        return { ok: false, error: error?.message || '保存设置失败' }
      }
    })
    ipcMain.handle('p2p:connect', async (_event, peerId, password) => {
      const id = String(peerId || '')
      if (pendingConnectRequests.has(id)) return { ok: false, error: '该设备正在连接中' }
      const state = { cancelled: false, req: null }
      pendingConnectRequests.set(id, state)
      try {
        const result = await ensureOutgoingToken(
          id,
          typeof password === 'string' ? password : '',
          false,
          {
            cancelled: () => state.cancelled,
            onRequest: (req) => {
              state.req = req
              if (state.cancelled) {
                try {
                  req.destroy()
                } catch {
                  // 忽略
                }
              }
            }
          }
        )
        if (state.cancelled) return { ok: false, code: 'CANCELED', error: '已取消连接' }
        return result.ok
          ? { ok: true, autoApproved: Boolean(result.autoApproved) }
          : result
      } catch (error) {
        if (state.cancelled) return { ok: false, code: 'CANCELED', error: '已取消连接' }
        return { ok: false, error: friendlyError(error) }
      } finally {
        if (pendingConnectRequests.get(id) === state) pendingConnectRequests.delete(id)
      }
    })
    ipcMain.handle('p2p:cancel-connect', (_event, peerId) => {
      const id = String(peerId || '')
      const state = pendingConnectRequests.get(id)
      if (!state) return { ok: true }
      state.cancelled = true
      pendingConnectRequests.delete(id)
      try {
        state.req?.destroy()
      } catch {
        // 忽略
      }
      return { ok: true }
    })
    ipcMain.handle('p2p:disconnect', async (_event, peerId) => {
      const id = String(peerId || '')
      const token = outgoingTokens.get(id)
      outgoingTokens.delete(id)
      peerPasswords.delete(id)
      clearInputQueue(id)
      for (const [streamId, item] of [...screenStreamClients]) {
        if (item.peerId === id) closeScreenStreamClient(streamId, true, '已断开与对方设备的连接')
      }
      emitUpdatedSoon()
      if (token) {
        const peer = peers.get(id)
        if (peer) {
          try {
            await requestPeer(peer, 'POST', '/api/p2p/revoke', { token, timeout: 5000 })
          } catch {
            // 对方离线时忽略撤销通知失败
          }
        }
      }
      return { ok: true }
    })
    ipcMain.handle('p2p:files-list', async (_event, peerId, remotePath) => {
      try {
        const result = await callPeerAuthorized(
          String(peerId || ''),
          'GET',
          `/api/p2p/files/list?path=${encodeURIComponent(String(remotePath || ''))}`,
          null,
          15000
        )
        if (!result?.ok) return { ok: false, error: result?.error || '读取远程目录失败' }
        return {
          ok: true,
          path: result.path || '',
          parent: result.parent || '',
          isRoot: Boolean(result.isRoot),
          entries: Array.isArray(result.entries) ? result.entries : []
        }
      } catch (error) {
        return { ok: false, error: friendlyError(error) }
      }
    })
    ipcMain.handle('p2p:file-download', async (_event, peerId, remotePath) => {
      try {
        return await downloadRemoteFile(String(peerId || ''), String(remotePath || ''))
      } catch (error) {
        return { ok: false, error: friendlyError(error) }
      }
    })
    ipcMain.handle('p2p:show-in-folder', (_event, localPath) => {
      try {
        const target = String(localPath || '')
        if (target && fs.existsSync(target)) shell.showItemInFolder(target)
        return { ok: true }
      } catch {
        return { ok: false }
      }
    })
    ipcMain.handle('p2p:add-manual-peer', async (_event, address) => {
      try {
        return await addManualPeer(address)
      } catch (error) {
        return { ok: false, error: friendlyError(error) }
      }
    })
    ipcMain.handle('p2p:remove-manual-peer', (_event, peerId) => {
      try {
        return removeManualPeer(peerId)
      } catch (error) {
        return { ok: false, error: error?.message || '移除设备失败' }
      }
    })
    ipcMain.handle('p2p:screen-stream-start', async (event, peerId, params) => {
      try {
        return await startRemoteScreenStream(event.sender, String(peerId || ''), params)
      } catch (error) {
        return { ok: false, error: friendlyError(error) }
      }
    })
    ipcMain.handle('p2p:screen-stream-stop', (_event, streamId) => {
      const id = String(streamId || '')
      if (id) closeScreenStreamClient(id, false)
      else stopRendererScreenStreams()
      return { ok: true }
    })
    ipcMain.handle('p2p:screen-stream-keyframe', (_event, streamId) => {
      const item = screenStreamClients.get(String(streamId || ''))
      if (!item || item.closed) return { ok: false, error: '画面流不存在' }
      if (!item.peerIp || !item.peerPort || !item.token) return { ok: false, error: '无法请求关键帧' }
      try {
        const req = http.request(
          {
            host: item.peerIp,
            port: item.peerPort,
            path: '/api/p2p/screen/keyframe',
            method: 'POST',
            agent: false,
            timeout: 3000,
            headers: {
              'x-toas-p2p': PROTOCOL_HEADER,
              'x-toas-token': item.token,
              'Content-Length': '0'
            }
          },
          (res) => res.resume()
        )
        req.on('error', () => {})
        req.on('timeout', () => req.destroy())
        req.end()
        return { ok: true }
      } catch (error) {
        return { ok: false, error: friendlyError(error) }
      }
    })
    ipcMain.on('p2p:remote-input', (_event, peerId, inputEvent) => {
      try {
        enqueueRemoteInput(String(peerId || ''), inputEvent)
      } catch {
        // 忽略输入处理异常
      }
    })
    ipcMain.handle('p2p:win-key-capture', async (_event, peerId, enabled) => {
      try {
        if (process.platform !== 'win32') return { ok: true, ready: false, unsupported: true }
        const want = Boolean(enabled)
        const id = String(peerId || '')
        if (!want) {
          setWinKeyCapture(id, false)
          return { ok: true, ready: true }
        }
        if (!id) return { ok: false, ready: false }
        setWinKeyCapture(id, true)
        const ready = await waitForWinKeyHookReady()
        if (!ready) return { ok: false, ready: false }
        if (!winKeyCaptureEnabled || !winKeyCapturePeerId) return { ok: false, ready: false }
        const enabledOk = await waitForWinKeyHookEnabled()
        return { ok: enabledOk, ready: enabledOk }
      } catch (error) {
        return { ok: false, ready: false, error: error?.message || 'Win 键拦截启动失败' }
      }
    })
    ipcMain.handle('p2p:revoke-incoming', (_event, token) => {
      revokeIncomingToken(String(token || ''), '访问授权已撤销，请重新连接')
      return { ok: true }
    })
    ipcMain.on('p2p:capture:chunk', handleScreenCaptureChunk)
    ipcMain.on('p2p:capture:error', handleScreenCaptureError)
    ipcMain.handle('p2p:copy-text', (_event, text) => {
      try {
        const { clipboard } = require('electron')
        clipboard.writeText(String(text || ''))
        return { ok: true }
      } catch (error) {
        return { ok: false, error: error?.message || '复制失败' }
      }
    })
  }

  registerIpc()

  async function start() {
    if (stopped) return
    // 应用启动即预热 Win 键拦截进程（默认不拦截），首次开启控制时可立即生效
    ensureWinKeyHookProcess()
    await startHttpServer()
    await startDiscovery()
    if (cloudAnnounceUrl) {
      cloudTimer = setInterval(() => {
        cloudAnnounceTick().catch(() => {})
      }, 5000)
      cloudAnnounceTick().catch(() => {})
    }
    emitUpdated()
  }

  function stop() {
    stopped = true
    if (emitTimer) {
      clearTimeout(emitTimer)
      emitTimer = null
    }
    if (announceTimer) {
      clearInterval(announceTimer)
      announceTimer = null
    }
    if (pruneTimer) {
      clearInterval(pruneTimer)
      pruneTimer = null
    }
    if (manualProbeTimer) {
      clearInterval(manualProbeTimer)
      manualProbeTimer = null
    }
    if (cloudTimer) {
      clearInterval(cloudTimer)
      cloudTimer = null
    }
    try {
      udpSocket?.close()
    } catch {
      // 忽略
    }
    udpSocket = null
    try {
      httpServer?.close()
    } catch {
      // 忽略
    }
    httpServer = null
    try {
      httpAgent.destroy()
    } catch {
      // 忽略
    }
    closeActiveInputStreamsForToken('', '服务已停止')
    for (const subscriber of [...screenStreams]) {
      removeScreenStream(subscriber)
    }
    screenStreams.clear()
    stopScreenCaptureSession()
    if (screenCaptureWindow && !screenCaptureWindow.isDestroyed()) {
      try {
        screenCaptureWindow.destroy()
      } catch {
        // 忽略
      }
    }
    screenCaptureWindow = null
    screenCaptureWindowReady = null
    for (const [id, state] of [...pendingConnectRequests]) {
      state.cancelled = true
      try {
        state.req?.destroy()
      } catch {
        // 忽略
      }
      pendingConnectRequests.delete(id)
    }
    stopRendererScreenStreams()
    releaseAllInputs()
    stopInputProcess()
    stopWinKeyHook()
    clearInputQueue()
    for (const item of [...pendingConfirmations.values()]) {
      item.finish(false)
    }
    pendingConfirmations.clear()
    pendingAccess.clear()
    peers.clear()
    incomingTokens.clear()
    outgoingTokens.clear()
    peerPasswords.clear()
  }

  const service = { start, stop, getStatus: getStatusSnapshot }
  service.start().catch(() => {})
  return service
}

module.exports = { startP2P }
