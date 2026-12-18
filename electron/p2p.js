const dgram = require('node:dgram')
const http = require('node:http')
const os = require('node:os')
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const { spawn } = require('node:child_process')
const { app, dialog, desktopCapturer, screen, BrowserWindow, shell } = require('electron')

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
  maxWidth: 1920,
  minQuality: 35,
  maxQuality: 90
}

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
  if (key.length === 1) {
    const upper = key.toUpperCase()
    if (upper >= 'A' && upper <= 'Z') return upper.charCodeAt(0)
    if (key >= '0' && key <= '9') return key.charCodeAt(0)
  }
  return VK_MAP[key] || 0
}

function startP2P(options = {}) {
  const dataDir = options.dataDir || app.getPath('userData')
  const appVersion = options.version || app.getVersion()
  const getWindow = typeof options.getWindow === 'function' ? options.getWindow : () => null
  const cloudAnnounceUrl = options.cloudUrl !== undefined
    ? String(options.cloudUrl || '')
    : 'http://8.148.5.18/api/p2p/announce'

  const deviceFile = path.join(dataDir, 'p2p-device.ryiod')
  let deviceId = ''
  let deviceName = ''
  try {
    if (fs.existsSync(deviceFile)) {
      const saved = JSON.parse(fs.readFileSync(deviceFile, 'utf8'))
      deviceId = String(saved?.id || '')
      deviceName = String(saved?.name || '')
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
        JSON.stringify({ id: deviceId, name: deviceName, manualPeers: [...manualEndpoints.values()] }),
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

  function localAnnounce() {
    return {
      magic: MAGIC,
      type: 'announce',
      id: deviceId,
      name: deviceName,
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
          lastSeen: peer.lastSeen,
          manual: Boolean(peer.manual),
          cloud: Boolean(peer.cloud)
        })),
      authorized: [...incomingTokens.entries()].map(([token, grant]) => ({
        token,
        peerId: grant.peerId,
        peerName: grant.peerName,
        grantedAt: grant.grantedAt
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
    const changed = !prev || prev.ip !== rinfo.address || prev.port !== port || prev.name !== name
    if (prev) {
      prev.ip = rinfo.address
      prev.port = port
      prev.name = name
      prev.version = String(message.version || '')
      prev.platform = String(message.platform || '')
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

  function removeManualPeer(peerId) {
    const id = String(peerId || '')
    const peer = peers.get(id)
    if (peer?.manual) {
      manualEndpoints.delete(`${peer.ip}:${peer.port}`)
      peers.delete(id)
      outgoingTokens.delete(id)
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
      if (body) req.write(body)
      req.end()
    })
  }

  async function ensureOutgoingToken(peerId) {
    const existing = outgoingTokens.get(peerId)
    if (existing) return { ok: true, token: existing }
    const peer = peers.get(peerId)
    if (!peer) return { ok: false, error: '对方设备不在线' }
    let result
    try {
      result = await requestPeer(peer, 'POST', '/api/p2p/request-access', {
        body: { fromId: deviceId, fromName: deviceName },
        timeout: 120000
      })
    } catch (error) {
      return { ok: false, error: friendlyError(error) }
    }
    if (!result?.ok || !result.token) {
      return {
        ok: false,
        error: result?.error || '对方未允许访问，请确认对方已在弹窗中点击「允许」'
      }
    }
    outgoingTokens.set(peerId, String(result.token))
    emitUpdatedSoon()
    return { ok: true, token: String(result.token) }
  }

  async function callPeerAuthorized(peerId, method, pathname, body, timeout = 15000) {
    const tokenRes = await ensureOutgoingToken(peerId)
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
        outgoingTokens.delete(peerId)
        emitUpdatedSoon()
        return { ok: false, error: result.error || '访问授权已失效，请重新连接' }
      }
      return result || { ok: false, error: '对方没有响应' }
    } catch (error) {
      return { ok: false, error: friendlyError(error) }
    }
  }

  function requestPeerBinary(peer, pathname, options = {}) {
    return new Promise((resolve, reject) => {
      const headers = { 'x-toas-p2p': PROTOCOL_HEADER, Accept: '*/*' }
      if (options.token) headers['x-toas-token'] = options.token
      const req = http.request(
        {
          host: peer.ip,
          port: peer.port,
          path: pathname,
          method: 'GET',
          headers,
          agent: httpAgent,
          timeout: options.timeout || 8000
        },
        (res) => {
          const chunks = []
          res.on('data', (chunk) => chunks.push(chunk))
          res.on('end', () => {
            if (res.statusCode !== 200) {
              let message = '远程请求失败'
              try {
                const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
                if (parsed?.error) message = parsed.error
              } catch {
                // 忽略非 JSON 错误响应
              }
              resolve({ ok: false, _status: res.statusCode, error: message })
              return
            }
            resolve({
              ok: true,
              buffer: Buffer.concat(chunks),
              headers: res.headers || {},
              status: res.statusCode
            })
          })
        }
      )
      req.on('timeout', () => req.destroy(new Error('请求超时')))
      req.on('error', reject)
      req.end()
    })
  }

  async function callPeerAuthorizedBinary(peerId, pathname, timeout = 8000) {
    const tokenRes = await ensureOutgoingToken(peerId)
    if (!tokenRes.ok) return tokenRes
    const peer = peers.get(peerId)
    if (!peer) return { ok: false, error: '对方设备不在线' }
    try {
      const result = await requestPeerBinary(peer, pathname, { token: tokenRes.token, timeout })
      if (result?._status === 403) {
        outgoingTokens.delete(peerId)
        emitUpdatedSoon()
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

  async function captureLocalScreen(displayIndex, widthOption, qualityOption) {
    const displays = screen.getAllDisplays()
    if (!displays.length) throw new Error('未检测到显示器')
    const primary = screen.getPrimaryDisplay()
    const primaryIndex = Math.max(0, displays.findIndex((item) => item.id === primary.id))
    const index = Number.isInteger(displayIndex) && displayIndex >= 0 && displayIndex < displays.length
      ? displayIndex
      : primaryIndex
    const display = displays[index] || primary
    const rawWidth = Math.max(1, Math.round(display.size.width * display.scaleFactor))
    const rawHeight = Math.max(1, Math.round(display.size.height * display.scaleFactor))
    const maxWidth = clampNumber(widthOption, SCREEN_LIMITS.minWidth, SCREEN_LIMITS.maxWidth, 1280)
    const quality = clampNumber(qualityOption, SCREEN_LIMITS.minQuality, SCREEN_LIMITS.maxQuality, 68)
    const targetWidth = Math.min(rawWidth, maxWidth)
    const targetHeight = Math.max(1, Math.round((rawHeight * targetWidth) / rawWidth))
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: targetWidth, height: targetHeight },
      fetchWindowIcons: false
    })
    if (!sources.length) throw new Error('无法获取屏幕画面')
    const target =
      sources.find((item) => String(item.display_id) === String(display.id)) ||
      sources.find((item) => String(item.display_id) === String(primary.id)) ||
      sources[0]
    const image = target?.thumbnail
    if (!image || image.isEmpty()) throw new Error('屏幕截图为空')
    const jpeg = image.toJPEG(quality)
    const size = image.getSize()
    return {
      ok: true,
      jpeg,
      width: size.width,
      height: size.height,
      displayIndex: index,
      displayCount: displays.length
    }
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

  function applyLocalInput(event, displayIndex) {
    if (!event || typeof event !== 'object' || process.platform !== 'win32') return
    const displays = screen.getAllDisplays()
    const primary = screen.getPrimaryDisplay()
    const index = Number.isInteger(displayIndex) && displayIndex >= 0 && displayIndex < displays.length
      ? displayIndex
      : Math.max(0, displays.findIndex((item) => item.id === primary.id))
    const display = displays[index] || primary
    const bounds = display.bounds
    const size = display.size
    if (event.type === 'mouseMove' || event.type === 'mouseDown' || event.type === 'mouseUp') {
      const nx = Number(event.x)
      const ny = Number(event.y)
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) return
      const dipX = Math.round(bounds.x + Math.min(1, Math.max(0, nx)) * size.width)
      const dipY = Math.round(bounds.y + Math.min(1, Math.max(0, ny)) * size.height)
      let point = { x: dipX, y: dipY }
      try {
        point = screen.dipToScreenPoint({ x: dipX, y: dipY })
      } catch {
        // 转换失败时直接使用计算坐标
      }
      sendInputLine(`move ${Math.round(point.x)} ${Math.round(point.y)}`)
      if (event.type === 'mouseDown') sendInputLine(`down ${buttonName(event.button)}`)
      if (event.type === 'mouseUp') sendInputLine(`up ${buttonName(event.button)}`)
      return
    }
    if (event.type === 'wheel') {
      const raw = Number(event.deltaY)
      if (!Number.isFinite(raw) || raw === 0) return
      const delta = Math.max(-1200, Math.min(1200, -Math.round(raw)))
      if (delta) sendInputLine(`wheel ${delta}`)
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
      if (pathname === '/api/p2p/screen' && req.method === 'GET') {
        try {
          const displayParam = url.searchParams.get('display')
          const displayIndex = displayParam === null || displayParam === '' ? undefined : Number(displayParam)
          const result = await captureLocalScreen(
            Number.isInteger(displayIndex) ? displayIndex : undefined,
            url.searchParams.get('width'),
            url.searchParams.get('quality')
          )
          res.writeHead(200, {
            'Content-Type': 'image/jpeg',
            'Content-Length': result.jpeg.length,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
            'X-Toas-Width': String(result.width),
            'X-Toas-Height': String(result.height),
            'X-Toas-Display-Index': String(result.displayIndex),
            'X-Toas-Display-Count': String(result.displayCount)
          })
          res.end(result.jpeg)
        } catch (error) {
          jsonResponse(res, 500, { ok: false, error: error?.message || '无法获取屏幕画面' })
        }
        return
      }
      if (pathname === '/api/p2p/input' && req.method === 'POST') {
        const body = await readJsonBody(req)
        applyLocalInput(body, Number.isInteger(Number(body?.displayIndex)) ? Number(body.displayIndex) : undefined)
        jsonResponse(res, 200, { ok: true })
        return
      }
      if (pathname === '/api/p2p/revoke' && req.method === 'POST') {
        incomingTokens.delete(token)
        emitUpdatedSoon()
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
    if (pendingAccess.has(fromId)) {
      jsonResponse(res, 423, { ok: false, error: '对方正在等待本机确认访问请求' })
      return
    }
    pendingAccess.add(fromId)
    let allowed = false
    try {
      const win = getWindow()
      const dialogOptions = {
        type: 'question',
        buttons: ['允许', '拒绝'],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
        title: 'P2P 远程访问请求',
        message: `${fromName}${remoteIp ? `（${remoteIp}）` : ''} 请求访问本机`,
        detail: '允许后对方可以查看本机屏幕、控制鼠标键盘并访问本机文件。请确认这是您信任的设备。'
      }
      const result = win && !win.isDestroyed()
        ? await dialog.showMessageBox(win, dialogOptions)
        : await dialog.showMessageBox(dialogOptions)
      allowed = result.response === 0
    } finally {
      pendingAccess.delete(fromId)
    }
    if (!allowed) {
      jsonResponse(res, 403, { ok: false, error: '对方拒绝了访问请求' })
      return
    }
    const token = crypto.randomBytes(24).toString('hex')
    incomingTokens.set(token, { peerId: fromId, peerName: fromName, grantedAt: Date.now() })
    emitUpdatedSoon()
    jsonResponse(res, 200, { ok: true, token, hostName: deviceName })
  }

  function startHttpServer() {
    return new Promise((resolve) => {
      const server = http.createServer((req, res) => {
        handleHttpRequest(req, res).catch((error) => {
          jsonResponse(res, 500, { ok: false, error: error?.message || '服务处理失败' })
        })
      })
      httpServer = server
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
    const tokenRes = await ensureOutgoingToken(peerId)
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
                  outgoingTokens.delete(peerId)
                  emitUpdatedSoon()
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

  function registerIpc() {
    const { ipcMain } = require('electron')
    ipcMain.handle('p2p:get-status', () => getStatusSnapshot())
    ipcMain.handle('p2p:connect', async (_event, peerId) => {
      try {
        const result = await ensureOutgoingToken(String(peerId || ''))
        return result.ok ? { ok: true } : result
      } catch (error) {
        return { ok: false, error: friendlyError(error) }
      }
    })
    ipcMain.handle('p2p:disconnect', async (_event, peerId) => {
      const id = String(peerId || '')
      const token = outgoingTokens.get(id)
      outgoingTokens.delete(id)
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
    ipcMain.handle('p2p:screen-capture', async (_event, peerId, params) => {
      try {
        const query = new URLSearchParams()
        if (params && Number.isInteger(Number(params.display))) query.set('display', String(Number(params.display)))
        if (params?.width) query.set('width', String(params.width))
        if (params?.quality) query.set('quality', String(params.quality))
        const suffix = query.toString() ? `?${query.toString()}` : ''
        const result = await callPeerAuthorizedBinary(String(peerId || ''), `/api/p2p/screen${suffix}`, 9000)
        if (!result?.ok) return { ok: false, error: result?.error || '无法获取远程画面' }
        const headers = result.headers || {}
        return {
          ok: true,
          jpeg: result.buffer,
          width: Number(headers['x-toas-width']) || 0,
          height: Number(headers['x-toas-height']) || 0,
          displayIndex: Number(headers['x-toas-display-index']) || 0,
          displayCount: Number(headers['x-toas-display-count']) || 1
        }
      } catch (error) {
        return { ok: false, error: friendlyError(error) }
      }
    })
    ipcMain.on('p2p:remote-input', (_event, peerId, inputEvent) => {
      const id = String(peerId || '')
      const token = outgoingTokens.get(id)
      const peer = peers.get(id)
      if (!token || !peer) return
      requestPeer(peer, 'POST', '/api/p2p/input', {
        token,
        body: inputEvent,
        timeout: 5000
      }).catch(() => {})
    })
    ipcMain.handle('p2p:revoke-incoming', (_event, token) => {
      const key = String(token || '')
      const existed = incomingTokens.delete(key)
      if (existed) emitUpdatedSoon()
      return { ok: true }
    })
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
    stopInputProcess()
    peers.clear()
    incomingTokens.clear()
    outgoingTokens.clear()
  }

  const service = { start, stop, getStatus: getStatusSnapshot }
  service.start().catch(() => {})
  return service
}

module.exports = { startP2P }
