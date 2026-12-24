const { app, BrowserWindow, ipcMain, Menu, dialog, shell, screen, desktopCapturer, Notification, clipboard, Tray, globalShortcut, nativeImage, powerMonitor } = require('electron')
const crypto = require('node:crypto')
const { Worker } = require('node:worker_threads')
const { execFile, execFileSync, spawn, spawnSync } = require('node:child_process')
const http = require('node:http')
const https = require('node:https')
const net = require('node:net')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')
const { startP2P } = require('./p2p')
const { createAIService, AI_FILE_NAME } = require('./ai')
const {
  parseCompletionInput,
  updateCwdFromCommand,
  quoteCompletionValue,
  longestCommonPrefix
} = require('./ssh-completion')
const {
  pingHost,
  getPortOccupancy,
  testPortConnectivity,
  readHostsFile,
  writeHostsFile,
  getLocalIpInfo
} = require('./network-tools')
const { listProcesses, killProcess: killProcessByPid } = require('./process-manager')
const { scanTempFiles, cleanTempFiles, findLargeFiles, analyzeDirectory } = require('./disk-tools')
const { listScheduledTasks, scheduledTaskAction } = require('./scheduled-tasks')
const { createErrorLogger } = require('./logger')
const { createDiagnosticsBundle } = require('./diagnostics')

// 仅记录 ERROR 级别日志到 userData/logs/error.log，供问题排查与诊断包导出
const errorLogger = createErrorLogger({
  getLogFile: () => path.join(app.getPath('userData'), 'logs', 'error.log')
})
errorLogger.installConsoleErrorHook()
errorLogger.installProcessHooks()

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    // 极端环境不支持 Atomics.wait 时直接跳过等待
  }
}

// Windows 应用标识，避免使用 Electron 默认的 electron.app.Electron
app.setAppUserModelId('toas.cn.Toolkit')
// i3-3240 等老平台多搭配旧款 Intel 核显，开启硬件加速容易出现白屏/闪烁，默认关闭；
// 可在设置页开启硬件加速，启动前读取配置后再决定是否禁用（见下方 settings 定义之后）
// 应用为纯本地工具，禁用 HTTP 磁盘缓存，避免用户目录 Cache 持续增长
app.commandLine.appendSwitch('disable-http-cache')

// 应用更名为 toas 后，迁移旧版本数据目录，避免配置与数据丢失
function migrateOldUserData() {
  const appData = app.getPath('appData')
  const newDir = path.join(appData, 'toas')
  if (fs.existsSync(newDir)) return
  // 依次尝试历史版本使用过的数据目录名
  for (const name of ['vue-electron-app', 'rystool']) {
    const oldDir = path.join(appData, name)
    try {
      if (fs.existsSync(oldDir)) {
        fs.renameSync(oldDir, newDir)
        return
      }
    } catch {
      // 迁移失败时继续尝试下一个目录
    }
  }
}

migrateOldUserData()

// 单实例锁：避免窗口关闭到托盘或前一次实例未完全退出时重复启动多个实例，造成画面卡顿与资源竞争
if (process.platform !== 'darwin') {
  const gotSingleInstanceLock = app.requestSingleInstanceLock()
  if (!gotSingleInstanceLock) {
    app.exit(0)
  } else {
    app.on('second-instance', () => {
      // 已有实例时直接恢复/显示现有窗口（包括最小化或隐藏到托盘的情况）
      try {
        showMainWindow()
      } catch {
        // 忽略窗口聚焦异常
      }
    })
  }
}

// 本地接口端口，仅监听 127.0.0.1，不对外网开放
const API_PORT = Number(process.env.TOAS_API_PORT) || 18790
const API_ENDPOINTS = ['/snap', '/screen', '/data', '/device', '/service', '/time', '/all', '/health']

// CPU 性能测试：每个阶段固定压测时长与最大工作线程数
const BENCHMARK_DURATION_MS = 2000
const BENCHMARK_MAX_WORKERS = 32

// 截图 / 贴图 / 文字提取（OCR）
const SCREENSHOT_REGION_HOTKEY = 'CommandOrControl+Alt+A'
const SCREENSHOT_COPY_HOTKEY = 'CommandOrControl+Alt+S'
const SCREENSHOT_PIN_HOTKEY = 'CommandOrControl+Alt+P'
let mainWindow = null
let apiServer = null
let statusCache = null
let captureWindow = null
let captureSession = null
let captureBusy = false
let capturePrewarmWindow = null
let capturePrewarmPromise = null
let pendingCaptureReady = null
let screenshotProcess = null
let screenshotStdoutRest = ''
let screenshotReady = false
let screenshotReadyPromise = null
let screenshotReadyResolve = null
let pendingScreenshotJob = null
let screenshotChain = Promise.resolve()
let captureShortcutStatus = { region: false, copy: false, pin: false }
let pageHotkeyStatus = {}
const pinWindows = new Map()
const pinImages = new Map()
let ocrResultWindow = null
let ocrResultPayload = { text: '', source: '截图', createdAt: 0 }
let lastCpuSample = null
let statusTimer = null
let benchmarkRunning = false
// GPU、内存、磁盘与外设信息通过系统命令采集一次后缓存
let hardwareInfo = { gpu: '', memoryModel: '', storage: null, peripherals: [] }
// CPU/GPU 频率与温度，定时刷新
let telemetry = {
  cpuFrequency: null,
  cpuTemperature: null,
  gpuFrequency: null,
  gpuTemperature: null
}
let telemetryRunning = false

// 网速、进程占用、电池、风扇等扩展监测数据
let extras = {
  networkSpeed: { down: 0, up: 0 },
  processes: [],
  battery: null,
  fanSpeed: null
}
let extrasRunning = false
let lastProcessSample = { at: 0, cpu: new Map() }
// 阈值告警：记录每个指标超阈值的起始时间，避免持续触发
const alertBreaches = {}
let alertCheckRunning = false

// 历史趋势：按分钟聚合 CPU/内存/温度，保存最近 7 天，供 IOnly 回看
const HISTORY_TREND_LIMIT = 7 * 24 * 60
let minuteHistory = []
let historyBucket = null

// 折线图历史数据：每 2.5 秒采样一次，保留最近 60 个点
const HISTORY_SIZE = 60
const history = {
  cpuFrequency: [],
  cpuTemperature: [],
  gpuFrequency: [],
  gpuTemperature: []
}

function pushHistory(key, value) {
  const list = history[key]
  list.push(Number.isFinite(value) ? value : null)
  if (list.length > HISTORY_SIZE) list.shift()
}

// 数据存储：事件写入 events.ryiod，监测数据写入 information.ryiod
const EVENTS_FILE_NAME = 'events.ryiod'
const EVENT_LOGS_FILE_NAME = 'eventlogs.ryiod'
const BUILD_FILE_NAME = 'build.ryiod'
const INFO_FILE_NAME = 'information.ryiod'
const SETTINGS_FILE_NAME = 'settings.ryiod'
const SERVER_CONFIG_FILE_NAME = 'serverconfig.ryiod'
const HISTORY_CMD_FILE_NAME = 'historycmd.ryiod'
// 快捷动作独立保存在数据目录中，不再写入布局文件
const QUICK_COMMAND_FILE_NAME = 'quick_command.ryiod'
const SNIPPETS_FILE_NAME = 'snippets.ryiod'
const NOTES_FILE_NAME = 'notes.ryiod'
const CLIPBOARD_FILE_NAME = 'clipboard.ryiod'
const CLIPBOARD_LIMIT = 30
const NOTES_LIMIT = 100
const HISTORY_CMD_LIMIT = 50
const LEGACY_LOCATION_FILE_NAME = 'location.ryiod'
const STORE_INTERVAL_MS = 10000
const STORE_STATUS_LIMIT = 60

// IOnly 布局：每个布局保存为独立 .iolyt 文件，默认位于安装目录的 layouts 文件夹
const LAYOUT_EXTENSION = '.iolyt'
const DEFAULT_LAYOUT_FILE_NAME = 'layout1.iolyt'

// 安装目录下的 DIY 配件默认数据
const DIY_DEFAULT_DIR_NAME = 'diy-default'
const DIY_DEFAULT_FILE_NAMES = [
  'cpu.json',
  'gpu.json',
  'motherboard.json',
  'ram.json',
  'rom.json',
  'power.json',
  'cooling.json'
]
const DEFAULT_LAYOUT = {
  leftTop: 'system',
  leftBottom: 'hardware',
  centerTop: 'clock',
  centerBottom: 'empty',
  rightTop: 'events',
  rightBottom: 'logs',
  bottom1: 'empty',
  bottom2: 'empty',
  bottom3: 'empty',
  bottom4: 'empty'
}
const LAYOUT_SLOT_KEYS = Object.keys(DEFAULT_LAYOUT)

let events = []
let eventLogs = []
let buildItems = []
let buildConfig = { mode: 'library', customItems: [] }
let smtpConfig = null
const DEFAULT_MONITOR_ALERTS = {
  enabled: false,
  cpuUsage: 90,
  cpuTemperature: 85,
  memoryUsage: 90,
  diskFreeGb: 5,
  duration: 10
}
const DEFAULT_PAGE_ROUTES = ['/ionly', '/p2p', '/server', '/events', '/ai']
function normalizeDefaultPage(value) {
  const route = String(value || '').trim()
  return DEFAULT_PAGE_ROUTES.includes(route) ? route : '/ionly'
}
let settings = {
  autoStart: false,
  autoStartMinimized: false,
  defaultPage: '/ionly',
  requireAdmin: false,
  autoFullscreenIOnly: false,
  hardwareAcceleration: false,
  hideCursorFullscreen: true,
  confirmLeaveServer: true,
  autoConnectServer: true,
  sshKeepAlive: true,
  localApiEnabled: true,
  commandPanelEnabled: true,
  commandPanelHotkey: 'CommandOrControl+Shift+Space',
  screenshotHotkeysEnabled: true,
  screenshotRegionHotkey: 'CommandOrControl+Alt+A',
  screenshotCopyHotkey: 'CommandOrControl+Alt+S',
  screenshotPinHotkey: 'CommandOrControl+Alt+P',
  pageHotkeys: {},
  screenshotPinDoubleClickClose: true,
  closeToTray: false,
  miniWidgetOpen: false,
  monitorAlerts: { ...DEFAULT_MONITOR_ALERTS }
}

// 启动早期读取是否开启硬件加速：必须早于 app ready / 创建窗口执行
function readHardwareAccelerationPreference() {
  try {
    const defaultDir = app.isPackaged
      ? path.join(path.dirname(process.execPath), 'data')
      : path.join(app.getAppPath(), 'data')
    const defaultFile = path.join(defaultDir, SETTINGS_FILE_NAME)
    let defaultStores = null
    if (fs.existsSync(defaultFile)) {
      defaultStores = parseStoreSections(fs.readFileSync(defaultFile, 'utf8'))
    }
    let customDir = ''
    if (defaultStores) {
      const location = Array.isArray(defaultStores.location) ? defaultStores.location[0] : null
      if (location && typeof location.dataDir === 'string') customDir = location.dataDir.trim()
      if (!customDir) {
        const defaultSettings = Array.isArray(defaultStores.settings) ? defaultStores.settings[0] : null
        if (defaultSettings && typeof defaultSettings.dataDir === 'string') {
          customDir = defaultSettings.dataDir.trim()
        }
      }
    }
    if (!customDir) {
      // 兼容旧版独立的 location.ryiod
      const legacyLocationFile = path.join(defaultDir, LEGACY_LOCATION_FILE_NAME)
      if (fs.existsSync(legacyLocationFile)) {
        const legacyStores = parseStoreSections(fs.readFileSync(legacyLocationFile, 'utf8'))
        const savedLocation = Array.isArray(legacyStores.location) ? legacyStores.location[0] : null
        if (savedLocation && typeof savedLocation.dataDir === 'string') {
          customDir = savedLocation.dataDir.trim()
        }
      }
    }
    let legacySettings = null
    try {
      const legacyFile = path.join(app.getPath('userData'), 'settings.json')
      if (fs.existsSync(legacyFile)) {
        legacySettings = JSON.parse(fs.readFileSync(legacyFile, 'utf8'))
      }
    } catch {
      legacySettings = null
    }
    if (!customDir && legacySettings && typeof legacySettings.dataDir === 'string') {
      customDir = legacySettings.dataDir.trim()
    }
    let saved = null
    if (customDir) {
      const customFile = path.join(path.resolve(customDir), SETTINGS_FILE_NAME)
      if (fs.existsSync(customFile)) {
        const customStores = parseStoreSections(fs.readFileSync(customFile, 'utf8'))
        saved = Array.isArray(customStores.settings) ? customStores.settings[0] : null
      }
    }
    if (!saved && defaultStores) {
      saved = Array.isArray(defaultStores.settings) ? defaultStores.settings[0] : null
    }
    if (!saved && legacySettings) saved = legacySettings
    if (saved && typeof saved.hardwareAcceleration === 'boolean') {
      return saved.hardwareAcceleration === true
    }
    // 兜底读取 userData 中的硬件加速标记（数据目录无写入权限时仍能记住开关）
    try {
      const markerFile = path.join(app.getPath('userData'), HARDWARE_ACCELERATION_MARKER_FILE)
      if (fs.existsSync(markerFile)) {
        const marker = JSON.parse(fs.readFileSync(markerFile, 'utf8'))
        if (marker && typeof marker.enabled === 'boolean') return marker.enabled === true
      }
    } catch {
      // 忽略标记读取异常
    }
    return Boolean(saved && saved.hardwareAcceleration === true)
  } catch {
    return false
  }
}

const HARDWARE_ACCELERATION_MARKER_FILE = 'hardware-acceleration.json'
let hardwareAccelerationMarkerCache = null

function clearStaleGpuCaches() {
  // 清理上次运行残留的 GPU 缓存，避免重启后着色器/合成缓存异常导致回退软件渲染而变卡
  try {
    const userData = app.getPath('userData')
    for (const name of ['GPUCache', 'DawnCache', 'GrShaderCache', 'ShaderCache']) {
      try {
        const dir = path.join(userData, name)
        if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true })
      } catch {
        // 单个目录清理失败时忽略
      }
    }
  } catch {
    // 忽略缓存清理异常
  }
}

function syncHardwareAccelerationMarker(enabled) {
  const value = Boolean(enabled)
  if (hardwareAccelerationMarkerCache === value) return
  try {
    writeFileAtomic(
      path.join(app.getPath('userData'), HARDWARE_ACCELERATION_MARKER_FILE),
      JSON.stringify({ enabled: value })
    )
    hardwareAccelerationMarkerCache = value
  } catch {
    // 忽略标记写入异常
  }
}

if (!readHardwareAccelerationPreference()) {
  app.disableHardwareAcceleration()
} else {
  // 硬件加速开启时固定走硬件渲染路径，避免启动后自动降级到软件渲染导致卡顿
  app.commandLine.appendSwitch('ignore-gpu-blocklist')
  app.commandLine.appendSwitch('enable-gpu-rasterization')
  app.commandLine.appendSwitch('enable-zero-copy')
  clearStaleGpuCaches()
}

let tray = null
let miniWindow = null
let isQuitting = false
let startupHidden = false
let hotkeyRegistered = false
let hotkeyError = ''
let hotkeysSuspended = false
// 由主进程 SSH 模块注入会话数量统计，供本地 HTTP 接口使用
let getSshStats = () => ({ active: 0, pending: 0 })
// 由主进程 SSH 模块注入关闭全部会话的实现，供退出清理使用
let closeAllSshSessions = () => {}
// 自定义数据目录记录在默认 data 目录的 location.ryiod 中
let customDataDir = ''
const statusSamples = []
let storeTimer = null
let serverMonitorTimer = null
let p2pService = null

function getDefaultDataDir() {
  return app.isPackaged
    ? path.join(path.dirname(process.execPath), 'data')
    : path.join(app.getAppPath(), 'data')
}

function getDataDir() {
  return customDataDir ? path.resolve(customDataDir) : getDefaultDataDir()
}

function getDataFilePath(name) {
  return path.join(getDataDir(), name)
}

function getLocationFilePath() {
  return path.join(getDefaultDataDir(), LEGACY_LOCATION_FILE_NAME)
}

function serializeStoreSection(name, items) {
  return `[${name};${items.map((item) => JSON.stringify(item)).join(',')}]`
}

// 解析 [section;{},{}}] 结构，兼容 JSON 字符串与数组内的括号
function parseStoreSections(content) {
  const result = {}
  let index = 0

  while (index < content.length) {
    const start = content.indexOf('[', index)
    if (start < 0) break
    const separator = content.indexOf(';', start)
    if (separator < 0) break

    const name = content.slice(start + 1, separator).trim()
    let cursor = separator + 1
    let inString = false
    let escaped = false
    let depth = 0

    for (; cursor < content.length; cursor += 1) {
      const char = content[cursor]
      if (inString) {
        if (escaped) escaped = false
        else if (char === '\\') escaped = true
        else if (char === '"') inString = false
      } else if (char === '"') {
        inString = true
      } else if (char === '[' || char === '{') {
        depth += 1
      } else if (char === ']' || char === '}') {
        if (char === ']' && depth === 0) break
        depth = Math.max(0, depth - 1)
      }
    }

    const body = content.slice(separator + 1, cursor).trim()
    try {
      const parsed = body ? JSON.parse(`[${body}]`) : []
      result[name] = Array.isArray(parsed) ? parsed : []
    } catch {
      result[name] = []
    }

    index = cursor + 1
  }

  return result
}

function readStoreFile(fileName, baseDir = getDataDir()) {
  const filePath = path.join(baseDir, fileName)
  try {
    if (!fs.existsSync(filePath)) return {}
    const content = fs.readFileSync(filePath, 'utf8')
    return parseStoreSections(content)
  } catch {
    return {}
  }
}

function writeFileAtomic(filePath, content) {
  const tempPath = `${filePath}.tmp`
  let lastError = null
  // Windows 下目标文件可能被杀毒/索引暂时占用，失败时重试，避免偶发保存丢失
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      fs.writeFileSync(tempPath, content, 'utf8')
      fs.renameSync(tempPath, filePath)
      return true
    } catch (error) {
      lastError = error
      sleepSync(60 * attempt)
    }
  }
  console.error(`[Store] 写入 ${filePath} 失败: ${lastError?.message}`)
  return false
}

function cloneList(list) {
  return JSON.parse(JSON.stringify(list))
}

const { readAIAttachments, AI_SUPPORTED_EXTENSIONS, AI_IMAGE_EXTENSIONS } = require('./ai-attachments')

function getDefaultAIOutputDir() {
  try {
    return path.join(app.getPath('downloads'), 'aigen')
  } catch {
    try {
      return path.join(require('node:os').homedir(), 'Downloads', 'aigen')
    } catch {
      return ''
    }
  }
}

// AI 配置与对话上下文独立保存在数据目录的 ai.ryiod 中
const aiService = createAIService({
  getFilePath: () => getDataFilePath(AI_FILE_NAME),
  existsFile: () => fs.existsSync(getDataFilePath(AI_FILE_NAME)),
  loadData: () => readStoreFile(AI_FILE_NAME),
  saveContent: (content) => writeFileAtomic(getDataFilePath(AI_FILE_NAME), content),
  serializeSection: serializeStoreSection,
  getDefaultOutputDir: getDefaultAIOutputDir
})

function saveEventsFile() {
  return writeFileAtomic(getDataFilePath(EVENTS_FILE_NAME), serializeStoreSection('events', events))
}

function saveEventLogsFile() {
  return writeFileAtomic(getDataFilePath(EVENT_LOGS_FILE_NAME), serializeStoreSection('eventlogs', eventLogs))
}

function loadBuildFile() {
  const data = readStoreFile(BUILD_FILE_NAME)
  buildItems = Array.isArray(data.build) ? data.build : []
  const config = Array.isArray(data.buildconfig) ? data.buildconfig[0] : null
  buildConfig = {
    mode: config?.mode === 'custom' ? 'custom' : 'library',
    customItems: Array.isArray(config?.customItems) ? config.customItems : []
  }
}

function saveBuildFile() {
  const content = `${serializeStoreSection('build', buildItems)}\n${serializeStoreSection('buildconfig', [buildConfig])}`
  writeFileAtomic(getDataFilePath(BUILD_FILE_NAME), content)
}

function broadcastEvents() {
  mainWindow?.webContents.send('events:updated', {
    events: cloneList(events),
    logs: cloneList(eventLogs)
  })
}

// 旧日志缺少 eventId 时，按标题匹配到对应事件
function normalizeEventLogs(logs) {
  return logs.slice(0, 50).map((log) => {
    if (log && log.eventId) return log
    const match = events.find((item) => item.title === log?.title)
    return { ...log, eventId: match ? match.id : '' }
  })
}

function loadEventsFile() {
  const data = readStoreFile(EVENTS_FILE_NAME)

  if (Array.isArray(data.events)) {
    events = data.events
  }

  const logData = readStoreFile(EVENT_LOGS_FILE_NAME)
  if (Array.isArray(logData.eventlogs)) {
    eventLogs = normalizeEventLogs(logData.eventlogs)
    return
  }

  // 旧版触发日志保存在 events.ryiod 中，迁移到独立 eventlogs.ryiod
  const legacyLogs = Array.isArray(data.eventlogs) ? data.eventlogs : []
  eventLogs = normalizeEventLogs(legacyLogs)
  if (legacyLogs.length) {
    saveEventLogsFile()
    saveEventsFile()
  }
}

function loadHistoryFile() {
  try {
    const data = readStoreFile(INFO_FILE_NAME)
    const list = Array.isArray(data.history) ? data.history : []
    minuteHistory = list
      .filter((item) => item && Number.isFinite(Number(item.t)))
      .map((item) => ({
        t: Number(item.t),
        cpuUsage: Number.isFinite(Number(item.cpuUsage)) ? Number(item.cpuUsage) : null,
        memoryUsage: Number.isFinite(Number(item.memoryUsage)) ? Number(item.memoryUsage) : null,
        cpuTemperature: Number.isFinite(Number(item.cpuTemperature)) ? Number(item.cpuTemperature) : null,
        gpuTemperature: Number.isFinite(Number(item.gpuTemperature)) ? Number(item.gpuTemperature) : null
      }))
      .slice(-HISTORY_TREND_LIMIT)
  } catch {
    minuteHistory = []
  }
}

function accumulateHistorySample() {
  if (!statusCache) return
  const now = Date.now()
  const minute = Math.floor(now / 60000) * 60000
  if (historyBucket && historyBucket.t !== minute) {
    const count = historyBucket.count || 1
    minuteHistory.push({
      t: historyBucket.t,
      cpuUsage: Math.round(historyBucket.cpuUsage / count),
      memoryUsage: Math.round(historyBucket.memoryUsage / count),
      cpuTemperature: historyBucket.cpuTemperature ? Number((historyBucket.cpuTemperature / count).toFixed(1)) : null,
      gpuTemperature: historyBucket.gpuTemperature ? Number((historyBucket.gpuTemperature / count).toFixed(1)) : null
    })
    if (minuteHistory.length > HISTORY_TREND_LIMIT) {
      minuteHistory = minuteHistory.slice(-HISTORY_TREND_LIMIT)
    }
    historyBucket = null
  }
  if (!historyBucket) {
    historyBucket = { t: minute, count: 0, cpuUsage: 0, memoryUsage: 0, cpuTemperature: 0, gpuTemperature: 0 }
  }
  historyBucket.count += 1
  historyBucket.cpuUsage += Math.max(0, Math.min(100, Number(statusCache.cpuUsage) || 0))
  historyBucket.memoryUsage += Math.max(0, Math.min(100, Number(statusCache.memory?.usage) || 0))
  if (Number.isFinite(statusCache.cpuTemperature) && statusCache.cpuTemperature > 0) {
    historyBucket.cpuTemperature += statusCache.cpuTemperature
  }
  if (Number.isFinite(statusCache.gpuTemperature) && statusCache.gpuTemperature > 0) {
    historyBucket.gpuTemperature += statusCache.gpuTemperature
  }
}

function writeInformationFile() {
  if (statusCache) {
    statusSamples.push({
      time: statusCache.time,
      cpuUsage: statusCache.cpuUsage,
      memoryUsage: statusCache.memory.usage,
      memoryUsed: statusCache.memory.used,
      memoryTotal: statusCache.memory.total,
      cpuFrequency: statusCache.cpuFrequency,
      cpuTemperature: statusCache.cpuTemperature,
      gpuFrequency: statusCache.gpuFrequency,
      gpuTemperature: statusCache.gpuTemperature
    })
    if (statusSamples.length > STORE_STATUS_LIMIT) statusSamples.shift()
    accumulateHistorySample()
  }

  const content = [
    serializeStoreSection('devicestatus', statusSamples),
    serializeStoreSection('history', minuteHistory)
  ].join(',')
  writeFileAtomic(getDataFilePath(INFO_FILE_NAME), content)
}

// 默认数据目录首次启用时，把旧用户数据目录中的 ryiod 文件迁移过来
function migrateLegacyStoreFiles() {
  const targetDir = getDataDir()
  const userDir = app.getPath('userData')
  if (path.resolve(targetDir) === path.resolve(userDir)) return

  for (const name of [EVENTS_FILE_NAME, EVENT_LOGS_FILE_NAME, INFO_FILE_NAME, AI_FILE_NAME]) {
    const source = path.join(userDir, name)
    const target = path.join(targetDir, name)
    try {
      if (!fs.existsSync(target) && fs.existsSync(source)) {
        fs.mkdirSync(targetDir, { recursive: true })
        fs.copyFileSync(source, target)
      }
    } catch (error) {
      console.error(`[Store] 迁移 ${name} 失败: ${error.message}`)
    }
  }
}

// 安装目录下的 DIY 配件默认数据目录
function getDiyDefaultDir() {
  const baseDir = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath()
  return path.join(baseDir, DIY_DEFAULT_DIR_NAME)
}

// 首次启动时把内置的 DIY 配件默认数据复制到 diy-default 文件夹；
// 打包环境已有文件不覆盖，开发环境每次都用内置模板覆盖，保证调试时看到最新数据
function ensureDiyDefaultFiles() {
  const targetDir = getDiyDefaultDir()
  const sourceDir = path.join(__dirname, DIY_DEFAULT_DIR_NAME)
  try {
    fs.mkdirSync(targetDir, { recursive: true })
    for (const name of DIY_DEFAULT_FILE_NAMES) {
      const target = path.join(targetDir, name)
      const source = path.join(sourceDir, name)
      if (!fs.existsSync(source)) continue
      if (app.isPackaged && fs.existsSync(target)) continue
      fs.writeFileSync(target, fs.readFileSync(source, 'utf8'), 'utf8')
    }
  } catch (error) {
    console.error(`[DIY] 生成默认配件数据失败: ${error.message}`)
  }
}

// 读取 diy-default 下某个配件文件，文件缺失或格式错误时返回空数组
function readDiyParts(fileName) {
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(getDiyDefaultDir(), fileName), 'utf8'))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function getDiyParts() {
  return {
    dir: getDiyDefaultDir(),
    cpu: readDiyParts('cpu.json'),
    gpu: readDiyParts('gpu.json'),
    motherboard: readDiyParts('motherboard.json'),
    ram: readDiyParts('ram.json'),
    rom: readDiyParts('rom.json'),
    power: readDiyParts('power.json'),
    cooling: readDiyParts('cooling.json')
  }
}

// 切换数据目录时复制或移动 ryiod 文件（配置文件由 saveSettingsFile 同步写入）
function transferStoreFiles(fromDir, toDir, move) {
  if (!fromDir || path.resolve(fromDir) === path.resolve(toDir)) return
  for (const name of [EVENTS_FILE_NAME, EVENT_LOGS_FILE_NAME, INFO_FILE_NAME, AI_FILE_NAME]) {
    const source = path.join(fromDir, name)
    const target = path.join(toDir, name)
    try {
      if (!fs.existsSync(source)) continue
      if (move) {
        fs.mkdirSync(toDir, { recursive: true })
        fs.copyFileSync(source, target)
        fs.unlinkSync(source)
      } else if (!fs.existsSync(target)) {
        fs.mkdirSync(toDir, { recursive: true })
        fs.copyFileSync(source, target)
      }
    } catch (error) {
      console.error(`[Store] 迁移 ${name} 失败: ${error.message}`)
    }
  }
}

// 配置保存在 settings.ryiod 中，默认 data 目录的配置同时记录实际数据路径
function readDataDirFromSettings(data) {
  if (!data) return ''
  const location = Array.isArray(data.location) ? data.location[0] : null
  if (location && typeof location.dataDir === 'string') return location.dataDir.trim()
  const saved = Array.isArray(data.settings) ? data.settings[0] : null
  return saved && typeof saved.dataDir === 'string' ? saved.dataDir.trim() : ''
}

function loadSettingsFile() {
  const defaultDir = getDefaultDataDir()
  const defaultData = readStoreFile(SETTINGS_FILE_NAME, defaultDir)
  customDataDir = readDataDirFromSettings(defaultData)

  // 兼容旧版独立的 location.ryiod，并入 settings.ryiod 后删除
  let migratedLocation = false
  if (!customDataDir) {
    try {
      const legacyPath = getLocationFilePath()
      if (fs.existsSync(legacyPath)) {
        const legacy = readStoreFile(LEGACY_LOCATION_FILE_NAME, defaultDir)
        const saved = Array.isArray(legacy.location) ? legacy.location[0] : null
        customDataDir = saved && typeof saved.dataDir === 'string' ? saved.dataDir.trim() : ''
        fs.unlinkSync(legacyPath)
        migratedLocation = true
      }
    } catch {
      // 迁移失败时保持默认目录
    }
  }

  // 旧版 settings.json 迁移到数据目录下的 settings.ryiod
  try {
    const legacyPath = path.join(app.getPath('userData'), 'settings.json')
    if (!fs.existsSync(getDataFilePath(SETTINGS_FILE_NAME)) && fs.existsSync(legacyPath)) {
      const saved = JSON.parse(fs.readFileSync(legacyPath, 'utf8')) || {}
      const { dataDir, ...rest } = saved
      if (typeof dataDir === 'string' && dataDir.trim()) {
        customDataDir = dataDir.trim()
        migratedLocation = true
      }
      settings = { ...settings, ...rest }
      saveSettingsFile()
    }
  } catch {
    // 旧配置损坏时忽略
  }

  const localData =
    path.resolve(getDataDir()) === path.resolve(defaultDir)
      ? defaultData
      : readStoreFile(SETTINGS_FILE_NAME)
  const savedSettings =
    (Array.isArray(localData.settings) && localData.settings[0]) ||
    (Array.isArray(defaultData.settings) && defaultData.settings[0]) ||
    null
  if (savedSettings) settings = { ...settings, ...savedSettings }
  settings.defaultPage = normalizeDefaultPage(settings.defaultPage)
  settings.monitorAlerts = {
    ...DEFAULT_MONITOR_ALERTS,
    ...(settings.monitorAlerts && typeof settings.monitorAlerts === 'object' ? settings.monitorAlerts : {})
  }
  smtpConfig = settings.smtp || null

  if (migratedLocation) saveSettingsFile()
}

function saveSettingsFile() {
  const content = { ...settings }
  delete content.dataDir
  const settingsSection = serializeStoreSection('settings', [content])
  const locationSection = serializeStoreSection('location', [{ dataDir: customDataDir }])
  // 默认 data 目录始终保存一份引导配置（设置 + 数据路径）
  writeFileAtomic(path.join(getDefaultDataDir(), SETTINGS_FILE_NAME), `${settingsSection},${locationSection}`)
  // 自定义数据目录同步保存配置
  if (path.resolve(getDataDir()) !== path.resolve(getDefaultDataDir())) {
    writeFileAtomic(getDataFilePath(SETTINGS_FILE_NAME), settingsSection)
  }
  syncHardwareAccelerationMarker(settings.hardwareAcceleration)
}

function getDefaultLayoutDir() {
  const baseDir = app.isPackaged ? path.dirname(process.execPath) : app.getAppPath()
  return path.join(baseDir, 'layouts')
}

function getLayoutDir() {
  const custom = typeof settings.layoutDir === 'string' ? settings.layoutDir.trim() : ''
  return custom ? path.resolve(custom) : getDefaultLayoutDir()
}

function sanitizeLayoutFileName(name) {
  const base = path.basename(String(name || '')).trim()
  if (!base || base === '.' || base === '..') return ''
  return base.toLowerCase().endsWith(LAYOUT_EXTENSION) ? base : `${base}${LAYOUT_EXTENSION}`
}

function sanitizeActionStep(step) {
  const item = step && typeof step === 'object' ? step : {}
  const legacyCommand = String(item.command || '').trim()
  const type = String(item.type || (legacyCommand ? 'command' : 'none')).trim()
  const value = item.value !== undefined ? item.value : legacyCommand
  const rawUnit = String(item.unit || '').trim()
  // 等待步骤支持秒/毫秒；旧数据无 unit 时按毫秒处理
  const unit = rawUnit === 's' || rawUnit === 'ms' ? rawUnit : type === 'wait' ? 'ms' : 's'
  return {
    type,
    value: String(value ?? '').trim().slice(0, 500),
    content: String(item.content ?? '').slice(0, 4000),
    keepRunning: Boolean(item.keepRunning),
    unit
  }
}

function sanitizeSlotCommands(source) {
  const result = {}
  const input = source && typeof source === 'object' ? source : {}
  for (const key of LAYOUT_SLOT_KEYS) {
    const list = Array.isArray(input[key]) ? input[key] : []
    result[key] = Array.from({ length: 4 }, (_, index) => {
      const item = list[index] && typeof list[index] === 'object' ? list[index] : {}
      let steps = Array.isArray(item.steps) ? item.steps.slice(0, 20).map(sanitizeActionStep) : []
      if (!steps.length) {
        const legacy = sanitizeActionStep(item)
        if (legacy.type !== 'none' || legacy.value) steps = [legacy]
      }
      return {
        label: String(item.label || '').trim().slice(0, 20),
        steps
      }
    })
  }
  return result
}

function sanitizeLayoutModes(source) {
  const result = { ...DEFAULT_LAYOUT }
  // 未提供布局数据时使用默认布局，避免首次启动生成全空白卡片
  if (!source || typeof source !== 'object') return result
  // 不再限制卡片模式白名单：有值就保留，缺失或非法时默认空白卡片
  for (const key of LAYOUT_SLOT_KEYS) {
    const value = source[key]
    result[key] = typeof value === 'string' && value.trim() ? value.trim() : 'empty'
  }
  return result
}

function readLayoutFile(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    const source = parsed && typeof parsed === 'object' && parsed.layout ? parsed.layout : parsed
    return sanitizeLayoutModes(source)
  } catch {
    return null
  }
}

function writeLayoutFile(filePath, layout) {
  const payload = { version: 1, layout: sanitizeLayoutModes(layout) }
  writeFileAtomic(filePath, JSON.stringify(payload, null, 2))
}

function listLayoutFiles() {
  try {
    const dir = getLayoutDir()
    fs.mkdirSync(dir, { recursive: true })
    return fs
      .readdirSync(dir)
      .filter((name) => name.toLowerCase().endsWith(LAYOUT_EXTENSION))
      .sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
  } catch {
    return []
  }
}

// 布局目录为空时用旧 settings.layout 或默认布局创建 layout1.iolyt
function ensureLayoutFile() {
  const dir = getLayoutDir()
  try {
    fs.mkdirSync(dir, { recursive: true })
  } catch (error) {
    console.error(`[Layout] 创建目录失败: ${error.message}`)
  }

  const files = listLayoutFiles()
  if (files.length) {
    const wanted = sanitizeLayoutFileName(settings.layoutFile)
    if (wanted && files.some((file) => file.toLowerCase() === wanted.toLowerCase())) return wanted
    return files[0]
  }

  try {
    writeLayoutFile(path.join(dir, DEFAULT_LAYOUT_FILE_NAME), settings.layout || DEFAULT_LAYOUT)
  } catch (error) {
    console.error(`[Layout] 创建默认布局失败: ${error.message}`)
  }
  settings = { ...settings, layoutFile: DEFAULT_LAYOUT_FILE_NAME }
  saveSettingsFile()
  return DEFAULT_LAYOUT_FILE_NAME
}

function buildLayoutState(name) {
  const dir = getLayoutDir()
  const files = listLayoutFiles()
  const wanted = sanitizeLayoutFileName(name)
  const current =
    wanted && files.some((file) => file.toLowerCase() === wanted.toLowerCase()) ? wanted : files[0] || ''
  const layout = current ? readLayoutFile(path.join(dir, current)) || { ...DEFAULT_LAYOUT } : { ...DEFAULT_LAYOUT }
  return { dir, current, files, layout }
}

// 旧版本把快捷动作写在布局文件里，首次升级时迁移到 quick_command.ryiod
function readLegacyLayoutQuickCommands() {
  try {
    const dir = getLayoutDir()
    const files = listLayoutFiles()
    if (!files.length) return {}
    const wanted = sanitizeLayoutFileName(settings.layoutFile)
    const current =
      wanted && files.some((file) => file.toLowerCase() === wanted.toLowerCase()) ? wanted : files[0]
    const parsed = JSON.parse(fs.readFileSync(path.join(dir, current), 'utf8'))
    const source = parsed && parsed.layout ? parsed.layout.slotCommands : parsed && parsed.slotCommands
    return source && typeof source === 'object' ? source : {}
  } catch {
    return {}
  }
}

function writeQuickCommandsFile(source) {
  const commands = sanitizeSlotCommands(source)
  const ok = writeFileAtomic(
    getDataFilePath(QUICK_COMMAND_FILE_NAME),
    serializeStoreSection('quickcommands', [commands])
  )
  return { ok, commands }
}

function loadQuickCommandsFile() {
  const data = readStoreFile(QUICK_COMMAND_FILE_NAME)
  const raw = Array.isArray(data.quickcommands) ? data.quickcommands[0] : null
  if (raw && typeof raw === 'object') return sanitizeSlotCommands(raw)
  // 文件不存在时尝试从当前布局文件迁移旧的快捷动作配置
  const commands = sanitizeSlotCommands(readLegacyLayoutQuickCommands())
  if (!fs.existsSync(getDataFilePath(QUICK_COMMAND_FILE_NAME))) {
    writeQuickCommandsFile(commands)
  }
  return commands
}

function applyAutoStart() {
  if (!app.isPackaged) return
  try {
    app.setLoginItemSettings({
      openAtLogin: Boolean(settings.autoStart),
      path: process.execPath,
      // 通过启动参数标记是否由开机自启触发，手动启动不带该参数
      args: settings.autoStart ? ['--autostart'] : []
    })
  } catch (error) {
    console.error(`[Settings] 开机自启设置失败: ${error.message}`)
  }
}

let adminChecked = null

function runPrivilegeProbe(file, args) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 4000, windowsHide: true }, (error) => resolve(!error))
  })
}

async function checkAdmin() {
  if (process.platform !== 'win32') return false
  if (adminChecked !== null) return adminChecked
  // fltmc 只有管理员可用，不依赖 Server 服务，比 net session 更可靠
  adminChecked = await runPrivilegeProbe('fltmc', ['filters'])
  if (!adminChecked) adminChecked = await runPrivilegeProbe('net', ['session'])
  return adminChecked
}

// 以管理员身份重启：等待 UAC 结果，只有授权成功才退出当前实例
function relaunchAsAdmin(extraArgs = []) {
  if (!app.isPackaged) return Promise.resolve(false)
  const exePath = process.execPath.replace(/'/g, "''")
  const argList = extraArgs.length
    ? ` -ArgumentList '${extraArgs.join(' ').replace(/'/g, "''")}'`
    : ''
  return new Promise((resolve) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-Command', `Start-Process -FilePath '${exePath}' -Verb RunAs${argList}`],
      { detached: true, stdio: 'ignore', windowsHide: true }
    )
    child.once('error', () => resolve(false))
    child.once('exit', (code) => resolve(code === 0))
  })
}

// 通过 Windows 兼容性 RUNASADMIN 标记，让双击 exe / 快捷方式时由系统直接弹出 UAC 请求管理员权限
const RUN_AS_ADMIN_REG_KEY = 'HKCU\\Software\\Microsoft\\Windows NT\\CurrentVersion\\AppCompatFlags\\Layers'

function syncRunAsAdminFlag(enabled) {
  if (process.platform !== 'win32' || !app.isPackaged) return
  const exePath = path.resolve(process.execPath)
  try {
    if (enabled) {
      execFileSync(
        'reg.exe',
        ['add', RUN_AS_ADMIN_REG_KEY, '/v', exePath, '/t', 'REG_SZ', '/d', '~ RUNASADMIN', '/f'],
        { windowsHide: true, timeout: 5000, stdio: 'ignore' }
      )
    } else {
      execFileSync(
        'reg.exe',
        ['delete', RUN_AS_ADMIN_REG_KEY, '/v', exePath, '/f'],
        { windowsHide: true, timeout: 5000, stdio: 'ignore' }
      )
    }
  } catch {
    // 关闭标记时注册表值可能本来就不存在；写入失败也不阻塞主流程
  }
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function formatTimestamp(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

function formatEventFrequency(event) {
  if (event.frequency === 'once') return '一次'
  if (event.frequency === 'daily') return '每日'
  if (event.frequency === 'workday') return '工作日'
  if (event.frequency === 'monthEnd') return '每月最后一天'
  if (event.frequency === 'date') return event.date || '指定日期'
  const labels = ['一', '二', '三', '四', '五', '六', '日']
  return `每周${labels[(Number(event.weekday) || 1) - 1]}`
}

// 内置法定节假日（含周末调休不处理，仅用于跳过节假日规则）
const CN_HOLIDAYS = new Set([
  // 2025
  '2025-01-01', '2025-01-28', '2025-01-29', '2025-01-30', '2025-01-31', '2025-02-01', '2025-02-02', '2025-02-03', '2025-02-04',
  '2025-04-04', '2025-04-05', '2025-04-06', '2025-05-01', '2025-05-02', '2025-05-03', '2025-05-04', '2025-05-05',
  '2025-05-31', '2025-06-01', '2025-06-02', '2025-10-01', '2025-10-02', '2025-10-03', '2025-10-04', '2025-10-05', '2025-10-06', '2025-10-07', '2025-10-08',
  // 2026
  '2026-01-01', '2026-01-02', '2026-01-03', '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19', '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06', '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21', '2026-09-25', '2026-09-26', '2026-09-27', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-10-05', '2026-10-06', '2026-10-07'
])

function eventOccursOnDate(event, date) {
  if (!event || !date) return false
  const dateKey = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
  const weekday = date.getDay() || 7
  const frequency = event.frequency || 'daily'
  const skipApplicable = ['daily', 'weekly', 'workday'].includes(frequency)
  if (event.skipHolidays && skipApplicable) {
    if (weekday >= 6 || CN_HOLIDAYS.has(dateKey)) return false
  }
  if (frequency === 'daily') return true
  if (frequency === 'once' || frequency === 'date') return event.date === dateKey
  if (frequency === 'workday') return weekday <= 5
  if (frequency === 'monthEnd') {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate() === date.getDate()
  }
  if (frequency === 'weekly') return Number(event.weekday) === weekday
  return false
}

// 命令输出在中文 Windows 下多为 GBK，优先按 GBK 解码，失败时退回 UTF-8
function decodeConsoleBuffer(buffer) {
  if (!buffer) return ''
  try {
    return new TextDecoder('gbk').decode(buffer)
  } catch {
    return buffer.toString('utf8')
  }
}

// 执行命令并捕获输出，供后续步骤通过 {{result}} 引用
function execCommandCapture(command, timeout = 60000) {
  return new Promise((resolve) => {
    execFile(
      'cmd.exe',
      ['/c', command],
      { timeout, windowsHide: true, maxBuffer: 1024 * 1024, encoding: 'buffer' },
      (error, stdout, stderr) => {
        const code = typeof error?.code === 'number' ? error.code : 0
        resolve({
          code,
          output: (decodeConsoleBuffer(stdout) || decodeConsoleBuffer(stderr)).trim(),
          error: !error ? '' : error.killed ? `执行超时（${Math.round(timeout / 1000)} 秒）` : `退出码 ${code}`
        })
      }
    )
  })
}

// 前台启动命令并保持运行：通过 start 新开一个可见的命令行窗口执行，窗口不自动关闭、不等待结束
// 不能用 detached + /k 直接启动：stdio 为 ignore 时 cmd 的标准输入是 NUL，命令结束回到提示符会立刻读到 EOF 而关闭窗口
function execCommandForeground(command) {
  return new Promise((resolve) => {
    try {
      spawn('cmd.exe', ['/c', `start "" cmd.exe /k ${command}`], {
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
        windowsVerbatimArguments: true
      }).unref()
      resolve({ code: 0, output: '已打开命令行窗口，进程保持运行', error: '' })
    } catch (error) {
      resolve({ code: 1, output: '', error: error?.message || '启动失败' })
    }
  })
}

// 统一的本地命令执行入口：清理不可见字符后按 keepRunning 选择前台保持运行或捕获输出
async function runShellCommand(command, options = {}) {
  const value = stripInvisibleChars(command).trim()
  if (!value) throw new Error('命令为空')
  if (options.keepRunning) return execCommandForeground(value)
  return execCommandCapture(value, options.timeout || 60000)
}

// 结束之前「保持运行」的命令：按关键字匹配 cmd 进程命令行，连同其子进程一起结束
function stopKeepRunningCommand(keyword) {
  return new Promise((resolve) => {
    const escaped = String(keyword).replace(/'/g, "''")
    const script = [
      "$ErrorActionPreference = 'SilentlyContinue'",
      `$pids = @(Get-CimInstance Win32_Process -Filter "Name='cmd.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.IndexOf('${escaped}', [System.StringComparison]::OrdinalIgnoreCase) -ge 0 } | Select-Object -ExpandProperty ProcessId)`,
      '$pids -join ","'
    ].join('; ')
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { windowsHide: true, timeout: 15000 },
      (error, stdout) => {
        if (error) {
          resolve({ code: 1, output: '', error: `查询保持运行命令失败：${error.message}` })
          return
        }
        const pids = String(stdout)
          .split(/[\s,]+/)
          .map((item) => Number(item))
          .filter((item) => Number.isInteger(item) && item > 0)
        if (!pids.length) {
          resolve({ code: 0, output: `未找到匹配「${keyword}」的保持运行命令`, error: '' })
          return
        }
        let killed = 0
        let lastError = ''
        for (const pid of pids) {
          try {
            execFileSync('taskkill.exe', ['/F', '/T', '/PID', String(pid)], { windowsHide: true, stdio: 'ignore' })
            killed += 1
          } catch (killError) {
            lastError = killError?.message || '结束失败'
          }
        }
        if (!killed) {
          resolve({ code: 1, output: '', error: lastError || '结束失败' })
          return
        }
        resolve({ code: 0, output: `已结束 ${killed} 个保持运行的命令`, error: '' })
      }
    )
  })
}

// 关闭程序：按 exe 名称结束进程树，等价于 taskkill /F /IM xxx.exe /T
function killAppByName(exePath) {
  return new Promise((resolve) => {
    const exeName = path.basename(String(exePath).trim())
    if (!exeName) {
      resolve({ code: 1, output: '', error: '未选择要关闭的程序' })
      return
    }
    execFile(
      'taskkill.exe',
      ['/F', '/IM', exeName, '/T'],
      { windowsHide: true, timeout: 15000, encoding: 'buffer' },
      (error, stdout, stderr) => {
        const code = typeof error?.code === 'number' ? error.code : 0
        const output = [decodeConsoleBuffer(stdout).trim(), decodeConsoleBuffer(stderr).trim()].filter(Boolean).join('\n')
        resolve({
          code,
          output,
          error: !error ? '' : `退出码 ${code}`
        })
      }
    )
  })
}

// 去掉复制粘贴混入的不可见字符（零宽空格、双向文本控制符等），避免路径被当成相对路径
function stripInvisibleChars(text) {
  return String(text ?? '').replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g, '')
}

// 将上一步命令输出替换进当前步骤内容：{{result}} 上一条命令，{{result:2}} 第 2 步
function applyActionVariables(value, context) {
  return String(value).replace(/\{\{\s*result(?::(\d+))?\s*\}\}/gi, (_, index) => {
    if (index) return context.results[Number(index) - 1] || ''
    return context.output || ''
  })
}

async function runEventActions(actions, options = {}) {
  const context = { output: '', results: [] }
  const steps = []
  const retryCount = Math.max(0, Math.min(5, Number(options.retryCount) || 0))
  const retryDelay = Math.max(0, Math.min(60, Number(options.retryDelay) || 0)) * 1000
  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    if (!action?.type || action.type === 'none') continue
    const value = applyActionVariables(action.value || '', context)
    const content = applyActionVariables(action.content || '', context)
    const unit = action.type === 'wait' ? (action.unit === 's' ? 's' : 'ms') : ''
    let attempts = 0
    for (;;) {
      attempts += 1
      try {
        const result = await runEventAction({ ...action, value, content })
        // 命令返回 { code, output, error }，其余类型返回字符串或空
        if (result && typeof result === 'object') {
          const text = String(result.output || '')
          if (result.error && attempts <= retryCount) {
            await new Promise((resolve) => setTimeout(resolve, retryDelay))
            continue
          }
          context.results[index] = text
          context.output = text
          steps.push({ index, type: action.type, value: String(value || '').slice(0, 200), unit, ok: !result.error, output: text, error: result.error || '', attempts })
        } else {
          const text = typeof result === 'string' ? result : ''
          context.results[index] = text
          context.output = text
          steps.push({ index, type: action.type, value: String(value || '').slice(0, 200), unit, ok: true, output: text, error: '', attempts })
        }
        break
      } catch (error) {
        if (attempts <= retryCount) {
          await new Promise((resolve) => setTimeout(resolve, retryDelay))
          continue
        }
        // 单步失败不影响后续步骤，失败原因写入触发记录
        steps.push({ index, type: action.type, value: String(value || '').slice(0, 200), unit, ok: false, output: '', error: error?.message || '执行失败', attempts })
        break
      }
    }
  }
  return steps
}

// 把步骤执行结果整理成触发记录中的说明文字
function buildActionDetail(steps) {
  const lines = steps.map((step) => {
    const label = `第 ${step.index + 1} 步`
    if (!step.ok) return `${label}失败：${step.error}`
    if (step.type === 'command') {
      const output = step.output ? step.output.slice(0, 400) : '（命令无输出）'
      return `${label}命令输出：\n${output}`
    }
    if (step.type === 'killApp') {
      const output = step.output ? step.output.slice(0, 400) : '（无输出）'
      return `${label}关闭程序输出：\n${output}`
    }
    if (step.type === 'wait') return `${label}等待完成`
    if (step.type === 'stopKeep') return step.output ? `${label}${step.output}` : `${label}执行成功`
    if (step.type === 'http') {
      const output = step.output ? step.output.slice(0, 400) : '（无返回内容）'
      return `${label}请求结果：\n${output}`
    }
    if (step.type === 'powershell' || step.type === 'python' || step.type === 'writeFile') {
      const output = step.output ? step.output.slice(0, 400) : '（无输出）'
      return `${label}${step.output ? `输出：\n${output}` : '执行成功'}`
    }
    return `${label}执行成功`
  })
  const text = lines.join('\n')
  return text.length > 1200 ? `${text.slice(0, 1200)}…` : text
}

async function runEventAction(action = {}) {
  const type = action.type
  const value = stripInvisibleChars(action.value).trim()
  if (type !== 'wait' && !value) throw new Error('事件内容为空')

  if (type === 'wait') {
    // 等待支持秒/毫秒（旧数据无 unit 时按毫秒处理），最长 1 小时
    const unit = action.unit === 's' ? 's' : 'ms'
    const factor = unit === 's' ? 1000 : 1
    const milliseconds = Math.min(3600000, Math.max(0, (Number.parseFloat(value) || 0) * factor))
    await new Promise((resolve) => setTimeout(resolve, milliseconds))
    return ''
  }

  if (type === 'url') {
    const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`
    await shell.openExternal(url)
    return
  }

  if (type === 'command') {
    // 勾选「保持运行」的命令在前台新命令行窗口运行，窗口保持打开、不因超时退出
    return runShellCommand(value, { keepRunning: Boolean(action.keepRunning) })
  }

  if (type === 'stopKeep') {
    return stopKeepRunningCommand(value)
  }

  if (type === 'killApp') {
    return killAppByName(value)
  }

  if (type === 'app') {
    const error = await shell.openPath(value)
    if (error) throw new Error(error)
    return
  }

  if (type === 'notify') {
    showSystemNotification('ToAS工具箱', value)
    return '已发送系统通知'
  }

  if (type === 'sound') {
    mainWindow?.webContents.send('events:sound', { file: value, count: 1 })
    return '已播放提示音'
  }

  if (type === 'http') {
    return runHttpAction(value)
  }

  if (type === 'powershell') {
    return runPowerShellCapture(value)
  }

  if (type === 'python') {
    return runPythonCapture(value)
  }

  if (type === 'writeFile') {
    const target = path.resolve(value)
    const content = String(action.content ?? '')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, content, 'utf8')
    return `已写入 ${target}`
  }

  throw new Error('未知事件类型')
}

function runHttpAction(input) {
  return new Promise((resolve) => {
    let method = 'GET'
    let target = input
    let body = ''
    const methodMatch = input.match(/^(GET|POST|PUT|DELETE|PATCH)\s+([\s\S]+)$/i)
    if (methodMatch) {
      method = methodMatch[1].toUpperCase()
      target = methodMatch[2]
    }
    const pipeIndex = target.indexOf('|')
    if (pipeIndex >= 0) {
      body = target.slice(pipeIndex + 1)
      target = target.slice(0, pipeIndex).trim()
    }
    let url
    try {
      url = new URL(target)
    } catch {
      resolve({ code: 1, output: '', error: '请求地址格式不正确' })
      return
    }
    const lib = url.protocol === 'https:' ? https : http
    const headers = {}
    if (body) {
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = Buffer.byteLength(body)
    }
    const req = lib.request(url, { method, headers, timeout: 15000 }, (res) => {
      const chunks = []
      let size = 0
      res.on('data', (chunk) => {
        if (size < 65536) chunks.push(chunk)
        size += chunk.length
      })
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8').slice(0, 1000)
        const status = res.statusCode || 0
        resolve({
          code: status >= 400 ? 1 : 0,
          output: `HTTP ${status}${text ? `\n${text}` : ''}`,
          error: status >= 400 ? `HTTP ${status}` : ''
        })
      })
    })
    req.on('timeout', () => {
      req.destroy(new Error('请求超时'))
    })
    req.on('error', (error) => {
      resolve({ code: 1, output: '', error: error?.message || '请求失败' })
    })
    if (body) req.write(body)
    req.end()
  })
}

function runPowerShellCapture(script, timeout = 60000) {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout, windowsHide: true, maxBuffer: 1024 * 1024, encoding: 'buffer' },
      (error, stdout, stderr) => {
        const code = typeof error?.code === 'number' ? error.code : error ? 1 : 0
        const output = (decodeConsoleBuffer(stdout) || decodeConsoleBuffer(stderr)).trim()
        resolve({
          code,
          output,
          error: error ? (error.killed ? `执行超时（${Math.round(timeout / 1000)} 秒）` : decodeConsoleBuffer(stderr).trim() || `退出码 ${code}`) : ''
        })
      }
    )
  })
}

function runPythonCapture(value, timeout = 60000) {
  return new Promise((resolve) => {
    const isCode = value.startsWith('code:')
    const args = isCode ? ['-u', '-c', value.slice(5)] : ['-u', value]
    execFile(
      'python',
      args,
      { timeout, windowsHide: true, maxBuffer: 1024 * 1024, encoding: 'buffer' },
      (error, stdout, stderr) => {
        const code = typeof error?.code === 'number' ? error.code : error ? 1 : 0
        const output = (decodeConsoleBuffer(stdout) || decodeConsoleBuffer(stderr)).trim()
        const errorText = error?.code === 'ENOENT'
          ? '未找到 Python，请确认已安装并加入 PATH'
          : error
            ? (error.killed ? `执行超时（${Math.round(timeout / 1000)} 秒）` : decodeConsoleBuffer(stderr).trim() || `退出码 ${code}`)
            : ''
        resolve({ code, output, error: errorText })
      }
    )
  })
}

async function sendEventMail(event) {
  if (!smtpConfig?.host || !smtpConfig?.user || !smtpConfig?.pass || !smtpConfig?.to) return
  const nodemailer = require('nodemailer')
  const transporter = nodemailer.createTransport({
    host: smtpConfig.host,
    port: Number(smtpConfig.port) || 465,
    secure: Boolean(smtpConfig.secure),
    auth: { user: smtpConfig.user, pass: smtpConfig.pass }
  })
  await transporter.sendMail({
    from: smtpConfig.user,
    to: smtpConfig.to,
    subject: `[ToAS工具箱] 事件提醒：${event.title}`,
    text: `标题：${event.title}\n频次：${formatEventFrequency(event)}\n提示时间：${event.time}\n触发时间：${formatTimestamp(new Date())}`
  })
}

function playSystemBeep(times) {
  let played = 0
  const timer = setInterval(() => {
    shell.beep()
    played += 1
    if (played >= times) clearInterval(timer)
  }, 500)
}

function triggerEvent(event, source) {
  const logEntry = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    eventId: event.id,
    title: event.title,
    at: formatTimestamp(new Date()),
    source
  }
  eventLogs.unshift(logEntry)
  if (eventLogs.length > 50) eventLogs.length = 50

  if (Number(event.soundCount) > 0) {
    const times = Math.max(1, Math.min(20, Number(event.soundCount)))
    if (event.soundFile) {
      mainWindow?.webContents.send('events:sound', { file: event.soundFile, count: times })
    } else {
      playSystemBeep(times)
    }
  }

  // 多动作按步骤顺序执行，兼容旧版单动作字段；等待与命令输出会传给后续步骤
  const actions =
    Array.isArray(event.actions) && event.actions.length
      ? event.actions
      : event.action
        ? [event.action]
        : []
  runEventActions(actions, { retryCount: event.retryCount, retryDelay: event.retryDelay })
    .then((steps) => {
      if (!steps.length) return
      logEntry.detail = buildActionDetail(steps)
      logEntry.failed = steps.some((step) => !step.ok)
      // 保存各步骤的运行状态，供事件日志详情弹窗逐条查看
      logEntry.steps = steps.map((step) => ({
        index: step.index,
        type: step.type,
        value: String(step.value || '').slice(0, 200),
        unit: step.unit || '',
        ok: Boolean(step.ok),
        output: String(step.output || '').slice(0, 600),
        error: String(step.error || '').slice(0, 300),
        attempts: step.attempts || 1
      }))
      if (logEntry.failed && event.notifyOnFail !== false) {
        const failedStep = steps.find((step) => !step.ok)
        showSystemNotification(
          `事件执行失败：${event.title || '未命名事件'}`,
          `第 ${Number(failedStep?.index || 0) + 1} 步失败：${String(failedStep?.error || '未知错误').slice(0, 120)}`
        )
      }
      saveEventLogsFile()
      broadcastEvents()
    })
    .catch(() => {})

  if (event.email) {
    sendEventMail(event).catch(() => {})
  }

  saveEventsFile()
  saveEventLogsFile()
  broadcastEvents()
}

function startEventScheduler() {
  setInterval(() => {
    if (!events.length) return
    const current = new Date()
    const time = `${pad2(current.getHours())}:${pad2(current.getMinutes())}:${pad2(current.getSeconds())}`
    const stamp = formatTimestamp(current)
    let changed = false

    for (const event of events) {
      if (!event.enabled) continue
      const mode = event.triggerMode || 'time'
      if (mode === 'click' || mode === 'condition') continue
      if (event.time !== time) continue
      if (!eventOccursOnDate(event, current)) continue
      if (event.lastTriggeredAt === stamp) continue

      event.lastTriggeredAt = stamp
      if (event.frequency === 'once' || event.frequency === 'date') event.enabled = false
      changed = true
      triggerEvent(event, 'time')
    }

    if (changed) saveEventsFile()
  }, 500)
}

// ---------- 条件触发 ----------
const conditionStates = new Map()
let conditionChecking = false

function isProcessRunning(name) {
  return new Promise((resolve) => {
    const raw = String(name || '').trim()
    if (!raw) {
      resolve(false)
      return
    }
    const exe = raw.toLowerCase().endsWith('.exe') ? raw : `${raw}.exe`
    execFile(
      'tasklist.exe',
      ['/FI', `IMAGENAME eq ${exe}`, '/NH'],
      { timeout: 8000, windowsHide: true, maxBuffer: 512 * 1024 },
      (error, stdout) => {
        if (error) {
          resolve(false)
          return
        }
        resolve(decodeConsoleBuffer(stdout).toLowerCase().includes(exe.toLowerCase()))
      }
    )
  })
}

function checkTcpReachable(host, port, timeout = 2500) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port })
    let settled = false
    const finish = (value) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(value)
    }
    socket.setTimeout(timeout)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

function parseHostPort(value, defaultPort = 80) {
  const raw = String(value || '').trim()
  if (!raw) return null
  const match = raw.match(/^\[?([^\]]+?)\]?:(\d+)$/)
  if (match) return { host: match[1], port: Number(match[2]) }
  const host = raw.replace(/:\d+$/, '')
  const portMatch = raw.match(/:(\d+)$/)
  return { host, port: portMatch ? Number(portMatch[1]) : defaultPort }
}

function getDriveFreeGb(target) {
  return new Promise((resolve) => {
    const drive = /^[A-Za-z]:\\?$/.test(String(target || '').trim())
      ? `${String(target).trim().slice(0, 1).toUpperCase()}:`
      : 'C:'
    const escaped = drive.replace(/'/g, "''")
    runPowerShell(
      `[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $d = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='${escaped}'"; if ($d) { [math]::Round($d.FreeSpace / 1GB, 2) }`,
      10000
    )
      .then((out) => resolve(Number(out)))
      .catch(() => resolve(null))
  })
}

function getNetworkFingerprint(target) {
  if (target) {
    const parsed = parseHostPort(target, 80)
    if (!parsed?.host) return ''
    // 复用已有的 TCP 探测结果，连通为 up，断开为 down
    return checkTcpReachable(parsed.host, parsed.port).then((reachable) => (reachable ? 'up' : 'down'))
  }
  const parts = []
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.internal) continue
      parts.push(`${name}:${item.address}/${item.netmask || ''}`)
    }
  }
  parts.sort()
  return Promise.resolve(parts.length ? parts.join('|') : 'offline')
}

function getFileFingerprint(target) {
  try {
    if (!fs.existsSync(target)) return 'missing'
    const stat = fs.statSync(target)
    if (stat.isDirectory()) {
      const entries = fs.readdirSync(target).slice(0, 2000)
      const hash = crypto.createHash('sha1')
      for (const name of entries.sort()) {
        try {
          const item = fs.statSync(path.join(target, name))
          hash.update(`${name}:${item.mtimeMs}:${item.size};`)
        } catch {
          hash.update(`${name}:unknown;`)
        }
      }
      return `dir:${hash.digest('hex')}`
    }
    return `file:${stat.mtimeMs}:${stat.size}`
  } catch {
    return 'missing'
  }
}

async function evaluateConditionState(event, prev) {
  const condition = event.condition || {}
  const type = condition.type
  if (!type) return null
  const target = String(condition.target || '').trim()
  if (type === 'processExit') {
    if (!target) return null
    const running = await isProcessRunning(target)
    return { state: running, trigger: prev === true && !running }
  }
  if (type === 'processStart') {
    if (!target) return null
    const running = await isProcessRunning(target)
    return { state: running, trigger: running && prev === false }
  }
  if (type === 'portDown' || type === 'networkDown') {
    const parsed = type === 'networkDown'
      ? parseHostPort(target || '223.5.5.5:53', 53)
      : parseHostPort(target || '', 22)
    if (!parsed?.host) return null
    const reachable = await checkTcpReachable(parsed.host, parsed.port)
    return { state: reachable, trigger: !reachable && (prev === undefined || prev === true) }
  }
  if (type === 'diskLow') {
    const freeGb = await getDriveFreeGb(target || 'C:')
    if (!Number.isFinite(freeGb)) return null
    const threshold = Math.max(0, Number(condition.threshold) || 10)
    const healthy = freeGb >= threshold
    return { state: healthy, trigger: !healthy && (prev === undefined || prev === true) }
  }
  if (type === 'networkChange') {
    const current = await getNetworkFingerprint(target)
    if (!current) return null
    return { state: current, trigger: prev !== undefined && prev !== current }
  }
  if (type === 'fileChange') {
    if (!target || !path.isAbsolute(target)) return null
    const current = getFileFingerprint(target)
    return { state: current, trigger: prev !== undefined && prev !== current }
  }
  if (type === 'systemIdle') {
    const threshold = Math.max(1, Number(condition.threshold) || 300)
    let idleSeconds = 0
    try {
      idleSeconds = Math.max(0, Number(powerMonitor.getSystemIdleTime()) || 0)
    } catch {
      return null
    }
    const idle = idleSeconds >= threshold
    return { state: idle, trigger: idle && prev === false }
  }
  return null
}

function startConditionChecker() {
  setInterval(async () => {
    if (conditionChecking || !events.length) return
    const targets = events.filter((event) => event && event.enabled && event.triggerMode === 'condition')
    if (!targets.length) return
    conditionChecking = true
    try {
      const activeIds = new Set(events.map((event) => event.id))
      for (const id of Array.from(conditionStates.keys())) {
        if (!activeIds.has(id)) conditionStates.delete(id)
      }
      let changed = false
      for (const event of targets) {
        if (!event.enabled) continue
        const prev = conditionStates.get(event.id)
        let result = null
        try {
          result = await evaluateConditionState(event, prev)
        } catch {
          result = null
        }
        if (!result) continue
        conditionStates.set(event.id, result.state)
        if (!result.trigger) continue
        if (event.lastTriggeredAt === formatTimestamp(new Date())) continue
        event.lastTriggeredAt = formatTimestamp(new Date())
        if (event.frequency === 'once' || event.frequency === 'date') event.enabled = false
        changed = true
        triggerEvent(event, 'condition')
      }
      if (changed) saveEventsFile()
    } finally {
      conditionChecking = false
    }
  }, 5000)
}

function getLocalIp() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const item of list || []) {
      if (item.family === 'IPv4' && !item.internal) return item.address
    }
  }
  return ''
}

function sampleStatus() {
  const cpus = os.cpus()
  let idle = 0
  let total = 0

  for (const cpu of cpus) {
    const t = cpu.times
    idle += t.idle
    total += t.user + t.nice + t.sys + t.idle + t.irq
  }

  let cpuUsage = 0
  if (lastCpuSample) {
    const totalDiff = total - lastCpuSample.total
    const idleDiff = idle - lastCpuSample.idle
    if (totalDiff > 0) {
      cpuUsage = Math.min(100, Math.max(0, Math.round((1 - idleDiff / totalDiff) * 100)))
    }
  }
  lastCpuSample = { total, idle }

  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  const memoryUsage = totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0
  // WMI 尚未返回时用 node 的 CPU 速度兜底，保证每秒都有值
  const cpuFrequency = telemetry.cpuFrequency || (cpus[0] ? cpus[0].speed : null)

  pushHistory('cpuFrequency', cpuFrequency)
  pushHistory('cpuTemperature', telemetry.cpuTemperature)
  pushHistory('gpuFrequency', telemetry.gpuFrequency)
  pushHistory('gpuTemperature', telemetry.gpuTemperature)

  statusCache = {
    time: new Date().toISOString(),
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.arch()}`,
    kernel: os.release(),
    ip: getLocalIp(),
    cpuModel: cpus[0] ? cpus[0].model.trim() : '',
    cpuCores: cpus.length,
    cpuUsage,
    memory: {
      total: totalMem,
      free: freeMem,
      used: totalMem - freeMem,
      usage: memoryUsage
    },
    systemUptime: Math.round(os.uptime()),
    appUptime: Math.round(process.uptime()),
    appVersion: getAppVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    gpu: hardwareInfo.gpu,
    memoryModel: hardwareInfo.memoryModel,
    storage: hardwareInfo.storage,
    peripherals: hardwareInfo.peripherals,
    display: getDisplayInfo(),
    cpuFrequency,
    cpuTemperature: telemetry.cpuTemperature,
    gpuFrequency: telemetry.gpuFrequency,
    gpuTemperature: telemetry.gpuTemperature,
    networkSpeed: { ...extras.networkSpeed },
    processes: extras.processes.map((item) => ({ ...item })),
    battery: extras.battery ? { ...extras.battery } : null,
    fanSpeed: extras.fanSpeed,
    history
  }
  checkThresholdAlerts()
}

function runPowerShell(script, timeout = 5000) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout, windowsHide: true, maxBuffer: 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          reject(error)
          return
        }
        resolve(stdout.toString('utf8').trim())
      }
    )
  })
}

function showSystemNotification(title, body) {
  try {
    if (Notification.isSupported()) {
      const notification = new Notification({ title, body: String(body || '') })
      notification.on('click', () => {
        if (mainWindow) {
          if (mainWindow.isMinimized()) mainWindow.restore()
          mainWindow.show()
          mainWindow.focus()
        }
      })
      notification.show()
    } else {
      shell.beep()
    }
  } catch {
    try {
      shell.beep()
    } catch {
      // 通知不可用时忽略
    }
  }
}

// 每 5 秒采集一次网速、TOP 进程、电池与风扇数据
async function collectSystemExtras() {
  if (process.platform !== 'win32' || extrasRunning) return
  extrasRunning = true
  try {
    const script = [
      "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8",
      "$ErrorActionPreference='SilentlyContinue'",
      "$rx=0; $tx=0; Get-CimInstance Win32_PerfFormattedData_Tcpip_NetworkInterface | ForEach-Object { $rx += [double]$_.BytesReceivedPersec; $tx += [double]$_.BytesSentPersec }",
      "'NET|' + [math]::Round($rx) + '|' + [math]::Round($tx)",
      "Get-Process | Sort-Object -Property CPU -Descending | Select-Object -First 8 | ForEach-Object { 'PROC|' + $_.ProcessName + '|' + $_.Id + '|' + [math]::Round($_.WorkingSet64/1MB,1) + '|' + [math]::Round([double]$_.CPU,2) }",
      "$bat = Get-CimInstance Win32_Battery | Select-Object -First 1; if ($bat) { 'BAT|' + $bat.EstimatedChargeRemaining + '|' + $bat.BatteryStatus }",
      "$fan = Get-CimInstance Win32_Fan | Where-Object { $_.DesiredSpeed -gt 0 } | Select-Object -First 1; if ($fan) { 'FAN|' + [math]::Round($fan.DesiredSpeed) }"
    ].join('; ')
    const output = await runPowerShell(script, 12000)
    const now = Date.now()
    const elapsed = Math.max(0.5, (now - lastProcessSample.at) / 1000)
    const cores = Math.max(1, os.cpus().length)
    const cpuMap = new Map()
    const processes = []
    let nextNetwork = null
    let nextBattery = extras.battery
    let nextFan = extras.fanSpeed

    for (const line of output.split(/\r?\n/)) {
      const parts = line.split('|')
      const tag = parts[0]
      if (tag === 'NET') {
        nextNetwork = {
          down: Math.max(0, Number(parts[1]) || 0),
          up: Math.max(0, Number(parts[2]) || 0)
        }
      } else if (tag === 'PROC') {
        const name = parts[1] || ''
        const pid = Number(parts[2])
        const memMB = Number(parts[3]) || 0
        const cpuSeconds = Number(parts[4]) || 0
        if (!pid || !name) continue
        cpuMap.set(pid, cpuSeconds)
        const previous = lastProcessSample.cpu.get(pid)
        const cpuPercent = previous !== undefined && lastProcessSample.at
          ? Math.max(0, Math.min(100, Math.round(((cpuSeconds - previous) / elapsed / cores) * 1000) / 10))
          : 0
        processes.push({ name, pid, memMB, cpuPercent, cpuSeconds })
      } else if (tag === 'BAT') {
        const percent = Number(parts[1])
        const statusCode = Number(parts[2])
        if (Number.isFinite(percent)) {
          nextBattery = {
            percent: Math.max(0, Math.min(100, Math.round(percent))),
            status: statusCode,
            charging: statusCode === 2 || statusCode === 6 || statusCode === 7 || statusCode === 8
          }
        }
      } else if (tag === 'FAN') {
        const rpm = Number(parts[1])
        if (Number.isFinite(rpm) && rpm > 0) nextFan = Math.round(rpm)
      }
    }

    if (nextNetwork) extras.networkSpeed = nextNetwork
    if (nextBattery !== undefined) extras.battery = nextBattery
    extras.fanSpeed = nextFan
    processes.sort((a, b) => (b.cpuPercent - a.cpuPercent) || (b.memMB - a.memMB))
    extras.processes = processes.slice(0, 5)
    lastProcessSample = { at: now, cpu: cpuMap }
  } catch {
    // 老系统缺少部分性能计数器时保持上一次数据
  } finally {
    extrasRunning = false
  }
}

// 阈值告警：持续超过阈值指定秒数后发送系统通知
function checkThresholdAlerts() {
  if (!statusCache) return
  const config = settings.monitorAlerts || DEFAULT_MONITOR_ALERTS
  if (!config.enabled) {
    Object.keys(alertBreaches).forEach((key) => delete alertBreaches[key])
    return
  }
  const duration = Math.max(1, Number(config.duration) || 10) * 1000
  const diskFreeGb = hardwareInfo.storage ? hardwareInfo.storage.free / (1024 ** 3) : null
  const checks = [
    {
      key: 'cpuUsage',
      label: 'CPU 使用率',
      active: Number(statusCache.cpuUsage) > Number(config.cpuUsage || 90),
      text: `CPU 使用率 ${statusCache.cpuUsage ?? 0}%，阈值 ${config.cpuUsage}%`
    },
    {
      key: 'memoryUsage',
      label: '内存使用率',
      active: Number(statusCache.memory?.usage) > Number(config.memoryUsage || 90),
      text: `内存使用率 ${statusCache.memory?.usage ?? 0}%，阈值 ${config.memoryUsage}%`
    },
    {
      key: 'cpuTemperature',
      label: 'CPU 温度',
      active: Number.isFinite(statusCache.cpuTemperature) && statusCache.cpuTemperature > Number(config.cpuTemperature || 85),
      text: `CPU 温度 ${statusCache.cpuTemperature ?? '—'}℃，阈值 ${config.cpuTemperature}℃`
    },
    {
      key: 'diskFree',
      label: '磁盘剩余空间',
      active: diskFreeGb !== null && diskFreeGb < Number(config.diskFreeGb || 5),
      text: `磁盘剩余 ${diskFreeGb !== null ? diskFreeGb.toFixed(1) : '—'} GB，阈值 ${config.diskFreeGb} GB`
    }
  ]
  const now = Date.now()
  for (const check of checks) {
    if (!check.active) {
      delete alertBreaches[check.key]
      continue
    }
    if (!alertBreaches[check.key]) {
      alertBreaches[check.key] = { since: now, alerted: false }
    }
    const breach = alertBreaches[check.key]
    if (!breach.alerted && now - breach.since >= duration) {
      breach.alerted = true
      showSystemNotification('ToAS 阈值告警', `${check.label}：${check.text}`)
      mainWindow?.webContents.send('monitor:alert', {
        key: check.key,
        label: check.label,
        text: check.text,
        at: formatTimestamp(new Date())
      })
    }
  }
}

function getDisplayInfo() {
  try {
    const displays = screen.getAllDisplays()
    const primary = screen.getPrimaryDisplay()
    return {
      count: displays.length,
      width: primary.size.width,
      height: primary.size.height,
      refreshRate: Math.round(primary.displayFrequency || 0),
      scaleFactor: primary.scaleFactor,
      colorDepth: primary.colorDepth
    }
  } catch {
    return null
  }
}

// 内存条型号：型号 + 单条容量 + 频率，多根同型号合并显示数量
function formatMemoryModel(raw) {
  if (!raw) return ''
  const modules = []
  for (const line of raw.split(/\r?\n/)) {
    const [part, capacity, speed] = line.split('|')
    const name = (part || '').trim()
    if (!name) continue
    const cap = Number(capacity) || 0
    const freq = Number(speed) || 0
    const exists = modules.find((item) => item.name === name && item.capacity === cap && item.speed === freq)
    if (exists) {
      exists.count += 1
    } else {
      modules.push({ name, capacity: cap, speed: freq, count: 1 })
    }
  }
  return modules
    .map((item) => {
      const parts = [item.name]
      if (item.capacity) parts.push(`${item.capacity}GB`)
      if (item.speed) parts.push(`${item.speed}MHz`)
      return parts.join(' ') + (item.count > 1 ? ` ×${item.count}` : '')
    })
    .join(' / ')
}

async function collectHardwareInfo() {
  if (process.platform !== 'win32') return

  const [gpu, memory, disk, peripherals] = await Promise.allSettled([
    runPowerShell(
      "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; (Get-WmiObject Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic Display|Virtual Display|IddDriver|Mirror Driver|Remote|Parsec|ToDesk|GameViewer|MuMu|Sunlogin' } | Select-Object -ExpandProperty Name -Unique) -join ' / '"
    ),
    runPowerShell(
      "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-WmiObject Win32_PhysicalMemory | Where-Object { $_.PartNumber } | ForEach-Object { $_.PartNumber.Trim() + '|' + [math]::Round($_.Capacity / 1GB) + '|' + $_.Speed }"
    ),
    runPowerShell(
      "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-WmiObject Win32_LogicalDisk -Filter 'DriveType=3' | ForEach-Object { $_.Caption + '|' + $_.FreeSpace + '|' + $_.Size }"
    ),
    runPowerShell(
      "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-PnpDevice -Class Keyboard,Mouse,AudioEndpoint -Status OK -ErrorAction SilentlyContinue | ForEach-Object { $_.Class + '|' + $_.FriendlyName } | Select-Object -Unique"
    )
  ])

  if (gpu.status === 'fulfilled' && gpu.value) {
    hardwareInfo.gpu = gpu.value
  }

  if (memory.status === 'fulfilled' && memory.value) {
    hardwareInfo.memoryModel = formatMemoryModel(memory.value)
  }

  if (disk.status === 'fulfilled' && disk.value) {
    let total = 0
    let free = 0
    const drives = []
    for (const line of disk.value.split(/\r?\n/)) {
      const [name, freeSpace, size] = line.split('|')
      if (!size) continue
      total += Number(size) || 0
      free += Number(freeSpace) || 0
      drives.push({ name, free: Number(freeSpace) || 0, total: Number(size) || 0 })
    }
    if (total > 0) {
      hardwareInfo.storage = { total, free, used: total - free, drives }
    }
  }

  if (peripherals.status === 'fulfilled' && peripherals.value) {
    hardwareInfo.peripherals = peripherals.value
      .split(/\r?\n/)
      .map((line) => {
        const [type, ...nameParts] = line.split('|')
        return { type, name: nameParts.join('|').trim() }
      })
      .filter((item) => item.name)
  }
}

// CPU/GPU 频率与温度采集
// 旧版 NVIDIA 驱动只认 clocks.current.graphics，新版驱动两者都支持
const GPU_CLOCK_FIELDS = ['clocks.current.graphics', 'clocks.graphics']

function collectGpuTelemetry(fieldIndex = 0) {
  execFile(
    'nvidia-smi',
    [`--query-gpu=${GPU_CLOCK_FIELDS[fieldIndex]},temperature.gpu`, '--format=csv,noheader,nounits'],
    { timeout: 3000, windowsHide: true },
    (error, stdout) => {
      if (error) {
        if (fieldIndex + 1 < GPU_CLOCK_FIELDS.length) collectGpuTelemetry(fieldIndex + 1)
        return
      }
      const first = stdout.toString('utf8').trim().split(/\r?\n/)[0]
      if (!first) return
      const [clock, temperature] = first.split(',').map((value) => Number(value.trim()))
      if (Number.isFinite(clock) && clock > 0) telemetry.gpuFrequency = clock
      if (Number.isFinite(temperature) && temperature > 0) telemetry.gpuTemperature = temperature
    }
  )
}

async function collectTelemetry() {
  if (process.platform !== 'win32' || telemetryRunning) return
  telemetryRunning = true

  try {
      // CurrentClockSpeed 在多数机器上是固定值，改用性能计数器换算实时频率
      const output = await runPowerShell(
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $cpu = Get-WmiObject Win32_Processor; $base = ($cpu | Measure-Object -Property MaxClockSpeed -Maximum).Maximum; $freq = ($cpu | Measure-Object -Property CurrentClockSpeed -Maximum).Maximum; try { $perf = (Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation | Where-Object { $_.Name -eq '_Total' }).PercentProcessorPerformance; if ($perf -gt 0 -and $base -gt 0) { $freq = [math]::Round($base * $perf / 100) } } catch {}; $temp = ''; try { $zone = Get-WmiObject -Namespace 'root/wmi' -Class MSAcpi_ThermalZoneTemperature -ErrorAction Stop; $max = ($zone | Measure-Object -Property CurrentTemperature -Maximum).Maximum; if ($max) { $temp = [math]::Round($max / 10 - 273.15, 1) } } catch {}; \"$freq|$temp\""
      )
    const [freq, temp] = output.split('|')

    const frequency = Number(freq)
    if (Number.isFinite(frequency) && frequency > 0) {
      telemetry.cpuFrequency = frequency
    }

    const temperature = Number(temp)
    if (Number.isFinite(temperature) && temperature > 0 && temperature < 150) {
      telemetry.cpuTemperature = temperature
    }
  } catch {
    // 部分设备不支持 WMI 温度读取
  } finally {
    telemetryRunning = false
  }

  collectGpuTelemetry()
}

// 读取渲染进程中的页面状态（由 App.vue 写入 window.__TOAS_STATE__）
async function getPageState() {
  if (!mainWindow) return null
  try {
    return await mainWindow.webContents.executeJavaScript(
      'window.__TOAS_STATE__ ? JSON.parse(JSON.stringify(window.__TOAS_STATE__)) : null'
    )
  } catch {
    return null
  }
}

function buildTimePayload() {
  const now = new Date()
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
  const date = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
  const time = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`
  return {
    ok: true,
    timestamp: now.getTime(),
    timestampSeconds: Math.floor(now.getTime() / 1000),
    iso: now.toISOString(),
    local: `${date} ${time}`,
    date,
    time,
    weekday: weekdays[now.getDay()],
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    utcOffsetMinutes: -now.getTimezoneOffset(),
    systemUptime: Math.round(os.uptime()),
    appUptime: Math.round(process.uptime())
  }
}

function buildDevicePayload() {
  const status = statusCache || {}
  const cpus = os.cpus()
  const totalMem = os.totalmem()
  const freeMem = os.freemem()
  return {
    ok: true,
    timestamp: new Date().toISOString(),
    host: {
      hostname: status.hostname || os.hostname(),
      platform: status.platform || `${os.platform()} ${os.arch()}`,
      kernel: status.kernel || os.release(),
      ip: status.ip || getLocalIp()
    },
    cpu: {
      model: status.cpuModel || (cpus[0] ? cpus[0].model.trim() : ''),
      cores: status.cpuCores || cpus.length,
      usage: status.cpuUsage ?? null,
      frequencyMhz: status.cpuFrequency ?? telemetry.cpuFrequency ?? null,
      temperature: status.cpuTemperature ?? telemetry.cpuTemperature ?? null
    },
    memory: status.memory || {
      total: totalMem,
      free: freeMem,
      used: totalMem - freeMem,
      usage: totalMem > 0 ? Math.round(((totalMem - freeMem) / totalMem) * 100) : 0
    },
    gpu: {
      model: status.gpu || hardwareInfo.gpu || '',
      frequencyMhz: status.gpuFrequency ?? telemetry.gpuFrequency ?? null,
      temperature: status.gpuTemperature ?? telemetry.gpuTemperature ?? null
    },
    memoryModules: status.memoryModel || hardwareInfo.memoryModel || '',
    storage: status.storage || hardwareInfo.storage || null,
    peripherals: Array.isArray(status.peripherals) ? status.peripherals : hardwareInfo.peripherals || [],
    display: status.display || getDisplayInfo(),
    network: {
      speed: status.networkSpeed || { ...extras.networkSpeed }
    },
    battery: status.battery || (extras.battery ? { ...extras.battery } : null),
    fanSpeed: status.fanSpeed ?? extras.fanSpeed ?? null,
    history: status.history || history
  }
}

function countConfiguredServers() {
  const data = readStoreFile(SERVER_CONFIG_FILE_NAME)
  const raw = Array.isArray(data.server) ? data.server[0] : null
  if (!raw) return 0
  if (Array.isArray(raw.servers)) return raw.servers.filter((item) => item && item.host).length
  return raw.host ? 1 : 0
}

async function buildServicePayload(page, includeWindowsServices = false) {
  const status = statusCache || {}
  const sshStats = getSshStats()
  const payload = {
    ok: true,
    timestamp: new Date().toISOString(),
    app: {
      name: 'ToAS工具箱',
      version: status.appVersion || getAppVersion(),
      electron: status.electron || process.versions.electron,
      chrome: status.chrome || process.versions.chrome,
      node: status.node || process.versions.node,
      pid: process.pid,
      appUptime: Math.round(process.uptime()),
      systemUptime: Math.round(os.uptime()),
      platform: `${process.platform} ${process.arch}`,
      startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString()
    },
    window: mainWindow && !mainWindow.isDestroyed()
      ? {
          visible: mainWindow.isVisible(),
          minimized: mainWindow.isMinimized(),
          maximized: mainWindow.isMaximized(),
          fullscreen: mainWindow.isFullScreen(),
          bounds: mainWindow.getBounds(),
          view: page ? page.view : null,
          page: page || null
        }
      : null,
    processes: (Array.isArray(status.processes) ? status.processes : extras.processes)
      .slice(0, 10)
      .map((item) => ({
        name: item.name,
        pid: item.pid,
        memMB: item.memMB,
        cpuPercent: item.cpuPercent,
        cpuSeconds: item.cpuSeconds
      })),
    events: {
      total: events.length,
      enabled: events.filter((item) => item && item.enabled !== false).length,
      logs: eventLogs.length,
      lastTriggeredAt: eventLogs[0]?.at || null
    },
    servers: {
      total: countConfiguredServers(),
      activeSsh: sshStats.active,
      pendingSsh: sshStats.pending
    },
    miniWidgetOpen: Boolean(settings.miniWidgetOpen),
    clipboardItems: clipboardHistory.length,
    data: {
      dir: getDataDir(),
      layoutFile: settings.layoutFile || DEFAULT_LAYOUT_FILE_NAME
    }
  }
  if (includeWindowsServices) {
    payload.windowsServices = await listServices()
  }
  return payload
}

function getScreenshotHelperPath() {
  if (process.platform !== 'win32') return ''
  if (app.isPackaged && process.resourcesPath) {
    const unpacked = path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'screenshot-helper.ps1')
    if (fs.existsSync(unpacked)) return unpacked
  }
  return path.join(__dirname, 'screenshot-helper.ps1')
}

function failPendingScreenshotJob(message) {
  const job = pendingScreenshotJob
  pendingScreenshotJob = null
  if (!job) return
  clearTimeout(job.timer)
  job.reject(new Error(message || '截图失败'))
}

function handleScreenshotStdout(chunk) {
  screenshotStdoutRest += chunk.toString('utf8')
  let index = screenshotStdoutRest.indexOf('\n')
  while (index >= 0) {
    const line = screenshotStdoutRest.slice(0, index).trim()
    screenshotStdoutRest = screenshotStdoutRest.slice(index + 1)
    if (line) {
      if (line === 'ready') {
        screenshotReady = true
        if (screenshotReadyResolve) {
          screenshotReadyResolve(true)
          screenshotReadyResolve = null
        }
      } else if (pendingScreenshotJob) {
        const job = pendingScreenshotJob
        pendingScreenshotJob = null
        clearTimeout(job.timer)
        if (line.startsWith('ok ')) {
          try {
            job.resolve(Buffer.from(line.slice(3), 'base64'))
          } catch (error) {
            job.reject(error)
          }
        } else if (line.startsWith('err ')) {
          job.reject(new Error(line.slice(4) || '截图失败'))
        } else {
          job.reject(new Error('截图助手返回异常'))
        }
      }
    }
    index = screenshotStdoutRest.indexOf('\n')
  }
}

function getScreenshotProcess() {
  if (screenshotProcess && !screenshotProcess.killed && screenshotProcess.exitCode === null) {
    return screenshotProcess
  }
  if (process.platform !== 'win32' || isQuitting) return null
  const scriptPath = getScreenshotHelperPath()
  if (!scriptPath || !fs.existsSync(scriptPath)) return null
  screenshotStdoutRest = ''
  screenshotReady = false
  screenshotReadyPromise = new Promise((resolve) => {
    screenshotReadyResolve = resolve
  })
  try {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', scriptPath],
      { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true }
    )
    screenshotProcess = child
    child.stdout.on('data', handleScreenshotStdout)
    const reset = () => {
      if (screenshotProcess !== child) return
      screenshotProcess = null
      screenshotReady = false
      screenshotStdoutRest = ''
      screenshotReadyPromise = null
      if (screenshotReadyResolve) {
        screenshotReadyResolve(false)
        screenshotReadyResolve = null
      }
      failPendingScreenshotJob('截图助手已退出')
    }
    child.on('exit', reset)
    child.on('error', reset)
    return child
  } catch {
    screenshotProcess = null
    screenshotReadyPromise = null
    screenshotReadyResolve = null
    return null
  }
}

function stopScreenshotProcess() {
  const child = screenshotProcess
  screenshotProcess = null
  screenshotReady = false
  screenshotStdoutRest = ''
  if (screenshotReadyResolve) {
    screenshotReadyResolve(false)
    screenshotReadyResolve = null
  }
  screenshotReadyPromise = null
  failPendingScreenshotJob('截图已停止')
  if (child) {
    try {
      child.kill()
    } catch {
      // 忽略
    }
  }
}

function prewarmScreenshotHelper() {
  if (process.platform !== 'win32' || isQuitting) return
  try {
    getScreenshotProcess()
  } catch {
    // 忽略预热失败，后续会回退到 desktopCapturer
  }
}

async function waitScreenshotHelperReady(timeout = 450) {
  if (screenshotReady) return true
  prewarmScreenshotHelper()
  const readyPromise = screenshotReadyPromise
  if (!readyPromise) return false
  const ready = await Promise.race([
    readyPromise,
    new Promise((resolve) => setTimeout(() => resolve(false), timeout))
  ])
  return Boolean(ready)
}

function captureScreenGdi(rect) {
  const run = async () => {
    if (!screenshotReady) {
      prewarmScreenshotHelper()
      throw new Error('截图助手未就绪')
    }
    const child = screenshotProcess
    if (!child || child.killed || !child.stdin || child.stdin.destroyed) {
      throw new Error('截图助手不可用')
    }
    const line = `capture ${Math.round(rect.x)} ${Math.round(rect.y)} ${Math.max(1, Math.round(rect.width))} ${Math.max(1, Math.round(rect.height))}`
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (pendingScreenshotJob && pendingScreenshotJob.timer === timer) {
          pendingScreenshotJob = null
          try {
            child.kill()
          } catch {
            // 忽略
          }
          reject(new Error('屏幕截图超时'))
        }
      }, 1500)
      pendingScreenshotJob = { resolve, reject, timer }
      try {
        child.stdin.write(`${line}\n`)
      } catch {
        clearTimeout(timer)
        pendingScreenshotJob = null
        reject(new Error('截图助手写入失败'))
      }
    })
  }
  const result = screenshotChain.then(run, run)
  screenshotChain = result.catch(() => {})
  return result
}

async function captureScreen(displayIndex = 0) {
  const displays = screen.getAllDisplays()
  if (!displays.length) throw new Error('未检测到显示器')
  const index = Math.min(Math.max(0, displayIndex), displays.length - 1)
  const display = displays[index]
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
  if (process.platform === 'win32') {
    const helperReady = await waitScreenshotHelperReady(screenshotReady ? 0 : 450)
    if (helperReady) {
      try {
        const png = await captureScreenGdi(rect)
        if (png && png.length) {
          return {
            png,
            width: Math.max(1, Math.round(rect.width)),
            height: Math.max(1, Math.round(rect.height)),
            displayIndex: index,
            displayId: String(display.id),
            displayCount: displays.length
          }
        }
      } catch {
        prewarmScreenshotHelper()
      }
    }
  }
  const width = Math.max(1, Math.round(display.size.width * display.scaleFactor))
  const height = Math.max(1, Math.round(display.size.height * display.scaleFactor))
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width, height },
    fetchWindowIcons: false
  })
  if (!sources.length) throw new Error('无法获取屏幕画面')
  const target = sources.find((item) => String(item.display_id) === String(display.id))
    || sources[index]
    || sources.find((item) => String(item.display_id) === String(screen.getPrimaryDisplay().id))
    || sources[0]
  const image = target?.thumbnail
  if (!image || image.isEmpty()) throw new Error('屏幕截图为空')
  const png = image.toPNG()
  return {
    png,
    width: image.getSize().width,
    height: image.getSize().height,
    displayIndex: index,
    displayId: target.display_id || String(display.id),
    displayCount: displays.length
  }
}

// ---------- 截图 / 贴图 / 文字提取 ----------
function formatHotkeyLabel(accelerator) {
  return String(accelerator || '').replace(/CommandOrControl/g, 'Ctrl').replace(/Control/g, 'Ctrl')
}

function getScreenshotHotkeys() {
  return {
    region: String(settings.screenshotRegionHotkey || '').trim() || SCREENSHOT_REGION_HOTKEY,
    copy: String(settings.screenshotCopyHotkey || '').trim() || SCREENSHOT_COPY_HOTKEY,
    pin: String(settings.screenshotPinHotkey || '').trim() || SCREENSHOT_PIN_HOTKEY
  }
}

function captureDelay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseImageDataUrl(dataUrl) {
  const value = String(dataUrl || '')
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(value)
  if (!match) throw new Error('图片数据格式不正确')
  const buffer = Buffer.from(match[1], 'base64')
  if (!buffer.length) throw new Error('图片数据为空')
  return buffer
}

function writeImageBufferToClipboard(buffer) {
  const image = nativeImage.createFromBuffer(buffer)
  if (image.isEmpty()) throw new Error('图片内容无法识别')
  clipboard.writeImage(image)
  return image.getSize()
}

async function hideMainForCapture() {
  if (!mainWindow || mainWindow.isDestroyed()) return false
  if (!mainWindow.isVisible() || mainWindow.isMinimized()) return false
  // 先立即设为完全透明，再隐藏窗口；避免 Windows 隐藏动画期间截到半透明工具箱
  try {
    mainWindow.setOpacity(0)
  } catch {
    // 忽略
  }
  mainWindow.hide()
  // 等待一帧以上的桌面合成刷新，确保窗口内容完全从屏幕移除
  await captureDelay(70)
  return true
}

function restoreMainAfterCapture(shouldRestore) {
  if (!shouldRestore || isQuitting) return
  if (!mainWindow || mainWindow.isDestroyed()) return
  try {
    mainWindow.setOpacity(1)
  } catch {
    // 忽略
  }
  mainWindow.show()
  mainWindow.focus()
}

function buildCaptureSessionDto(session) {
  if (!session) return null
  return {
    id: session.id,
    dataUrl: session.dataUrl,
    imageWidth: session.imageWidth,
    imageHeight: session.imageHeight,
    displayBounds: session.displayBounds,
    scaleFactor: session.scaleFactor,
    autoCopy: Boolean(session.autoCopy),
    autoPin: Boolean(session.autoPin),
    autoAction: session.autoAction || (session.autoCopy ? 'copy' : '')
  }
}

function createCaptureOverlayWindow(bounds) {
  const win = new BrowserWindow({
    x: bounds?.x,
    y: bounds?.y,
    width: bounds?.width || 640,
    height: bounds?.height || 360,
    frame: false,
    transparent: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    show: false,
    backgroundColor: '#000000',
    title: '区域截图',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false
    }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.on('closed', () => {
    if (capturePrewarmWindow === win) {
      capturePrewarmWindow = null
      capturePrewarmPromise = null
    }
    if (captureWindow !== win) return
    captureWindow = null
    const session = captureSession
    captureSession = null
    captureBusy = false
    restoreMainAfterCapture(Boolean(session?.restoreMain))
    if (session?.resolveComplete && !session.completed) {
      session.completed = true
      session.resolveComplete({ ok: false, canceled: true, error: '已取消截图' })
    }
  })
  return win
}

function prewarmCaptureOverlay() {
  if (isQuitting) return
  if (captureWindow) return
  if (capturePrewarmWindow && !capturePrewarmWindow.isDestroyed()) return
  try {
    const win = createCaptureOverlayWindow(null)
    capturePrewarmWindow = win
    capturePrewarmPromise = win.loadFile(path.join(__dirname, 'capture.html'))
      .then(() => true)
      .catch(() => {
        if (capturePrewarmWindow === win) {
          capturePrewarmWindow = null
          capturePrewarmPromise = null
        }
        try {
          win.destroy()
        } catch {
          // 忽略
        }
        return false
      })
  } catch {
    capturePrewarmWindow = null
    capturePrewarmPromise = null
  }
}

function waitCaptureReady(win, sessionId, timeout = 900) {
  return new Promise((resolve) => {
    if (pendingCaptureReady) {
      clearTimeout(pendingCaptureReady.timer)
      pendingCaptureReady.resolve(false)
      pendingCaptureReady = null
    }
    const timer = setTimeout(() => {
      if (pendingCaptureReady && pendingCaptureReady.sessionId === sessionId) {
        pendingCaptureReady = null
        resolve(false)
      }
    }, timeout)
    pendingCaptureReady = { win, sessionId, resolve, timer }
  })
}

function handleCaptureReady(event, payload = {}) {
  const win = captureWindow
  if (!win || win.isDestroyed() || event.sender !== win.webContents) return
  const sessionId = String(payload?.id || captureSession?.id || '')
  if (!captureSession || !sessionId || sessionId !== captureSession.id) return
  if (!pendingCaptureReady || pendingCaptureReady.sessionId !== sessionId) return
  const pending = pendingCaptureReady
  pendingCaptureReady = null
  clearTimeout(pending.timer)
  pending.resolve(true)
}

async function startRegionCapture(options = {}) {
  const autoAction = options && options.autoPin ? 'pin' : options && options.autoCopy ? 'copy' : ''
  const autoCopy = autoAction === 'copy'
  if (captureWindow && !captureWindow.isDestroyed()) {
    captureWindow.show()
    captureWindow.focus()
    return autoAction ? { ok: false, error: '截图已在进行中' } : { ok: true, alreadyActive: true }
  }
  if (captureBusy) return { ok: false, error: '截图正在进行中' }
  captureBusy = true
  let restoreMain = false
  let resolveComplete = null
  const completion = autoAction ? new Promise((resolve) => { resolveComplete = resolve }) : null
  let win = null
  try {
    const cursor = screen.getCursorScreenPoint()
    const display = screen.getDisplayNearestPoint(cursor) || screen.getPrimaryDisplay()
    const displays = screen.getAllDisplays()
    let index = displays.findIndex((item) => String(item.id) === String(display.id))
    if (index < 0) index = 0
    // 提前开始获取截图，同时隐藏主窗口
    restoreMain = await hideMainForCapture()
    const shot = await captureScreen(index)
    const bounds = {
      x: Math.round(display.bounds.x),
      y: Math.round(display.bounds.y),
      width: Math.round(display.bounds.width),
      height: Math.round(display.bounds.height)
    }
    captureSession = {
      id: `capture-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      dataUrl: `data:image/png;base64,${shot.png.toString('base64')}`,
      imageWidth: shot.width,
      imageHeight: shot.height,
      displayBounds: bounds,
      scaleFactor: display.scaleFactor || 1,
      restoreMain,
      autoCopy,
      autoPin: autoAction === 'pin',
      autoAction,
      resolveComplete,
      completed: false
    }
    const sessionId = captureSession.id
    let reused = false
    if (capturePrewarmWindow && !capturePrewarmWindow.isDestroyed()) {
      win = capturePrewarmWindow
      capturePrewarmWindow = null
      capturePrewarmPromise = null
      reused = true
      win.setBounds(bounds)
    } else {
      win = createCaptureOverlayWindow(bounds)
      win.setBounds(bounds)
    }
    captureWindow = win
    try {
      win.setTitle(autoAction === 'pin' ? '一键贴图' : autoCopy ? '截图并复制' : '区域截图')
    } catch {
      // 忽略
    }
    const readyPromise = waitCaptureReady(win, sessionId, reused ? 900 : 1800)
    if (reused) {
      win.webContents.send('capture:session', buildCaptureSessionDto(captureSession))
    } else {
      await win.loadFile(path.join(__dirname, 'capture.html'))
    }
    await readyPromise
    if (win.isDestroyed() || captureWindow !== win || captureSession?.id !== sessionId) {
      return { ok: false, canceled: true, error: '已取消截图' }
    }
    win.setBounds(bounds)
    win.setAlwaysOnTop(true, 'screen-saver')
    win.show()
    win.focus()
    win.moveTop()
    if (autoAction) return await completion
    return { ok: true }
  } catch (error) {
    captureBusy = false
    if (pendingCaptureReady) {
      clearTimeout(pendingCaptureReady.timer)
      pendingCaptureReady.resolve(false)
      pendingCaptureReady = null
    }
    const activeWin = captureWindow || win
    captureWindow = null
    const session = captureSession
    captureSession = null
    if (activeWin && !activeWin.isDestroyed()) {
      try {
        activeWin.destroy()
      } catch {
        // 忽略
      }
    }
    restoreMainAfterCapture(Boolean(session?.restoreMain ?? restoreMain))
    const result = { ok: false, error: error?.message || '启动截图失败' }
    if (resolveComplete) resolveComplete(result)
    return result
  }
}

async function quickCaptureCopy() {
  return startRegionCapture({ autoCopy: true })
}

async function quickCapturePin() {
  return startRegionCapture({ autoPin: true })
}

function normalizeOcrText(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1')
        .replace(/([\u3400-\u9fff])\s+(?=[，。！？、；：,.!?;:（）()《》【】“”‘’])/g, '$1')
        .replace(/([，。！？、；：,.!?;:（）()《》【】“”‘’])\s+(?=[\u3400-\u9fff])/g, '$1')
        .replace(/([，。！？、；：])\s+(?=[A-Za-z0-9])/g, '$1')
        .replace(/[ \t]{2,}/g, ' ')
        .trim()
    )
    .join('\n')
    .trim()
}

function getOcrScriptPath() {
  const unpacked = app.isPackaged
    ? path.join(process.resourcesPath, 'app.asar.unpacked', 'electron', 'ocr.ps1')
    : ''
  if (unpacked && fs.existsSync(unpacked)) return unpacked
  const local = path.join(__dirname, 'ocr.ps1')
  if (fs.existsSync(local)) return local
  return unpacked || local
}

async function recognizeImageText(dataUrl) {
  const sourceBuffer = parseImageDataUrl(dataUrl)
  let image = nativeImage.createFromBuffer(sourceBuffer)
  if (image.isEmpty()) throw new Error('图片内容无法识别')
  const size = image.getSize()
  const maxSide = Math.max(size.width, size.height)
  const maxDimension = 2400
  let targetWidth = size.width
  let targetHeight = size.height
  if (maxSide > maxDimension) {
    const scale = maxDimension / maxSide
    targetWidth = Math.max(1, Math.floor(size.width * scale))
    targetHeight = Math.max(1, Math.floor(size.height * scale))
  } else if (maxSide < 700) {
    // 小区域放大后再识别，提升中文小字识别率
    const factor = Math.min(3, 700 / Math.max(1, maxSide))
    targetWidth = Math.max(1, Math.round(size.width * factor))
    targetHeight = Math.max(1, Math.round(size.height * factor))
  }
  if (targetWidth !== size.width || targetHeight !== size.height) {
    image = image.resize({ width: targetWidth, height: targetHeight, quality: 'best' })
  }
  const scriptPath = getOcrScriptPath()
  if (!fs.existsSync(scriptPath)) throw new Error('文字识别脚本缺失')
  const tempBase = path.join(
    os.tmpdir(),
    `toas-ocr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
  )
  const imagePath = `${tempBase}.png`
  const outputPath = `${tempBase}.txt`
  fs.writeFileSync(imagePath, image.toPNG())
  try {
    const result = await new Promise((resolve) => {
      execFile(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          scriptPath,
          '-ImagePath',
          imagePath,
          '-OutputPath',
          outputPath
        ],
        { timeout: 30000, windowsHide: true, encoding: 'buffer' },
        (error, stdout, stderr) => {
          resolve({
            error,
            stderr: stderr ? decodeConsoleBuffer(stderr).trim() : ''
          })
        }
      )
    })
    let text = ''
    try {
      if (fs.existsSync(outputPath)) text = fs.readFileSync(outputPath, 'utf8').trim()
    } catch {
      text = ''
    }
    if (result.error) {
      if (text) {
        if (/No OCR language/i.test(text)) throw new Error('系统未安装可用的 OCR 语言包')
        throw new Error(text)
      }
      if (result.error.code === 'ENOENT') throw new Error('未找到 PowerShell，无法使用系统 OCR')
      if (result.error.killed) throw new Error('文字识别超时，请尝试缩小截图区域')
      throw new Error(result.stderr || result.error.message || '文字识别失败')
    }
    return { ok: true, text: normalizeOcrText(text) }
  } finally {
    try {
      fs.unlinkSync(imagePath)
    } catch {
      // 临时文件清理失败时忽略
    }
    try {
      fs.unlinkSync(outputPath)
    } catch {
      // 临时文件清理失败时忽略
    }
  }
}

function showOcrResultWindow(text, source = '截图') {
  ocrResultPayload = {
    text: String(text || ''),
    source: String(source || '截图'),
    createdAt: Date.now()
  }
  if (ocrResultWindow && !ocrResultWindow.isDestroyed()) {
    if (!ocrResultWindow.webContents.isDestroyed()) {
      ocrResultWindow.webContents.send('ocr-result:updated', ocrResultPayload)
    }
    if (ocrResultWindow.isMinimized()) ocrResultWindow.restore()
    ocrResultWindow.show()
    ocrResultWindow.focus()
    return { ok: true }
  }
  ocrResultWindow = new BrowserWindow({
    icon: fs.existsSync(APP_ICON) ? APP_ICON : undefined,
    width: 580,
    height: 440,
    minWidth: 380,
    minHeight: 260,
    title: '文字提取 - ToAS工具箱',
    autoHideMenuBar: true,
    backgroundColor: '#f5f6f8',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  ocrResultWindow.setMenuBarVisibility(false)
  ocrResultWindow.once('ready-to-show', () => {
    if (!ocrResultWindow || ocrResultWindow.isDestroyed()) return
    ocrResultWindow.show()
    ocrResultWindow.focus()
  })
  ocrResultWindow.on('closed', () => {
    ocrResultWindow = null
  })
  ocrResultWindow.loadFile(path.join(__dirname, 'ocr.html'))
  return { ok: true }
}

function createPinWindow(payload = {}) {
  if (!captureSession) return { ok: false, error: '截图会话已结束' }
  try {
    const dataUrl = String(payload.dataUrl || '')
    parseImageDataUrl(dataUrl)
    const bounds = captureSession.displayBounds
    const width = Math.max(20, Math.round(Number(payload.width) || 0))
    const height = Math.max(20, Math.round(Number(payload.height) || 0))
    const x = bounds.x + Math.round(Number(payload.x) || 0)
    const y = bounds.y + Math.round(Number(payload.y) || 0)
    const id = `pin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    pinImages.set(id, {
      dataUrl,
      aspectRatio: width / height,
      x,
      y,
      width,
      height
    })
    const win = new BrowserWindow({
      x,
      y,
      width,
      height,
      minWidth: Math.min(width, 40),
      minHeight: Math.min(height, 40),
      frame: false,
      transparent: false,
      backgroundColor: '#111827',
      // 禁止用户手动拖动边框缩放，统一通过鼠标滚轮程序化调整大小
      resizable: false,
      movable: true,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: true,
      show: false,
      title: 'ToAS 贴图',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false
      }
    })
    pinWindows.set(id, win)
    win.setAlwaysOnTop(true, 'floating')
    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return
      win.show()
      win.focus()
    })
    win.on('closed', () => {
      pinWindows.delete(id)
      pinImages.delete(id)
    })
    win.loadFile(path.join(__dirname, 'pin.html'), { query: { id } })
    return { ok: true, id }
  } catch (error) {
    return { ok: false, error: error?.message || '贴图失败' }
  }
}

function buildDefaultScreenshotName(prefix = 'toas-screenshot') {
  const now = new Date()
  const p = (value) => String(value).padStart(2, '0')
  return `${prefix}-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}.png`
}

async function saveImageWithDialog(parent, payload = {}) {
  const dataUrl = typeof payload === 'string' ? payload : payload.dataUrl
  const buffer = parseImageDataUrl(dataUrl)
  const suggested = typeof payload === 'object' && payload.suggestedName
    ? path.basename(String(payload.suggestedName))
    : ''
  const defaultName = suggested || buildDefaultScreenshotName()
  let defaultDir = ''
  try {
    defaultDir = app.getPath('pictures')
  } catch {
    defaultDir = app.getPath('downloads')
  }
  const options = {
    title: '保存截图',
    defaultPath: path.join(defaultDir, defaultName),
    filters: [{ name: 'PNG 图片', extensions: ['png'] }]
  }
  const lowerOverlay = Boolean(parent && parent === captureWindow && !parent.isDestroyed())
  if (lowerOverlay) parent.setAlwaysOnTop(false)
  let result
  try {
    result = parent && !parent.isDestroyed()
      ? await dialog.showSaveDialog(parent, options)
      : await dialog.showSaveDialog(options)
  } finally {
    if (lowerOverlay && !parent.isDestroyed()) {
      parent.setAlwaysOnTop(true, 'screen-saver')
      parent.focus()
    }
  }
  if (result.canceled || !result.filePath) return { ok: false, canceled: true }
  let filePath = result.filePath
  if (!/\.png$/i.test(filePath)) filePath += '.png'
  try {
    fs.writeFileSync(filePath, buffer)
    return { ok: true, path: filePath }
  } catch (error) {
    return { ok: false, error: error?.message || '保存失败' }
  }
}

async function buildData() {
  const page = await getPageState()
  return {
    ...statusCache,
    view: page ? page.view : null,
    fullscreen: mainWindow ? mainWindow.isFullScreen() : false,
    window: mainWindow
      ? {
          width: mainWindow.getBounds().width,
          height: mainWindow.getBounds().height,
          maximized: mainWindow.isMaximized()
        }
      : null,
    page,
    api: {
      baseUrl: `http://127.0.0.1:${API_PORT}`,
      endpoints: API_ENDPOINTS
    }
  }
}

function sendJson(res, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload))
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  })
  res.end(body)
}

function stopApiServer() {
  return new Promise((resolve) => {
    const server = apiServer
    if (!server) {
      resolve()
      return
    }
    apiServer = null
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }
    try {
      server.close(finish)
    } catch {
      finish()
    }
    try {
      server.closeAllConnections?.()
    } catch {
      // 忽略关闭异常
    }
    setTimeout(finish, 800)
  })
}

function startApiServer() {
  if (apiServer || settings.localApiEnabled === false) return Promise.resolve(Boolean(apiServer))
  return new Promise((resolve) => {
    let settled = false
    const finish = (ok) => {
      if (settled) return
      settled = true
      resolve(ok)
    }
    const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    if (req.method !== 'GET') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' })
      return
    }

    const url = new URL(req.url, `http://127.0.0.1:${API_PORT}`)

    try {
      if (url.pathname === '/health') {
        sendJson(res, 200, { ok: true, time: new Date().toISOString() })
        return
      }

      if (url.pathname === '/data') {
        sendJson(res, 200, await buildData())
        return
      }

      if (url.pathname === '/time') {
        sendJson(res, 200, buildTimePayload())
        return
      }

      if (url.pathname === '/device') {
        sendJson(res, 200, buildDevicePayload())
        return
      }

      if (url.pathname === '/service') {
        const page = await getPageState()
        const includeWindowsServices = url.searchParams.get('winservices') === '1'
        sendJson(res, 200, await buildServicePayload(page, includeWindowsServices))
        return
      }

      if (url.pathname === '/all') {
        const page = await getPageState()
        sendJson(res, 200, {
          ok: true,
          time: buildTimePayload(),
          device: buildDevicePayload(),
          service: await buildServicePayload(page, url.searchParams.get('winservices') === '1')
        })
        return
      }

      if (url.pathname === '/screen') {
        const rawDisplay = Number(url.searchParams.get('display') || 0)
        const displayIndex = Number.isInteger(rawDisplay) && rawDisplay >= 0 ? rawDisplay : 0
        const shot = await captureScreen(displayIndex)
        if (url.searchParams.get('format') === 'json' || url.searchParams.get('base64') === '1') {
          sendJson(res, 200, {
            ok: true,
            timestamp: Date.now(),
            iso: new Date().toISOString(),
            mimeType: 'image/png',
            width: shot.width,
            height: shot.height,
            displayIndex: shot.displayIndex,
            displayId: shot.displayId,
            displayCount: shot.displayCount,
            imageBase64: shot.png.toString('base64')
          })
          return
        }
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': shot.png.length,
          'Cache-Control': 'no-store'
        })
        res.end(shot.png)
        return
      }

      if (url.pathname === '/snap') {
        if (!mainWindow) {
          sendJson(res, 503, { ok: false, error: '窗口未就绪' })
          return
        }
        const image = await mainWindow.webContents.capturePage()
        const png = image.toPNG()
        res.writeHead(200, {
          'Content-Type': 'image/png',
          'Content-Length': png.length,
          'Cache-Control': 'no-store'
        })
        res.end(png)
        return
      }

      sendJson(res, 404, { ok: false, error: 'Not Found' })
    } catch (error) {
      sendJson(res, 500, { ok: false, error: error.message })
    }
  })

    apiServer = server
    server.on('error', (error) => {
      console.error(`[API] 本地接口启动失败: ${error.message}`)
      if (apiServer === server) apiServer = null
      finish(false)
    })

    server.listen(API_PORT, '127.0.0.1', () => {
      console.log(`[API] 本地接口已启动: http://127.0.0.1:${API_PORT}`)
      finish(true)
    })
  })
}

function getCpuWorkerPath() {
  const workerPath = path.join(__dirname, 'cpu-worker.js')
  // 打包后 worker 文件位于 app.asar.unpacked，需要修正路径
  return app.isPackaged ? workerPath.replace('app.asar', 'app.asar.unpacked') : workerPath
}

function runCpuWorker(durationMs, seed) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(getCpuWorkerPath(), {
      workerData: { durationMs, seed }
    })
    let settled = false
    const finish = (handler, value) => {
      if (settled) return
      settled = true
      handler(value)
    }

    worker.once('message', (data) => finish(resolve, data))
    worker.once('error', (error) => finish(reject, error))
    worker.once('exit', (code) => {
      if (code !== 0) finish(reject, new Error(`工作线程异常退出（${code}）`))
    })
  })
}

async function measureWorkers(count, baseSeed) {
  const results = await Promise.all(
    Array.from({ length: count }, (_, index) =>
      runCpuWorker(BENCHMARK_DURATION_MS, (baseSeed + index * 2654435761) >>> 0)
    )
  )
  const ops = results.reduce((sum, item) => sum + item.ops, 0)
  const durationMs = Math.max(...results.map((item) => item.durationMs))
  return {
    ops,
    durationMs,
    workers: count,
    opsPerSecond: durationMs > 0 ? Math.round(ops / (durationMs / 1000)) : 0
  }
}

async function runCpuBenchmark() {
  if (benchmarkRunning) throw new Error('测试正在进行中')
  benchmarkRunning = true
  const startedAt = Date.now()

  try {
    const cores = Math.max(1, os.cpus().length)
    const workerCount = Math.min(cores, BENCHMARK_MAX_WORKERS)
    const single = await measureWorkers(1, 0x9e3779b9)
    const multi = await measureWorkers(workerCount, 0x85ebca6b)

    return {
      cpuModel: os.cpus()[0] ? os.cpus()[0].model.trim() : '',
      cores,
      durationMs: BENCHMARK_DURATION_MS,
      single,
      multi,
      totalElapsedMs: Date.now() - startedAt
    }
  } finally {
    benchmarkRunning = false
  }
}

// 应用图标（开发环境直接引用 build 目录；打包后使用 exe 内嵌图标）
const APP_ICON = path.join(__dirname, '..', 'build', 'icon.png')

// ---------- 启动项与服务管理 ----------
function psQuote(text) {
  return String(text ?? '').replace(/'/g, "''")
}

function registryPathFromLocation(location) {
  const loc = String(location || '').trim()
  if (/^HKLM\\/i.test(loc)) return `Registry::HKEY_LOCAL_MACHINE\\${loc.slice(5)}`
  if (/^HKCU\\/i.test(loc)) return `Registry::HKEY_CURRENT_USER\\${loc.slice(5)}`
  if (/^HKU\\/i.test(loc)) return `Registry::HKEY_USERS\\${loc.slice(4)}`
  if (/^HKEY_/i.test(loc)) return `Registry::${loc}`
  return ''
}

function isStartupFolderLocation(location) {
  const loc = String(location || '').trim().toLowerCase()
  return loc === 'startup' || loc === 'common startup' || loc === 'common start menu' || loc.includes('start menu\\programs\\startup') || loc.includes('start menu/programs/startup')
}

function startupFolderDirs(user, location) {
  const commonDir = path.join(
    process.env.ProgramData || 'C:\\ProgramData',
    'Microsoft',
    'Windows',
    'Start Menu',
    'Programs',
    'Startup'
  )
  const loc = String(location || '').trim().toLowerCase()
  if (loc.includes('common')) return [commonDir]
  const userName = String(user || '').split('\\').pop()
  const currentUser = String(os.userInfo().username || '')
  const userDir =
    userName && currentUser && userName.toLowerCase() !== currentUser.toLowerCase()
      ? path.join('C:\\Users', userName, 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup')
      : path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup')
  return [userDir, commonDir]
}

// 启动文件夹的 WMI Command 通常只有快捷方式文件名，需要到启动文件夹中定位真实路径
function findStartupShortcut(item = {}) {
  let command = String(item.command || '').trim()
  if (command.startsWith('"')) {
    const end = command.indexOf('"', 1)
    if (end > 0) command = command.slice(1, end)
  }
  if (/^[A-Za-z]:[\\/].*\.lnk$/i.test(command) && fs.existsSync(command)) return command
  const fileName = path.basename(command)
  const targetName = String(item.name || '').trim().toLowerCase()
  for (const dir of startupFolderDirs(item.user, item.location)) {
    if (!dir || !fs.existsSync(dir)) continue
    try {
      const entries = fs.readdirSync(dir).map((file) => ({ file, lower: file.toLowerCase() }))
      if (/\.lnk$/i.test(fileName)) {
        const exact = entries.find((entry) => entry.lower === fileName.toLowerCase())
        if (exact) return path.join(dir, exact.file)
      }
      if (targetName) {
        for (const candidate of [`${targetName}.lnk`, targetName]) {
          const match = entries.find((entry) => entry.lower === candidate)
          if (match) return path.join(dir, match.file)
        }
      }
    } catch {
      // 读取目录失败时继续尝试下一个启动文件夹
    }
  }
  return ''
}

function isSelfStartupItem(item = {}) {
  const itemName = String(item.name || '').trim().toLowerCase()
  if (itemName === 'toas.cn.toolkit' || itemName === 'toas工具箱') return true
  let command = String(item.command || '').trim()
  if (command.startsWith('"')) {
    const end = command.indexOf('"', 1)
    if (end > 0) command = command.slice(1, end)
  }
  const normalizedCommand = command.replace(/\//g, '\\').toLowerCase()
  const execPath = String(process.execPath || '').replace(/\//g, '\\').toLowerCase()
  return Boolean(execPath) && (normalizedCommand === execPath || normalizedCommand.startsWith(`${execPath} `))
}

async function removeRegistryStartupValue(regPath, name) {
  // 系统服务账户（Local Service / Network Service）的配置单元受系统保护，管理员也无法写入
  if (/^Registry::HKEY_USERS\\S-1-5-(19|20)\\/i.test(regPath)) {
    return { ok: false, error: '系统账户（Local Service / Network Service）的启动项受 Windows 保护，无法移除' }
  }
  const script = `$ErrorActionPreference='Stop'; Remove-ItemProperty -LiteralPath '${psQuote(regPath)}' -Name '${psQuote(name)}'`
  const direct = await runPowerShellCapture(script, 10000)
  if (direct.code === 0) return { ok: true }
  const directError = direct.error || direct.output || '移除失败'
  // 属性或路径不存在属于真实错误，无需提权
  if (/不存在|找不到|cannot find|does not exist|not found/i.test(directError)) {
    return { ok: false, error: directError }
  }
  // 其余失败（含中文“不允许所请求的注册表访问权”、拒绝访问等）统一尝试管理员权限重试
  const encoded = Buffer.from(script, 'utf16le').toString('base64')
  const elevateScript = `$ErrorActionPreference='Stop'; $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList @('-NoProfile','-NonInteractive','-EncodedCommand','${encoded}'); exit $p.ExitCode`
  const elevated = await runPowerShellCapture(elevateScript, 60000)
  if (elevated.code === 0) return { ok: true }
  const detail = elevated.error || elevated.output || ''
  if (/cancel|取消|拒绝用户/i.test(detail)) return { ok: false, error: '已取消管理员权限请求' }
  const finalText = detail || directError
  if (/denied|not allowed|unauthorized|拒绝|权限|无权|不允许|访问权/i.test(finalText)) {
    return { ok: false, error: '移除失败：权限不足（该启动项可能受系统保护）' }
  }
  return { ok: false, error: finalText || '移除失败，可能需要管理员权限' }
}

async function listStartupItems() {
  try {
    const output = await runPowerShell(
      "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-CimInstance Win32_StartupCommand | ForEach-Object { $_.Name + '|' + $_.Command + '|' + $_.Location + '|' + $_.User }",
      15000
    )
    return output
      .split(/\r?\n/)
      .map((line) => line.replace(/^\uFEFF/, '').trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split('|')
        const name = parts[0] || ''
        const user = parts.pop() || ''
        const location = parts.pop() || ''
        const command = parts.slice(1).join('|').trim()
        const registryPath = registryPathFromLocation(location)
        const folderItem = !registryPath && (isStartupFolderLocation(location) || /\.lnk$/i.test(command))
        const shortcutPath = folderItem ? findStartupShortcut({ name, command, location, user }) : ''
        const canRemove = Boolean(registryPath || shortcutPath || folderItem)
        return { name, command, location, user, canRemove }
      })
      .filter((item) => item.name)
  } catch (error) {
    return { error: error?.message || '读取启动项失败' }
  }
}

function runScCommand(args, actionLabel) {
  return new Promise((resolve) => {
    execFile(
      'sc.exe',
      args,
      { windowsHide: true, timeout: 15000, encoding: 'buffer' },
      (error, stdout, stderr) => {
        const output = (decodeConsoleBuffer(stdout) || decodeConsoleBuffer(stderr)).trim()
        if (error) {
          resolve({ ok: false, error: output || error.message || `${actionLabel}失败` })
          return
        }
        resolve({ ok: true, output })
      }
    )
  })
}

async function listServices() {
  try {
    const output = await runPowerShell(
      "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-CimInstance Win32_Service | Sort-Object State,Name | ForEach-Object { $_.Name + '|' + $_.DisplayName + '|' + $_.State + '|' + $_.StartMode + '|' + $_.ProcessId }",
      15000
    )
    return output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [name, displayName, state, startMode, pid] = line.split('|')
        return { name: name || '', displayName: displayName || '', state: state || '', startMode: startMode || '', pid: Number(pid) || 0 }
      })
      .filter((item) => item.name)
  } catch (error) {
    return { error: error?.message || '读取服务列表失败' }
  }
}

async function serviceAction(name, action) {
  const serviceName = String(name || '').trim()
  if (!/^[A-Za-z0-9_.\-]+$/.test(serviceName)) return { ok: false, error: '服务名称不正确' }
  if (action === 'start') return runScCommand(['start', serviceName], '启动服务')
  if (action === 'stop') return runScCommand(['stop', serviceName], '停止服务')
  if (action === 'restart') {
    await runScCommand(['stop', serviceName], '停止服务')
    await new Promise((resolve) => setTimeout(resolve, 800))
    return runScCommand(['start', serviceName], '启动服务')
  }
  if (action === 'auto') return runScCommand(['config', serviceName, 'start=', 'auto'], '设置自动启动')
  if (action === 'disabled') return runScCommand(['config', serviceName, 'start=', 'disabled'], '禁用服务')
  return { ok: false, error: '不支持的操作' }
}

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  startupHidden = false
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function navigateMain(route) {
  showMainWindow()
  mainWindow?.webContents.send('app:navigate', route)
}

function toggleMiniWindow(force) {
  const nextOpen = force === undefined ? !settings.miniWidgetOpen : Boolean(force)
  settings = { ...settings, miniWidgetOpen: nextOpen }
  saveSettingsFile()
  ensureMiniWindow()
  if (!miniWindow || miniWindow.isDestroyed()) return nextOpen
  if (nextOpen) {
    miniWindow.showInactive()
    miniWindow.setAlwaysOnTop(true, 'floating')
  } else {
    miniWindow.hide()
  }
  refreshTrayMenu()
  return nextOpen
}

function ensureMiniWindow() {
  if (miniWindow && !miniWindow.isDestroyed()) return miniWindow
  miniWindow = new BrowserWindow({
    icon: fs.existsSync(APP_ICON) ? APP_ICON : undefined,
    width: 340,
    height: 156,
    minWidth: 300,
    minHeight: 130,
    frame: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    skipTaskbar: true,
    show: false,
    alwaysOnTop: true,
    backgroundColor: '#111a24',
    title: 'ToAS 悬浮窗',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  miniWindow.setAlwaysOnTop(true, 'floating')
  if (app.isPackaged) {
    miniWindow.loadFile(path.join(__dirname, '../dist/index.html'), { hash: '/mini' })
  } else {
    miniWindow.loadURL('http://127.0.0.1:5173/#/mini')
  }
  miniWindow.once('ready-to-show', () => {
    if (settings.miniWidgetOpen && miniWindow && !miniWindow.isDestroyed()) miniWindow.showInactive()
  })
  miniWindow.on('close', (event) => {
    if (isQuitting) return
    event.preventDefault()
    toggleMiniWindow(false)
  })
  miniWindow.on('closed', () => {
    miniWindow = null
  })
  return miniWindow
}

function refreshTrayMenu() {
  if (!tray) return
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '显示主界面', click: () => showMainWindow() },
      {
        label: '桌面迷你悬浮窗',
        type: 'checkbox',
        checked: Boolean(settings.miniWidgetOpen),
        click: (item) => toggleMiniWindow(Boolean(item.checked))
      },
      { label: '进入全屏 IOnly', click: () => navigateMain('/ionly-fullscreen') },
      { type: 'separator' },
      {
        label: '退出 ToAS工具箱',
        click: () => {
          isQuitting = true
          app.quit()
        }
      }
    ])
  )
}

function createTray() {
  if (tray) return
  try {
    let icon = nativeImage.createFromPath(APP_ICON)
    if (icon.isEmpty()) icon = nativeImage.createEmpty()
    else icon = icon.resize({ width: 16, height: 16 })
    tray = new Tray(icon)
    tray.setToolTip('ToAS工具箱')
    tray.on('click', () => showMainWindow())
    tray.on('double-click', () => showMainWindow())
    refreshTrayMenu()
  } catch (error) {
    tray = null
    console.error(`[Tray] 创建托盘失败: ${error.message}`)
  }
}

function registerGlobalShortcuts() {
  globalShortcut.unregisterAll()
  hotkeyRegistered = false
  hotkeyError = ''
  captureShortcutStatus = { region: false, copy: false, pin: false }
  pageHotkeyStatus = {}
  if (hotkeysSuspended) return
  if (settings.commandPanelEnabled) {
    const accelerator = String(settings.commandPanelHotkey || '').trim() || 'CommandOrControl+Shift+Space'
    try {
      const ok = globalShortcut.register(accelerator, () => {
        showMainWindow()
        mainWindow?.webContents.send('command-panel:open')
      })
      hotkeyRegistered = Boolean(ok)
      if (!ok) hotkeyError = `快捷键 ${accelerator} 已被占用`
    } catch (error) {
      hotkeyError = error.message || '快捷键注册失败'
    }
  }
  if (settings.screenshotHotkeysEnabled !== false) {
    const { region, copy, pin } = getScreenshotHotkeys()
    try {
      captureShortcutStatus.region = globalShortcut.register(region, () => {
        startRegionCapture().then((result) => {
          if (result && !result.ok && !result.canceled) {
            showSystemNotification('截图失败', result.error || '无法开始截图')
          }
        })
      })
    } catch {
      captureShortcutStatus.region = false
    }
    try {
      captureShortcutStatus.copy = globalShortcut.register(copy, () => {
        quickCaptureCopy().then((result) => {
          if (result && !result.ok && !result.canceled) {
            showSystemNotification('截图失败', result.error || '无法截图')
          }
        })
      })
    } catch {
      captureShortcutStatus.copy = false
    }
    try {
      captureShortcutStatus.pin = globalShortcut.register(pin, () => {
        quickCapturePin().then((result) => {
          if (result && !result.ok && !result.canceled) {
            showSystemNotification('贴图失败', result.error || '无法贴图')
          }
        })
      })
    } catch {
      captureShortcutStatus.pin = false
    }
  }
  const pageHotkeys = settings.pageHotkeys && typeof settings.pageHotkeys === 'object' ? settings.pageHotkeys : {}
  for (const [route, value] of Object.entries(pageHotkeys)) {
    const accelerator = String(value || '').trim()
    if (!accelerator) continue
    let ok = false
    try {
      ok = globalShortcut.register(accelerator, () => {
        navigateMain(route)
      })
    } catch {
      ok = false
    }
    pageHotkeyStatus[route] = Boolean(ok)
  }
}

// ---------- 笔记 / 命令片段 / 剪贴板 ----------
function readSimpleList(fileName, section) {
  const data = readStoreFile(fileName)
  return Array.isArray(data[section]) ? data[section] : []
}

function writeSimpleList(fileName, section, list) {
  return writeFileAtomic(getDataFilePath(fileName), serializeStoreSection(section, list))
}

function loadNotes() {
  return readSimpleList(NOTES_FILE_NAME, 'notes')
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      id: String(item.id || `note-${Date.now().toString(36)}`),
      title: String(item.title || ''),
      content: String(item.content || ''),
      updatedAt: Number(item.updatedAt) || Date.now()
    }))
    .slice(0, NOTES_LIMIT)
}

function loadSnippets() {
  return readSimpleList(SNIPPETS_FILE_NAME, 'snippets')
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      id: String(item.id || `snip-${Date.now().toString(36)}`),
      name: String(item.name || ''),
      command: String(item.command || '')
    }))
    .filter((item) => item.command.trim())
    .slice(0, 100)
}

let clipboardHistory = []
let lastClipboardText = ''
function loadClipboardHistory() {
  clipboardHistory = readSimpleList(CLIPBOARD_FILE_NAME, 'clipboard')
    .filter((item) => item && typeof item.text === 'string' && item.text)
    .map((item) => ({
      id: String(item.id || `clip-${Date.now().toString(36)}`),
      text: item.text,
      at: Number(item.at) || Date.now()
    }))
    .slice(0, CLIPBOARD_LIMIT)
  try {
    lastClipboardText = clipboard.readText() || ''
  } catch {
    lastClipboardText = ''
  }
}

function pushClipboardText(text) {
  const value = String(text || '')
  if (!value.trim() || value.length > 200000) return
  if (clipboardHistory[0]?.text === value) return
  clipboardHistory = [
    { id: `clip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, text: value, at: Date.now() },
    ...clipboardHistory.filter((item) => item.text !== value)
  ].slice(0, CLIPBOARD_LIMIT)
  writeSimpleList(CLIPBOARD_FILE_NAME, 'clipboard', clipboardHistory)
}

function startClipboardWatcher() {
  loadClipboardHistory()
  setInterval(() => {
    try {
      const text = clipboard.readText() || ''
      if (text && text !== lastClipboardText) {
        lastClipboardText = text
        pushClipboardText(text)
      }
    } catch {
      // 剪贴板读取失败时忽略本轮
    }
  }, 1200)
}

// ---------- 实用工具：哈希与文件处理 ----------
function hashText(text) {
  const buffer = Buffer.from(String(text ?? ''), 'utf8')
  return {
    md5: crypto.createHash('md5').update(buffer).digest('hex'),
    sha1: crypto.createHash('sha1').update(buffer).digest('hex'),
    sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
    sha512: crypto.createHash('sha512').update(buffer).digest('hex')
  }
}

function hashFileStream(filePath) {
  return new Promise((resolve, reject) => {
    const md5 = crypto.createHash('md5')
    const sha1 = crypto.createHash('sha1')
    const sha256 = crypto.createHash('sha256')
    const stream = fs.createReadStream(filePath)
    stream.on('data', (chunk) => {
      md5.update(chunk)
      sha1.update(chunk)
      sha256.update(chunk)
    })
    stream.on('error', reject)
    stream.on('end', () => {
      resolve({
        md5: md5.digest('hex'),
        sha1: sha1.digest('hex'),
        sha256: sha256.digest('hex')
      })
    })
  })
}

function isInsideDir(root, target) {
  const rootPath = path.resolve(root)
  const targetPath = path.resolve(target)
  return targetPath === rootPath || targetPath.startsWith(rootPath + path.sep)
}

async function walkFiles(rootDir, limit = 30000) {
  const result = []
  const stack = [path.resolve(rootDir)]
  const skipNames = new Set(['$RECYCLE.BIN', 'System Volume Information', 'node_modules', '.git'])
  while (stack.length && result.length < limit) {
    const dir = stack.pop()
    let entries = []
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (skipNames.has(entry.name)) continue
      const full = path.join(dir, entry.name)
      try {
        if (entry.isDirectory()) {
          stack.push(full)
        } else if (entry.isFile()) {
          const stat = await fs.promises.stat(full)
          if (stat.size > 0) result.push({ path: full, name: entry.name, size: stat.size })
        }
      } catch {
        // 单个文件无法访问时跳过
      }
      if (result.length >= limit) break
    }
  }
  return result
}

async function findDuplicateFiles(rootDir) {
  const files = await walkFiles(rootDir)
  const bySize = new Map()
  for (const file of files) {
    const list = bySize.get(file.size) || []
    list.push(file)
    bySize.set(file.size, list)
  }
  const groups = []
  for (const [size, list] of bySize) {
    if (list.length < 2) continue
    const byHash = new Map()
    for (const file of list) {
      try {
        const hashes = await hashFileStream(file.path)
        const bucket = byHash.get(hashes.sha256) || []
        bucket.push(file)
        byHash.set(hashes.sha256, bucket)
      } catch {
        // 无法读取的文件跳过
      }
    }
    for (const [hash, same] of byHash) {
      if (same.length > 1) groups.push({ size, hash, files: same.map((item) => ({ path: item.path, name: item.name })) })
    }
  }
  groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1))
  return groups
}

async function findEmptyDirs(rootDir) {
  const result = []
  const root = path.resolve(rootDir)
  async function walk(dir) {
    let entries = []
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true })
    } catch {
      return false
    }
    if (!entries.length) return true
    let allRemovable = true
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const full = path.join(dir, entry.name)
        const removable = await walk(full)
        if (removable) result.push(full)
        else allRemovable = false
      } else {
        allRemovable = false
      }
    }
    return allRemovable
  }
  await walk(root)
  return Array.from(new Set(result)).sort((a, b) => b.length - a.length)
}

// ---------- 配置备份与恢复 ----------
function buildBackupPayload() {
  const dataFiles = {}
  const dataDir = getDataDir()
  try {
    for (const name of fs.readdirSync(dataDir)) {
      if (!/\.ryiod$/i.test(name)) continue
      const full = path.join(dataDir, name)
      try {
        if (fs.statSync(full).isFile()) dataFiles[name] = fs.readFileSync(full, 'utf8')
      } catch {
        // 忽略无法读取的文件
      }
    }
  } catch {
    // 数据目录不存在时导出空备份
  }
  const layoutFiles = {}
  const layoutDir = getLayoutDir()
  try {
    for (const name of fs.readdirSync(layoutDir)) {
      if (!/\.iolyt$/i.test(name)) continue
      const full = path.join(layoutDir, name)
      try {
        if (fs.statSync(full).isFile()) layoutFiles[name] = fs.readFileSync(full, 'utf8')
      } catch {
        // 忽略
      }
    }
  } catch {
    // 布局目录不存在时忽略
  }
  return {
    app: 'toas',
    version: getAppVersion(),
    createdAt: new Date().toISOString(),
    dataFiles,
    layoutFiles
  }
}

// ---------- 应用检查更新与自动安装 ----------
const UPDATE_SITE_BASE = String(process.env.TOAS_UPDATE_BASE || 'http://8.148.5.18').replace(/\/+$/, '')
let updateDownloading = false
let updateInstallScheduled = false
let updateQuitTimer = null

function getUpdateDir() {
  return path.join(app.getPath('userData'), 'updates')
}

function getPendingUpdateFile() {
  return path.join(getUpdateDir(), 'pending-update.json')
}

function getUpdateResultFile() {
  return path.join(getUpdateDir(), 'last-install-result.json')
}

function getUpdateLogFile() {
  return path.join(getUpdateDir(), 'update-install.log')
}

function getUpdateJobFile() {
  return path.join(getUpdateDir(), 'update-job.json')
}

function clearUpdateResult() {
  try {
    const file = getUpdateResultFile()
    if (fs.existsSync(file)) fs.unlinkSync(file)
  } catch {
    // 忽略清理异常
  }
}

function writeUpdateResult(result) {
  try {
    fs.mkdirSync(getUpdateDir(), { recursive: true })
    if (!result) {
      clearUpdateResult()
      return
    }
    fs.writeFileSync(
      getUpdateResultFile(),
      JSON.stringify({ ...result, updatedAt: Date.now() }, null, 2),
      'utf8'
    )
  } catch {
    // 忽略结果写入异常
  }
}

function readUpdateResult() {
  try {
    let text = fs.readFileSync(getUpdateResultFile(), 'utf8')
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
    const data = JSON.parse(text)
    if (!data || typeof data !== 'object') return null
    return {
      status: String(data.status || ''),
      version: String(data.version || ''),
      oldVersion: String(data.oldVersion || ''),
      code: String(data.code || ''),
      message: String(data.message || ''),
      installerPath: String(data.installerPath || ''),
      updatedAt: Number(data.updatedAt) || 0
    }
  } catch {
    return null
  }
}

function getAppVersion() {
  const raw = String(app.getVersion() || '').trim()
  // electron-builder 要求 semver 版本号，四段测试版（如 1.2.8.1b）在 package.json 中写作 1.2.8-1b，这里还原展示版本
  const matched = raw.match(/^(\d+\.\d+\.\d+)-(\d+[a-zA-Z].*)$/)
  if (matched) return `${matched[1]}.${matched[2]}`
  return raw
}

function parseAppVersion(value) {
  const matched = String(value || '').trim().match(/^[vV]?(\d+(?:\.\d+)*)(.*)$/)
  if (!matched) return null
  return {
    parts: matched[1].split('.').map((item) => {
      const parsed = Number(item)
      return Number.isFinite(parsed) ? parsed : 0
    }),
    suffix: String(matched[2] || '').trim().toLowerCase()
  }
}

function compareAppVersions(left, right) {
  const a = parseAppVersion(left)
  const b = parseAppVersion(right)
  if (!a || !b) return String(left || '').localeCompare(String(right || ''))
  const length = Math.max(a.parts.length, b.parts.length)
  for (let i = 0; i < length; i += 1) {
    const leftPart = a.parts[i] || 0
    const rightPart = b.parts[i] || 0
    if (leftPart !== rightPart) return leftPart > rightPart ? 1 : -1
  }
  if (!a.suffix && b.suffix) return 1
  if (a.suffix && !b.suffix) return -1
  return a.suffix === b.suffix ? 0 : a.suffix > b.suffix ? 1 : -1
}

function sanitizeUpdateFileName(name) {
  let base = path.basename(String(name || '')).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim()
  if (!base) base = `toas-update-${Date.now()}.exe`
  if (!/\.exe$/i.test(base)) base += '.exe'
  return base
}

function loadPendingUpdateState() {
  const pendingFile = getPendingUpdateFile()
  try {
    if (!fs.existsSync(pendingFile)) return null
    const data = JSON.parse(fs.readFileSync(pendingFile, 'utf8'))
    if (!data || !data.installerPath || !fs.existsSync(data.installerPath)) {
      try {
        fs.unlinkSync(pendingFile)
      } catch {
        // 忽略
      }
      return null
    }
    if (data.version && compareAppVersions(getAppVersion(), data.version) >= 0) {
      try {
        fs.unlinkSync(data.installerPath)
      } catch {
        // 忽略
      }
      try {
        fs.unlinkSync(pendingFile)
      } catch {
        // 忽略
      }
      return null
    }
    return {
      version: String(data.version || ''),
      versionTitle: String(data.versionTitle || ''),
      installerPath: String(data.installerPath),
      fileName: String(data.fileName || path.basename(data.installerPath)),
      size: Number(data.size) || 0,
      sha256: String(data.sha256 || ''),
      downloadedAt: Number(data.downloadedAt) || 0
    }
  } catch {
    return null
  }
}

function sendUpdateProgress(payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return
  try {
    mainWindow.webContents.send('update:progress', payload)
  } catch {
    // 忽略
  }
}

function fetchJsonFromSite(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    let settled = false
    const finishError = (error) => {
      if (settled) return
      settled = true
      reject(error)
    }
    let req = null
    try {
      const client = String(url).startsWith('https:') ? https : http
      req = client.get(
        url,
        {
          timeout: 10000,
          headers: {
            Accept: 'application/json',
            'User-Agent': `ToAS/${getAppVersion()}`
          }
        },
        (res) => {
          const status = Number(res.statusCode) || 0
          if ([301, 302, 303, 307, 308].includes(status)) {
            res.resume()
            const location = res.headers.location
            if (!location || redirects >= 5) {
              finishError(new Error('更新接口重定向异常'))
              return
            }
            fetchJsonFromSite(new URL(location, url).toString(), redirects + 1)
              .then((value) => {
                if (settled) return
                settled = true
                resolve(value)
              })
              .catch(finishError)
            return
          }
          if (status !== 200) {
            res.resume()
            finishError(new Error(`检查更新失败（HTTP ${status}）`))
            return
          }
          const chunks = []
          let size = 0
          res.on('data', (chunk) => {
            size += chunk.length
            if (size > 1024 * 1024) {
              req.destroy(new Error('更新接口响应内容过大'))
              return
            }
            chunks.push(chunk)
          })
          res.on('end', () => {
            if (settled) return
            settled = true
            try {
              resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
            } catch {
              reject(new Error('更新接口返回内容无法解析'))
            }
          })
          res.on('error', finishError)
        }
      )
    } catch (error) {
      finishError(error)
      return
    }
    req.on('timeout', () => req.destroy(new Error('检查更新超时')))
    req.on('error', finishError)
  })
}

async function checkForUpdates() {
  const currentVersion = getAppVersion()
  try {
    const endpoint = `${UPDATE_SITE_BASE}/api/site/checkversion?version=${encodeURIComponent(currentVersion)}`
    const data = await fetchJsonFromSite(endpoint)
    if (!data || typeof data !== 'object' || data.hasUpdate === undefined || !data.latestVersion) {
      throw new Error('更新接口返回数据异常')
    }
    const latestVersion = String(data.latestVersion || data.version || '')
    const hasUpdate = Boolean(data.hasUpdate)
    const downloadUrl = data.downloadUrl
      ? new URL(String(data.downloadUrl), `${UPDATE_SITE_BASE}/`).toString()
      : ''
    if (!hasUpdate && compareAppVersions(currentVersion, latestVersion) >= 0) {
      const stale = loadPendingUpdateState()
      if (stale) {
        try {
          if (stale.installerPath && fs.existsSync(stale.installerPath)) fs.unlinkSync(stale.installerPath)
        } catch {
          // 忽略
        }
        try {
          fs.unlinkSync(getPendingUpdateFile())
        } catch {
          // 忽略
        }
        clearUpdateResult()
      }
    }
    const pending = loadPendingUpdateState()
    const downloaded = Boolean(
      pending &&
      latestVersion &&
      compareAppVersions(pending.version, latestVersion) === 0
    )
    return {
      ok: true,
      currentVersion,
      hasUpdate,
      downloaded,
      latestVersion,
      version: latestVersion,
      versionTitle: String(data.versionTitle || latestVersion),
      releaseDate: String(data.releaseDate || data.date || ''),
      status: String(data.status || ''),
      summary: String(data.summary || ''),
      versionDetails: String(data.versionDetails || ''),
      downloadUrl,
      downloadFileName: String(
        data.downloadFileName ||
        (downloadUrl ? path.basename(new URL(downloadUrl).pathname) : '')
      ),
      fileSize: String(data.fileSize || ''),
      sha256: String(data.sha256 || ''),
      items: Array.isArray(data.items)
        ? data.items.slice(0, 30).map((item) => ({
            type: String(item?.type || ''),
            text: String(item?.text || '')
          }))
        : [],
      pending: downloaded ? pending : null
    }
  } catch (error) {
    return { ok: false, currentVersion, error: error?.message || '检查更新失败' }
  }
}

function downloadUpdateToFile(url, targetPath, onProgress, redirects = 0) {
  return new Promise((resolve, reject) => {
    let settled = false
    const finishError = (error) => {
      if (settled) return
      settled = true
      reject(error)
    }
    let req = null
    try {
      const client = String(url).startsWith('https:') ? https : http
      req = client.get(
        url,
        {
          timeout: 60000,
          headers: {
            Accept: '*/*',
            'User-Agent': `ToAS/${getAppVersion()}`
          }
        },
        (res) => {
          const status = Number(res.statusCode) || 0
          if ([301, 302, 303, 307, 308].includes(status)) {
            res.resume()
            const location = res.headers.location
            if (!location || redirects >= 5) {
              finishError(new Error('更新包下载地址重定向异常'))
              return
            }
            downloadUpdateToFile(new URL(location, url).toString(), targetPath, onProgress, redirects + 1)
              .then((value) => {
                if (settled) return
                settled = true
                resolve(value)
              })
              .catch(finishError)
            return
          }
          if (status !== 200) {
            res.resume()
            finishError(new Error(`下载更新失败（HTTP ${status}）`))
            return
          }
          const total = Number(res.headers['content-length']) || 0
          let received = 0
          let lastReportAt = 0
          const file = fs.createWriteStream(targetPath)
          file.on('error', finishError)
          res.on('error', finishError)
          res.on('data', (chunk) => {
            received += chunk.length
            const now = Date.now()
            if (now - lastReportAt > 120) {
              lastReportAt = now
              onProgress({
                received,
                total,
                percent: total > 0 ? Math.min(100, Math.round((received / total) * 1000) / 10) : 0
              })
            }
          })
          file.on('finish', () => {
            if (settled) return
            settled = true
            onProgress({
              received,
              total: total || received,
              percent: 100
            })
            resolve({ received, total: total || received })
          })
          res.pipe(file)
        }
      )
    } catch (error) {
      finishError(error)
      return
    }
    req.on('timeout', () => req.destroy(new Error('下载更新超时')))
    req.on('error', finishError)
  })
}

function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256')
    const stream = fs.createReadStream(filePath)
    stream.on('error', reject)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolve(hash.digest('hex')))
  })
}

async function downloadUpdateFile() {
  if (updateDownloading) return { ok: false, error: '正在下载更新包，请稍候' }
  const check = await checkForUpdates()
  if (!check.ok) return { ok: false, error: check.error || '检查更新失败' }
  if (!check.hasUpdate) return { ok: false, error: '当前已是最新版本' }
  if (!check.downloadUrl) return { ok: false, error: '更新接口未提供下载地址' }
  if (check.downloaded && check.pending) {
    return {
      ok: true,
      alreadyDownloaded: true,
      version: check.pending.version,
      installerPath: check.pending.installerPath,
      fileName: check.pending.fileName,
      size: check.pending.size,
      sha256: check.pending.sha256
    }
  }
  updateDownloading = true
  const version = check.latestVersion
  let finalPath = ''
  let partPath = ''
  try {
    const dir = getUpdateDir()
    fs.mkdirSync(dir, { recursive: true })
    const fileName = sanitizeUpdateFileName(
      check.downloadFileName ||
      (check.downloadUrl ? path.basename(new URL(check.downloadUrl).pathname) : '') ||
      `toas-${version}-x64.exe`
    )
    finalPath = path.join(dir, fileName)
    partPath = `${finalPath}.part`
    try {
      if (fs.existsSync(partPath)) fs.unlinkSync(partPath)
    } catch {
      // 忽略
    }
    sendUpdateProgress({
      phase: 'start',
      version,
      fileName,
      received: 0,
      total: 0,
      percent: 0
    })
    await downloadUpdateToFile(check.downloadUrl, partPath, (progress) => {
      sendUpdateProgress({
        phase: 'downloading',
        version,
        fileName,
        ...progress
      })
    })
    const actualHash = (await sha256File(partPath)).toLowerCase()
    if (check.sha256 && actualHash !== check.sha256.toLowerCase()) {
      throw new Error('安装包 SHA256 校验失败，请重新下载')
    }
    if (fs.existsSync(finalPath)) {
      try {
        fs.unlinkSync(finalPath)
      } catch {
        // 忽略
      }
    }
    fs.renameSync(partPath, finalPath)
    partPath = ''
    const oldPending = loadPendingUpdateState()
    if (oldPending?.installerPath && path.resolve(oldPending.installerPath) !== path.resolve(finalPath)) {
      try {
        fs.unlinkSync(oldPending.installerPath)
      } catch {
        // 忽略
      }
    }
    const pending = {
      version,
      versionTitle: check.versionTitle,
      installerPath: finalPath,
      fileName,
      size: fs.statSync(finalPath).size,
      sha256: actualHash,
      downloadedAt: Date.now()
    }
    if (!writeFileAtomic(getPendingUpdateFile(), JSON.stringify(pending, null, 2))) {
      throw new Error('无法保存更新安装信息')
    }
    clearUpdateResult()
    sendUpdateProgress({
      phase: 'done',
      version,
      fileName,
      received: pending.size,
      total: pending.size,
      percent: 100
    })
    return {
      ok: true,
      alreadyDownloaded: false,
      version: pending.version,
      installerPath: pending.installerPath,
      fileName: pending.fileName,
      size: pending.size,
      sha256: pending.sha256
    }
  } catch (error) {
    try {
      if (partPath && fs.existsSync(partPath)) fs.unlinkSync(partPath)
    } catch {
      // 忽略
    }
    sendUpdateProgress({
      phase: 'error',
      version,
      error: error?.message || '下载更新失败'
    })
    return { ok: false, error: error?.message || '下载更新失败' }
  } finally {
    updateDownloading = false
  }
}

function isPackagedInstall() {
  return app.isPackaged && !process.defaultApp
}

function buildUpdateHelperScript() {
  return [
    "$ErrorActionPreference = 'Stop'",
    "$ProgressPreference = 'SilentlyContinue'",
    '$jobFile = Join-Path $PSScriptRoot "update-job.json"',
    '$job = $null',
    'try { $job = Get-Content -LiteralPath $jobFile -Raw -Encoding UTF8 | ConvertFrom-Json } catch {}',
    'if (-not $job) { exit 1 }',
    '$logFile = [string]$job.logPath',
    'function Write-Log([string]$message) {',
    '  try { Add-Content -LiteralPath $logFile -Value ("[" + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "] " + $message) -Encoding UTF8 } catch {}',
    '}',
    'function Write-Result([string]$status, [string]$code, [string]$message) {',
    '  try {',
    '    $payload = [ordered]@{',
    '      status = $status',
    '      version = [string]$job.version',
    '      oldVersion = [string]$job.oldVersion',
    '      code = $code',
    '      message = $message',
    '      installerPath = [string]$job.installerPath',
    '      updatedAt = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()',
    '    }',
    '    $json = $payload | ConvertTo-Json -Compress',
    '    [System.IO.File]::WriteAllText([string]$job.resultPath, $json, (New-Object System.Text.UTF8Encoding($false)))',
    '  } catch {}',
    '}',
    'function Start-OldApp {',
    '  try {',
    '    $oldExe = [string]$job.exePath',
    '    if ($oldExe -and (Test-Path -LiteralPath $oldExe)) {',
    '      Start-Process -FilePath $oldExe',
    '    }',
    '  } catch {}',
    '}',
    'function Remove-UpdateTask {',
    '  try {',
    '    if ($job.taskName) { & schtasks.exe /Delete /TN ([string]$job.taskName) /F *> $null }',
    '  } catch {}',
    '}',
    "try {",
    '  Set-Content -LiteralPath $logFile -Value ("[" + (Get-Date -Format "yyyy-MM-dd HH:mm:ss") + "] helper started") -Encoding UTF8',
    "  Write-Result 'installing' 'STARTED' 'Update helper started'",
    '  $parentPid = 0',
    '  [void][int]::TryParse([string]$job.parentPid, [ref]$parentPid)',
    '  if ($parentPid -gt 0) { Wait-Process -Id $parentPid -Timeout 45 -ErrorAction SilentlyContinue }',
    '  Start-Sleep -Milliseconds 900',
    '  Write-Log "parent wait finished"',
    '  for ($i = 0; $i -lt 24; $i++) {',
    "    $running = Get-Process -Name 'toas' -ErrorAction SilentlyContinue",
    '    if (-not $running) { break }',
    '    Start-Sleep -Milliseconds 250',
    '  }',
    "  $left = Get-Process -Name 'toas' -ErrorAction SilentlyContinue",
    '  if ($left) {',
    "    $left | Stop-Process -Force -ErrorAction SilentlyContinue",
    '    Start-Sleep -Milliseconds 900',
    '  }',
    '  $installer = [string]$job.installerPath',
    "  if (-not $installer -or -not (Test-Path -LiteralPath $installer)) { throw 'INSTALLER_MISSING' }",
    "  Write-Log ('launching installer: ' + $installer)",
    '  $installerProc = $null',
    '  $isAdmin = $false',
    "  try { $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) } catch {}",
    '  try {',
    '    if ($isAdmin) {',
    "      $installerProc = Start-Process -FilePath $installer -ArgumentList '/S --updated' -PassThru -ErrorAction Stop",
    '    } else {',
    "      $installerProc = Start-Process -FilePath $installer -ArgumentList '/S --updated' -Verb RunAs -PassThru -ErrorAction Stop",
    '    }',
    '  } catch {',
    "    Write-Log ('elevation failed: ' + $_.Exception.Message)",
    "    Write-Result 'failed' 'ELEVATION_FAILED' $_.Exception.Message",
    '    Start-OldApp',
    '    Remove-UpdateTask',
    '    exit 1',
    '  }',
    '  if ($installerProc) { $installerProc.WaitForExit() }',
    '  $exitCode = 0',
    '  if ($installerProc -and $installerProc.HasExited) { $exitCode = $installerProc.ExitCode }',
    "  Write-Log ('installer exited: ' + $exitCode)",
    '  if ($exitCode -ne 0) {',
    "    Write-Result 'failed' ('INSTALLER_EXIT_' + $exitCode) ('Installer exited with code ' + $exitCode)",
    '    Start-OldApp',
    '    Remove-UpdateTask',
    '    exit 1',
    '  }',
    '  if (Test-Path -LiteralPath ([string]$job.pendingPath)) {',
    '    Remove-Item -LiteralPath ([string]$job.pendingPath) -Force -ErrorAction SilentlyContinue',
    '  }',
    "  Write-Result 'success' 'OK' 'Update installed'",
    '  Start-Sleep -Milliseconds 1200',
    '  $targetExe = [string]$job.exePath',
    "  if (-not (Test-Path -LiteralPath $targetExe)) {",
    "    $apps = Get-ItemProperty -Path 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like '*ToAS*' -and $_.InstallLocation } | Select-Object -First 1",
    "    if ($apps -and (Test-Path -LiteralPath (Join-Path $apps.InstallLocation 'toas.exe'))) { $targetExe = Join-Path $apps.InstallLocation 'toas.exe' }",
    '  }',
    "  $alreadyRunning = Get-Process -Name 'toas' -ErrorAction SilentlyContinue",
    "  if (-not $alreadyRunning -and $targetExe -and (Test-Path -LiteralPath $targetExe)) { Start-Process -FilePath $targetExe }",
    '  Remove-UpdateTask',
    '  exit 0',
    '} catch {',
    "  Write-Log ('helper error: ' + $_.Exception.Message)",
    "  Write-Result 'failed' 'HELPER_ERROR' $_.Exception.Message",
    '  Start-OldApp',
    '  Remove-UpdateTask',
    '  exit 1',
    '}'
  ].join('\n')
}

function escapePowerShellSingleQuoted(value) {
  return String(value || '').replace(/'/g, "''")
}

function launchUpdateTask(helperPath, taskName) {
  const script = [
    "$ProgressPreference = 'SilentlyContinue'",
    `$taskName = '${escapePowerShellSingleQuoted(taskName)}'`,
    `$helper = '${escapePowerShellSingleQuoted(helperPath)}'`,
    "$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File \"' + $helper + '\"')",
    '$trigger = New-ScheduledTaskTrigger -Once -At ((Get-Date).AddYears(10))',
    '$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 10) -MultipleInstances IgnoreNew',
    'Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null',
    'Start-ScheduledTask -TaskName $taskName'
  ].join('\n')
  try {
    const encoded = Buffer.from(script, 'utf16le').toString('base64')
    const result = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-EncodedCommand', encoded],
      { windowsHide: true, timeout: 15000, encoding: 'utf8' }
    )
    return Boolean(result && result.status === 0)
  } catch {
    return false
  }
}

function scheduleUpdateInstallation() {
  if (process.platform !== 'win32' || !isPackagedInstall()) return false
  if (updateInstallScheduled) return true
  const pending = loadPendingUpdateState()
  if (!pending?.installerPath || !fs.existsSync(pending.installerPath)) return false
  try {
    const dir = getUpdateDir()
    fs.mkdirSync(dir, { recursive: true })
    const helperPath = path.join(dir, 'install-update.ps1')
    const taskName = `ToASUpdate_${Date.now()}_${process.pid}`
    const job = {
      installerPath: pending.installerPath,
      pendingPath: getPendingUpdateFile(),
      resultPath: getUpdateResultFile(),
      logPath: getUpdateLogFile(),
      exePath: process.execPath,
      parentPid: process.pid,
      version: pending.version,
      oldVersion: getAppVersion(),
      taskName
    }
    fs.writeFileSync(helperPath, buildUpdateHelperScript(), 'utf8')
    fs.writeFileSync(getUpdateJobFile(), JSON.stringify(job, null, 2), 'utf8')
    writeUpdateResult({
      status: 'installing',
      version: pending.version,
      oldVersion: getAppVersion(),
      code: 'STARTED',
      message: 'Update helper started',
      installerPath: pending.installerPath
    })
    if (!launchUpdateTask(helperPath, taskName)) {
      updateInstallScheduled = false
      writeUpdateResult({
        status: 'failed',
        version: pending.version,
        oldVersion: getAppVersion(),
        code: 'HELPER_START_FAILED',
        message: '无法创建更新后台任务',
        installerPath: pending.installerPath
      })
      return false
    }
    updateInstallScheduled = true
    return true
  } catch {
    updateInstallScheduled = false
    return false
  }
}

function createWindow() {
  // 仅开机自启触发且开启自动最小化时隐藏到托盘，手动启动始终正常显示
  startupHidden =
    process.argv.includes('--autostart') &&
    Boolean(settings.autoStart) &&
    Boolean(settings.autoStartMinimized)
  mainWindow = new BrowserWindow({
    icon: fs.existsSync(APP_ICON) ? APP_ICON : undefined,
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    show: false,
    frame: false,
    backgroundColor: '#f5f6f8',
    title: 'ToAS工具箱',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // 等页面渲染完成再显示，避免启动白屏；开机自启隐藏模式保持在托盘运行
  mainWindow.once('ready-to-show', () => {
    if (startupHidden) {
      createTray()
      return
    }
    mainWindow.show()
  })
  mainWindow.on('show', () => {
    startupHidden = false
  })

  // 最大化 / 全屏状态同步给渲染进程
  mainWindow.on('maximize', () => mainWindow.webContents.send('window:maximized-changed', true))
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window:maximized-changed', false))
  mainWindow.on('enter-full-screen', () =>
    mainWindow.webContents.send('window:fullscreen-changed', true)
  )
  mainWindow.on('leave-full-screen', () =>
    mainWindow.webContents.send('window:fullscreen-changed', false)
  )

  if (app.isPackaged) {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  } else {
    mainWindow.loadURL('http://127.0.0.1:5173')
  }

  mainWindow.on('close', (event) => {
    if (isQuitting) return
    if (settings.closeToTray) {
      event.preventDefault()
      mainWindow.hide()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
    if (!settings.closeToTray && !isQuitting) app.quit()
  })
}

app.whenReady().then(async () => {
  // 使用自绘菜单，去掉系统默认菜单
  Menu.setApplicationMenu(null)

  // 先读取设置：同步双击自动请求管理员权限的系统标记，并处理首次提权
  loadSettingsFile()
  syncRunAsAdminFlag(Boolean(settings.requireAdmin))
  if (
    settings.requireAdmin &&
    !process.argv.includes('--elevated-attempt') &&
    !(await checkAdmin())
  ) {
    // 先释放单实例锁，让提权后的管理员实例能够正常接管
    try {
      app.releaseSingleInstanceLock()
    } catch {
      // 忽略
    }
    const relaunchArgs = ['--elevated-attempt']
    if (process.argv.includes('--autostart')) relaunchArgs.push('--autostart')
    const started = await relaunchAsAdmin(relaunchArgs)
    if (started) {
      // 给新启动的管理员实例留出初始化时间，避免旧实例过早退出导致启动失败
      setTimeout(() => app.exit(0), 500)
      return
    }
    app.requestSingleInstanceLock()
  }

  ipcMain.handle('get-system-info', () => ({
    appVersion: getAppVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: `${process.platform} ${process.arch}`
  }))
  ipcMain.handle('get-status', () => statusCache)
  ipcMain.handle('history:get', () => {
    const list = cloneList(minuteHistory)
    if (historyBucket && historyBucket.count > 0) {
      const count = historyBucket.count
      list.push({
        t: historyBucket.t,
        cpuUsage: Math.round(historyBucket.cpuUsage / count),
        memoryUsage: Math.round(historyBucket.memoryUsage / count),
        cpuTemperature: historyBucket.cpuTemperature ? Number((historyBucket.cpuTemperature / count).toFixed(1)) : null,
        gpuTemperature: historyBucket.gpuTemperature ? Number((historyBucket.gpuTemperature / count).toFixed(1)) : null
      })
    }
    return list
  })
  ipcMain.handle('process:kill', async (_event, pid) => {
    const result = await killProcessByPid(pid)
    if (result.ok) setTimeout(() => collectSystemExtras(), 400)
    return result
  })
  ipcMain.handle('system:process-list', (_event, payload = {}) => listProcesses(payload))
  ipcMain.handle('system:startup-list', () => listStartupItems())
  ipcMain.handle('system:startup-remove', async (_event, item = {}) => {
    const name = String(item.name || '').trim()
    const location = String(item.location || '').trim()
    const command = String(item.command || '').trim()
    if (!name) return { ok: false, error: '启动项名称不能为空' }
    const regPath = registryPathFromLocation(location)
    if (regPath) {
      const result = await removeRegistryStartupValue(regPath, name)
      if (!result.ok) {
        console.error(`[Startup] 移除启动项失败: ${name} (${location}) -> ${result.error}`)
        return result
      }
      // 移除的是工具箱自身的开机自启时，同步关闭设置，避免下次启动又被重新注册
      if (isSelfStartupItem({ command }) && settings.autoStart) {
        settings = { ...settings, autoStart: false }
        saveSettingsFile()
      }
      return { ok: true, output: '已移除启动项' }
    }
    if (/\.lnk$/i.test(command) && fs.existsSync(command)) {
      try {
        fs.unlinkSync(command)
        return { ok: true, output: '已移除启动项' }
      } catch (error) {
        console.error(`[Startup] 移除启动项失败: ${name} -> ${error?.message}`)
        return { ok: false, error: `移除失败：${error?.message || '文件可能被占用'}` }
      }
    }
    const shortcutPath = findStartupShortcut({ name, command, location, user: item.user })
    if (shortcutPath) {
      try {
        fs.unlinkSync(shortcutPath)
        return { ok: true, output: '已移除启动项' }
      } catch (error) {
        console.error(`[Startup] 移除启动项失败: ${name} -> ${error?.message}`)
        return { ok: false, error: `移除失败：${error?.message || '文件可能被占用'}` }
      }
    }
    if (isStartupFolderLocation(location)) {
      console.error(`[Startup] 未找到启动文件夹快捷方式: ${name} (${command})`)
      return { ok: false, error: '未在启动文件夹中找到对应的快捷方式文件' }
    }
    console.error(`[Startup] 不支持的启动项位置: ${name} (${location})`)
    return { ok: false, error: '暂不支持移除该系统启动项' }
  })
  ipcMain.handle('system:service-list', () => listServices())
  ipcMain.handle('system:service-action', (_event, name, action) => serviceAction(name, action))

  // ---------- 计划任务 ----------
  ipcMain.handle('tasks:list', () => listScheduledTasks())
  ipcMain.handle('tasks:action', (_event, payload = {}) => scheduledTaskAction(payload))

  // ---------- 网络工具 ----------
  ipcMain.handle('net:ping', (_event, payload = {}) => pingHost(payload))
  ipcMain.handle('net:ports', (_event, payload = {}) => getPortOccupancy(payload))
  ipcMain.handle('net:port-test', (_event, payload = {}) => testPortConnectivity(payload))
  ipcMain.handle('net:hosts-read', () => readHostsFile())
  ipcMain.handle('net:hosts-write', (_event, payload = {}) => writeHostsFile(payload))
  ipcMain.handle('net:local-ip', () => getLocalIpInfo())

  // ---------- 磁盘清理与空间分析 ----------
  ipcMain.handle('disk:temp-scan', () => scanTempFiles())
  ipcMain.handle('disk:temp-clean', (_event, payload = {}) => cleanTempFiles(payload))
  ipcMain.handle('disk:large-files', (_event, payload = {}) => findLargeFiles(payload))
  ipcMain.handle('disk:dir-usage', (_event, payload = {}) => analyzeDirectory(payload))

  // ---------- 诊断包 ----------
  ipcMain.handle('diagnostics:info', () => {
    const logFile = errorLogger.getLogFile()
    let size = 0
    try {
      if (fs.existsSync(logFile)) size = fs.statSync(logFile).size
    } catch {
      size = 0
    }
    return { ok: true, logFile, logSize: size }
  })
  ipcMain.handle('diagnostics:export', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const settingsSnapshot = {
      ...settings,
      dataDir: getDataDir(),
      isAdmin: await checkAdmin()
    }
    return createDiagnosticsBundle({
      app,
      getDataDir,
      getSettings: () => settingsSnapshot,
      getStatus: () => statusCache,
      getSystemInfo: () => ({
        hostname: os.hostname(),
        platform: process.platform,
        arch: process.arch,
        release: os.release(),
        cpus: os.cpus()?.length || 0,
        totalMemory: os.totalmem(),
        freeMemory: os.freemem(),
        uptime: os.uptime()
      }),
      getExtraSummary: () => ({
        events: events.length,
        enabledEvents: events.filter((item) => item && item.enabled !== false).length,
        eventLogs: eventLogs.length,
        servers: countConfiguredServers(),
        clipboardItems: clipboardHistory.length,
        aiConfigured: Boolean(aiService.getState()?.config?.url),
        apiRunning: Boolean(apiServer)
      }),
      errorLogger,
      parent,
      dialog
    })
  })
  ipcMain.handle('api:get-info', () => ({
    enabled: Boolean(settings.localApiEnabled),
    running: Boolean(apiServer),
    port: API_PORT,
    baseUrl: `http://127.0.0.1:${API_PORT}`,
    endpoints: API_ENDPOINTS
  }))
  ipcMain.handle('run-cpu-benchmark', () => runCpuBenchmark())
  ipcMain.handle('pick-sound-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择提示音',
      properties: ['openFile'],
      filters: [{ name: '音频文件', extensions: ['wav', 'mp3', 'ogg', 'm4a', 'aac', 'flac'] }]
    })
    return result.canceled ? '' : result.filePaths[0]
  })
  ipcMain.handle('pick-exe-file', async (_event, kind = 'kill') => {
    const isApp = kind === 'app'
    const result = await dialog.showOpenDialog(mainWindow, {
      title: isApp ? '选择要打开的程序' : '选择要关闭的程序',
      properties: ['openFile'],
      filters: isApp
        ? [
            { name: '应用程序', extensions: ['exe', 'bat', 'cmd', 'lnk'] },
            { name: '所有文件', extensions: ['*'] }
          ]
        : [{ name: '应用程序', extensions: ['exe'] }]
    })
    return result.canceled ? '' : result.filePaths[0]
  })
  ipcMain.handle('play-diary-sound', (_event, count) => {
    const times = Math.max(1, Math.min(20, Number(count) || 3))
    let played = 0
    const timer = setInterval(() => {
      shell.beep()
      played += 1
      if (played >= times) clearInterval(timer)
    }, 500)
    return { ok: true, times }
  })
  ipcMain.handle('run-command', async (_event, command = '') => {
    try {
      const result = await runShellCommand(command)
      return { ok: result.code === 0, code: result.code, output: result.output, error: result.error }
    } catch (error) {
      return { ok: false, error: error?.message || '执行失败', output: '' }
    }
  })
  ipcMain.handle('run-actions', async (_event, actions = []) => {
    try {
      const steps = await runEventActions(Array.isArray(actions) ? actions : [])
      const failed = steps.find((step) => !step.ok)
      const lastOutput = [...steps].reverse().find((step) => step.output)?.output || ''
      return {
        ok: steps.length > 0 && !failed,
        output: lastOutput,
        error: failed ? failed.error || '执行失败' : '',
        steps
      }
    } catch (error) {
      return { ok: false, output: '', error: error?.message || '执行失败', steps: [] }
    }
  })
  ipcMain.handle('run-action', async (_event, action = {}) => {
    try {
      const result = await runEventAction(action)
      if (result && typeof result === 'object') {
        return {
          ok: !result.error && (result.code === undefined || result.code === 0),
          code: result.code || 0,
          output: String(result.output || ''),
          error: String(result.error || '')
        }
      }
      return { ok: true, code: 0, output: '', error: '' }
    } catch (error) {
      return { ok: false, code: 1, output: '', error: error?.message || '执行失败' }
    }
  })
  ipcMain.handle('run-diary-action', async (_event, action = {}) => {
    const type = action.type
    const value = String(action.value || '').trim()
    if (!value) throw new Error('事件内容为空')

    if (type === 'url') {
      const url = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`
      await shell.openExternal(url)
      return { ok: true }
    }

    if (type === 'command') {
      const result = await runShellCommand(value)
      if (result.error) throw new Error(result.error)
      return { ok: true, output: result.output }
    }

    if (type === 'app') {
      const error = await shell.openPath(value)
      if (error) throw new Error(error)
      return { ok: true }
    }

    throw new Error('未知事件类型')
  })
  ipcMain.handle('send-diary-mail', async (_event, payload = {}) => {
    const { smtp = {}, to, subject, text } = payload
    if (!smtp.host || !smtp.user || !smtp.pass || !to) {
      throw new Error('邮件配置不完整')
    }
    const nodemailer = require('nodemailer')
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: Number(smtp.port) || 465,
      secure: Boolean(smtp.secure),
      auth: { user: smtp.user, pass: smtp.pass }
    })
    const result = await transporter.sendMail({
      from: smtp.user,
      to,
      subject,
      text
    })
    return { ok: true, messageId: result.messageId }
  })

  ipcMain.handle('events:get', () => ({
    events: cloneList(events),
    logs: cloneList(eventLogs)
  }))

  ipcMain.handle('events:save', (_event, payload = {}) => {
    const incoming = Array.isArray(payload.events) ? payload.events : null
    if (incoming) {
      events = cloneList(incoming)
      // 事件配置变化后重置条件状态，避免旧指纹造成误触发
      conditionStates.clear()
    }
    if (Array.isArray(payload.logs)) {
      eventLogs = cloneList(payload.logs)
      saveEventLogsFile()
    }
    const saved = saveEventsFile()
    broadcastEvents()
    return { ok: saved }
  })

  ipcMain.handle('events:export', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const now = new Date()
    const pad = (value) => String(value).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
    const result = await dialog.showSaveDialog(parent, {
      title: '导出事件配置',
      defaultPath: path.join(app.getPath('documents'), `toas-events-${stamp}.json`),
      filters: [{ name: 'JSON 文件', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    const payload = {
      app: 'ToAS工具箱',
      type: 'toas-events',
      version: 1,
      exportedAt: now.toISOString(),
      events: cloneList(events)
    }
    try {
      await fs.promises.writeFile(result.filePath, JSON.stringify(payload, null, 2), 'utf8')
      return { ok: true, path: result.filePath, count: events.length }
    } catch (error) {
      return { ok: false, error: error?.message || '导出事件配置失败' }
    }
  })

  ipcMain.handle('events:import', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const result = await dialog.showOpenDialog(parent, {
      title: '导入事件配置',
      properties: ['openFile'],
      filters: [{ name: 'JSON 文件', extensions: ['json'] }]
    })
    if (result.canceled || !result.filePaths?.length) return { ok: false, canceled: true }
    let data
    try {
      const content = await fs.promises.readFile(result.filePaths[0], 'utf8')
      data = JSON.parse(content)
    } catch (error) {
      return { ok: false, error: `读取事件配置失败：${error?.message || '文件不是有效的 JSON'}` }
    }
    const list = Array.isArray(data) ? data : Array.isArray(data?.events) ? data.events : null
    if (!list) return { ok: false, error: '文件中没有找到事件配置' }
    const imported = []
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const title = String(item.title || '').trim()
      if (!title) continue
      imported.push({
        ...item,
        id: String(item.id || '').trim() || `${Date.now().toString(36)}${crypto.randomBytes(2).toString('hex')}`,
        title: title.slice(0, 60),
        enabled: item.enabled !== false
      })
    }
    if (!imported.length) return { ok: false, error: '未找到可导入的事件' }
    events = cloneList(imported)
    conditionStates.clear()
    const saved = saveEventsFile()
    broadcastEvents()
    return { ok: saved, count: events.length, path: result.filePaths[0], events: cloneList(events) }
  })

  ipcMain.handle('build:get', () => ({
    items: cloneList(buildItems),
    mode: buildConfig.mode,
    customItems: cloneList(buildConfig.customItems)
  }))

  ipcMain.handle('diy:get', () => getDiyParts())

  ipcMain.handle('build:save', (_event, payload = []) => {
    if (Array.isArray(payload)) {
      // 兼容旧版渲染进程直接提交配件数组
      buildItems = cloneList(payload)
    } else if (payload && typeof payload === 'object') {
      if (Array.isArray(payload.items)) buildItems = cloneList(payload.items)
      buildConfig = {
        mode: payload.mode === 'custom' ? 'custom' : 'library',
        customItems: Array.isArray(payload.customItems) ? cloneList(payload.customItems) : buildConfig.customItems
      }
    }
    saveBuildFile()
    return { ok: true }
  })

  ipcMain.handle('events:trigger', (_event, id, force = false) => {
    const event = events.find((item) => item.id === id)
    if (!event || !event.enabled) return { ok: false }
    const mode = event.triggerMode || 'time'
    // force 为详情页手动触发，不受事件触发方式限制
    if (!force && mode !== 'click' && mode !== 'both') return { ok: false }

    if (event.frequency === 'once' || event.frequency === 'date') {
      event.enabled = false
    }
    triggerEvent(event, 'click')
    return { ok: true }
  })

  ipcMain.handle('events:set-smtp', (_event, config = {}) => {
    smtpConfig = config
    settings = { ...settings, smtp: config }
    saveSettingsFile()
    return { ok: true }
  })

  // ---------- AI ----------
  ipcMain.handle('ai:get-state', () => aiService.getState())
  ipcMain.handle('ai:update-config', (_event, patch = {}) => aiService.updateConfig(patch))
  ipcMain.handle('ai:set-conversation-config', (_event, payload = {}) =>
    aiService.setConversationConfig(payload?.id, payload?.config)
  )
  ipcMain.handle('ai:create-conversation', (_event, payload = {}) =>
    aiService.createConversation(payload && typeof payload === 'object' ? payload : {})
  )
  ipcMain.handle('ai:rename-conversation', (_event, payload = {}) =>
    aiService.renameConversation(payload?.id, payload?.name)
  )
  ipcMain.handle('ai:delete-conversation', (_event, id) => aiService.deleteConversation(id))
  ipcMain.handle('ai:switch-conversation', (_event, id) => aiService.switchConversation(id))
  ipcMain.handle('ai:reorder-conversations', (_event, ids = []) => aiService.reorderConversations(ids))
  ipcMain.handle('ai:pick-attachments', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const result = await dialog.showOpenDialog(parent, {
      title: '选择图片或文件',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: '图片、PDF、Office 文档、ZIP 与文本文件', extensions: AI_SUPPORTED_EXTENSIONS },
        { name: '图片', extensions: [...AI_IMAGE_EXTENSIONS.keys()].map((ext) => ext.replace(/^\./, '')) },
        { name: '所有文件', extensions: ['*'] }
      ]
    })
    if (result.canceled || !Array.isArray(result.filePaths) || !result.filePaths.length) {
      return { ok: true, canceled: true, attachments: [], errors: [] }
    }
    const { attachments, errors } = await readAIAttachments(result.filePaths)
    return { ok: errors.length === 0, canceled: false, attachments, errors }
  })
  ipcMain.handle('ai:read-attachments', async (_event, filePaths = []) => {
    const { attachments, errors } = await readAIAttachments(filePaths)
    return { ok: errors.length === 0, attachments, errors }
  })
  ipcMain.handle('ai:pick-directory', async (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const result = await dialog.showOpenDialog(parent, {
      title: '选择 AI 生成文件目录',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !Array.isArray(result.filePaths) || !result.filePaths.length) {
      return { ok: true, canceled: true, path: '' }
    }
    return { ok: true, canceled: false, path: result.filePaths[0] }
  })
  ipcMain.handle('ai:open-file', async (_event, filePath) => {
    const target = String(filePath || '').trim()
    if (!target) return { ok: false, error: '文件路径为空' }
    try {
      const error = await shell.openPath(target)
      return error ? { ok: false, error } : { ok: true }
    } catch (error) {
      return { ok: false, error: error?.message || '打开文件失败' }
    }
  })
  ipcMain.handle('ai:show-file', async (_event, filePath) => {
    const target = String(filePath || '').trim()
    if (!target) return { ok: false, error: '文件路径为空' }
    try {
      shell.showItemInFolder(target)
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error?.message || '打开文件夹失败' }
    }
  })
  ipcMain.handle('ai:stop', (_event, requestId) => ({ ok: aiService.stop(requestId) }))
  ipcMain.handle('ai:export-conversation', async (event, payload = {}) => {
    const parent = BrowserWindow.fromWebContents(event.sender) || mainWindow
    const state = aiService.getState()
    const conversations = Array.isArray(state?.conversations) ? state.conversations : []
    const targetId = String(payload?.id || state?.activeId || '')
    const conversation = conversations.find((item) => item.id === targetId)
    if (!conversation) return { ok: false, error: '对话不存在' }
    const format = payload?.format === 'json' ? 'json' : 'markdown'
    const safeName = String(conversation.name || '对话').replace(/[\\/:*?"<>|]/g, '_').slice(0, 40) || '对话'
    const now = new Date()
    const pad = (value) => String(value).padStart(2, '0')
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`
    const result = await dialog.showSaveDialog(parent, {
      title: '导出对话',
      defaultPath: path.join(app.getPath('documents'), `toas-ai-${safeName}-${stamp}.${format === 'json' ? 'json' : 'md'}`),
      filters: [
        format === 'json'
          ? { name: 'JSON 文件', extensions: ['json'] }
          : { name: 'Markdown 文件', extensions: ['md'] }
      ]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    let content = ''
    if (format === 'json') {
      content = JSON.stringify(
        {
          app: 'ToAS工具箱',
          type: 'toas-ai-conversation',
          version: 1,
          exportedAt: now.toISOString(),
          conversation: {
            id: conversation.id,
            name: conversation.name,
            model: conversation.model,
            createdAt: conversation.createdAt,
            updatedAt: conversation.updatedAt,
            messages: (conversation.messages || []).map((msg) => ({
              role: msg.role,
              content: msg.content,
              createdAt: msg.createdAt,
              attachments: (msg.attachments || []).map((item) => ({
                name: item.name,
                kind: item.kind,
                size: item.size,
                mime: item.mime,
                truncated: Boolean(item.truncated)
              })),
              generatedFiles: (msg.generatedFiles || []).map((file) => ({ name: file.name, path: file.path, size: file.size }))
            }))
          }
        },
        null,
        2
      )
    } else {
      const lines = [
        `# ${conversation.name || '未命名对话'}`,
        '',
        `- 模型：${conversation.model || '未配置模型'}`,
        `- 导出时间：${now.toLocaleString('zh-CN')}`,
        `- 消息数量：${(conversation.messages || []).length}`,
        ''
      ]
      for (const msg of conversation.messages || []) {
        const roleLabel = msg.role === 'user' ? '用户' : 'AI'
        const time = msg.createdAt ? new Date(msg.createdAt).toLocaleString('zh-CN') : ''
        lines.push(`## ${roleLabel}${time ? ` · ${time}` : ''}`, '')
        const attachments = msg.attachments || []
        if (attachments.length) {
          lines.push(`附件：${attachments.map((item) => item.name).join('、')}`, '')
        }
        lines.push(String(msg.content || ''), '')
        const files = msg.generatedFiles || []
        if (files.length) {
          lines.push(`生成文件：${files.map((file) => `${file.name}（${file.path}）`).join('；')}`, '')
        }
      }
      content = `${lines.join('\n').trimEnd()}\n`
    }
    try {
      await fs.promises.writeFile(result.filePath, content, 'utf8')
      return { ok: true, path: result.filePath, size: Buffer.byteLength(content, 'utf8') }
    } catch (error) {
      return { ok: false, error: error?.message || '导出对话失败' }
    }
  })
  ipcMain.handle('ai:chat', async (event, payload = {}) => {
    const requestId = String(payload?.requestId || '')
    const conversationId = String(payload?.conversationId || '')
    return aiService.chat({
      content: payload?.content,
      attachments: Array.isArray(payload?.attachments) ? payload.attachments : [],
      conversationId,
      requestId,
      onDelta: (delta) => {
        if (requestId && !event.sender.isDestroyed()) {
          event.sender.send('ai:stream', { requestId, delta })
        }
      }
    })
  })

  const getSettingsSnapshot = async () => ({
    ...settings,
    dataDir: getDataDir(),
    defaultDataDir: getDefaultDataDir(),
    layoutDir: getLayoutDir(),
    defaultLayoutDir: getDefaultLayoutDir(),
    hotkeyRegistered,
    hotkeyError,
    screenshotRegionHotkeyRegistered: Boolean(captureShortcutStatus.region),
    screenshotCopyHotkeyRegistered: Boolean(captureShortcutStatus.copy),
    screenshotPinHotkeyRegistered: Boolean(captureShortcutStatus.pin),
    pageHotkeyStatus: { ...pageHotkeyStatus },
    apiRunning: Boolean(apiServer),
    isAdmin: await checkAdmin(),
    startedHidden: startupHidden
  })

  ipcMain.handle('settings:get', getSettingsSnapshot)

  ipcMain.handle('hotkeys:suspend', (_event, suspended) => {
    hotkeysSuspended = Boolean(suspended)
    registerGlobalShortcuts()
    return { ok: true }
  })

  ipcMain.handle('settings:update', async (_event, patch = {}) => {
    const { dataDir, moveFiles, ...rest } = patch || {}
    if (dataDir !== undefined) {
      const prevDir = getDataDir()
      const target = String(dataDir || '').trim()
      customDataDir = target ? path.resolve(target) : ''
      const nextDir = getDataDir()
      if (path.resolve(nextDir) !== path.resolve(prevDir)) {
        transferStoreFiles(prevDir, nextDir, Boolean(moveFiles))
        // 先写入新的引导路径，再按新目录读取配置
        saveSettingsFile()
        loadSettingsFile()
        loadEventsFile()
        aiService.ensureFile()
        broadcastEvents()
        writeInformationFile()
      }
    }
    settings = { ...settings, ...rest }
    if (rest.defaultPage !== undefined) {
      settings.defaultPage = normalizeDefaultPage(rest.defaultPage)
    }
    if (rest.monitorAlerts && typeof rest.monitorAlerts === 'object') {
      settings.monitorAlerts = { ...DEFAULT_MONITOR_ALERTS, ...rest.monitorAlerts }
    }
    if (rest.screenshotRegionHotkey !== undefined) {
      settings.screenshotRegionHotkey =
        String(settings.screenshotRegionHotkey || '').trim() || SCREENSHOT_REGION_HOTKEY
    }
    if (rest.screenshotCopyHotkey !== undefined) {
      settings.screenshotCopyHotkey =
        String(settings.screenshotCopyHotkey || '').trim() || SCREENSHOT_COPY_HOTKEY
    }
    if (rest.screenshotPinHotkey !== undefined) {
      settings.screenshotPinHotkey =
        String(settings.screenshotPinHotkey || '').trim() || SCREENSHOT_PIN_HOTKEY
    }
    if (rest.pageHotkeys !== undefined) {
      const nextPageHotkeys = {}
      if (rest.pageHotkeys && typeof rest.pageHotkeys === 'object') {
        for (const [route, value] of Object.entries(rest.pageHotkeys)) {
          if (typeof route !== 'string' || !route.startsWith('/')) continue
          const accelerator = String(value || '').trim()
          if (accelerator) nextPageHotkeys[route] = accelerator
        }
      }
      settings.pageHotkeys = nextPageHotkeys
    }
    if (rest.autoStart !== undefined || rest.autoStartMinimized !== undefined) applyAutoStart()
    if (rest.requireAdmin !== undefined) syncRunAsAdminFlag(Boolean(settings.requireAdmin))
    saveSettingsFile()
    if (
      rest.commandPanelEnabled !== undefined ||
      rest.commandPanelHotkey !== undefined ||
      rest.screenshotHotkeysEnabled !== undefined ||
      rest.screenshotRegionHotkey !== undefined ||
      rest.screenshotCopyHotkey !== undefined ||
      rest.screenshotPinHotkey !== undefined ||
      rest.pageHotkeys !== undefined
    ) {
      registerGlobalShortcuts()
    }
    if (rest.miniWidgetOpen !== undefined) toggleMiniWindow(Boolean(settings.miniWidgetOpen))
    if (rest.localApiEnabled !== undefined) {
      if (settings.localApiEnabled) await startApiServer()
      else await stopApiServer()
    }
    saveSettingsFile()
    return getSettingsSnapshot()
  })

  // ---------- 桌面效率：悬浮窗 / 托盘 / 剪贴板 ----------
  ipcMain.handle('mini:toggle', () => ({ open: toggleMiniWindow() }))
  ipcMain.handle('mini:state', () => ({ open: Boolean(settings.miniWidgetOpen) }))
  ipcMain.on('mini:hide', () => toggleMiniWindow(false))
  ipcMain.on('mini:open-main', (_event, route) => {
    if (route === '/ionly-fullscreen') {
      navigateMain('/ionly')
      mainWindow?.webContents.send('window:enter-fullscreen-request')
    } else if (route) {
      navigateMain(route)
    } else {
      showMainWindow()
    }
  })
  ipcMain.handle('clipboard:history-get', () => cloneList(clipboardHistory))
  ipcMain.handle('clipboard:copy', (_event, text) => {
    const value = String(text ?? '')
    clipboard.writeText(value)
    lastClipboardText = value
    return { ok: true }
  })
  ipcMain.handle('clipboard:delete', (_event, id) => {
    clipboardHistory = clipboardHistory.filter((item) => item.id !== id)
    writeSimpleList(CLIPBOARD_FILE_NAME, 'clipboard', clipboardHistory)
    return cloneList(clipboardHistory)
  })
  ipcMain.handle('clipboard:clear', () => {
    clipboardHistory = []
    writeSimpleList(CLIPBOARD_FILE_NAME, 'clipboard', [])
    return []
  })

  // ---------- 截图 / 贴图 / 文字提取 ----------
  ipcMain.handle('capture:status', () => {
    const hotkeys = getScreenshotHotkeys()
    return {
      enabled: settings.screenshotHotkeysEnabled !== false,
      regionHotkey: formatHotkeyLabel(hotkeys.region),
      copyHotkey: formatHotkeyLabel(hotkeys.copy),
      pinHotkey: formatHotkeyLabel(hotkeys.pin),
      regionRegistered: Boolean(captureShortcutStatus.region),
      copyRegistered: Boolean(captureShortcutStatus.copy),
      pinRegistered: Boolean(captureShortcutStatus.pin),
      pinDoubleClickClose: settings.screenshotPinDoubleClickClose !== false,
      active: Boolean(captureWindow && !captureWindow.isDestroyed())
    }
  })
  ipcMain.handle('capture:start-region', () => startRegionCapture())
  ipcMain.handle('capture:quick-copy', () => quickCaptureCopy())
  ipcMain.handle('capture:quick-pin', () => quickCapturePin())
  ipcMain.handle('capture:get-session', () => buildCaptureSessionDto(captureSession))
  ipcMain.on('capture:ready', handleCaptureReady)
  ipcMain.handle('capture:finish', (_event, payload = {}) => {
    const session = captureSession
    if (session?.resolveComplete && !session.completed) {
      session.completed = true
      if (payload?.copied || payload?.pinned) {
        session.resolveComplete({
          ok: true,
          action: payload.pinned ? 'pin' : 'copy',
          copied: Boolean(payload.copied),
          pinned: Boolean(payload.pinned),
          width: Number(payload.width) || 0,
          height: Number(payload.height) || 0
        })
      } else {
        session.resolveComplete({ ok: false, canceled: true, error: '已取消操作' })
      }
    }
    const win = captureWindow
    captureWindow = null
    captureSession = null
    captureBusy = false
    if (pendingCaptureReady) {
      clearTimeout(pendingCaptureReady.timer)
      pendingCaptureReady.resolve(false)
      pendingCaptureReady = null
    }
    if (win && !win.isDestroyed()) {
      try {
        win.webContents.send('capture:reset')
      } catch {
        // 忽略
      }
      try {
        win.hide()
      } catch {
        // 忽略
      }
      if (!isQuitting && !capturePrewarmWindow) {
        capturePrewarmWindow = win
        capturePrewarmPromise = Promise.resolve(true)
      } else {
        try {
          win.destroy()
        } catch {
          // 忽略
        }
      }
    }
    restoreMainAfterCapture(Boolean(session?.restoreMain))
    return { ok: true }
  })
  ipcMain.handle('capture:copy-image', (_event, dataUrl) => {
    try {
      const buffer = parseImageDataUrl(dataUrl)
      const size = writeImageBufferToClipboard(buffer)
      if (captureSession?.autoCopy) {
        showSystemNotification('截图已复制', `已复制选区截图 ${size.width} × ${size.height} 到剪贴板`)
      }
      return { ok: true, width: size.width, height: size.height }
    } catch (error) {
      return { ok: false, error: error?.message || '复制失败' }
    }
  })
  ipcMain.handle('capture:pin-image', (_event, payload = {}) => createPinWindow(payload))
  ipcMain.handle('capture:pin-data', (_event, id) => {
    const data = pinImages.get(String(id || ''))
    if (!data) return null
    return {
      ...data,
      doubleClickClose: settings.screenshotPinDoubleClickClose !== false
    }
  })
  ipcMain.handle('capture:pin-bounds', (_event, id) => {
    const key = String(id || '')
    const win = pinWindows.get(key)
    const data = pinImages.get(key)
    if (!win || win.isDestroyed() || !data) return null
    // 使用主进程记录的尺寸，避免 Electron 22 在非整数缩放（如 125%）下
    // 每次 setPosition 都把窗口宽高向上取整，导致拖动时窗口不断变大
    return { x: data.x, y: data.y, width: data.width, height: data.height }
  })
  ipcMain.on('capture:pin-move', (_event, id, x, y) => {
    const key = String(id || '')
    const win = pinWindows.get(key)
    const data = pinImages.get(key)
    if (!win || win.isDestroyed() || !data) return
    const nextX = Number(x)
    const nextY = Number(y)
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) return
    const targetX = Math.round(nextX)
    const targetY = Math.round(nextY)
    if (data.x === targetX && data.y === targetY) return
    data.x = targetX
    data.y = targetY
    // 始终显式传入固定宽高，避免 setPosition 在缩放屏幕下造成尺寸累计漂移
    win.setBounds({ x: targetX, y: targetY, width: data.width, height: data.height })
  })
  ipcMain.on('capture:pin-scale', (_event, id, factor) => {
    const key = String(id || '')
    const win = pinWindows.get(key)
    const data = pinImages.get(key)
    if (!win || win.isDestroyed() || !data) return
    const parsedFactor = Number(factor)
    if (!Number.isFinite(parsedFactor) || parsedFactor <= 0) return
    const ratio = data.aspectRatio || (data.height > 0 ? data.width / data.height : 1)
    const clampedFactor = Math.min(1.4, Math.max(0.7, parsedFactor))
    const minSize = 40
    const maxSize = 6000
    let nextWidth = Math.round(data.width * clampedFactor)
    nextWidth = Math.min(maxSize, Math.max(minSize, nextWidth))
    let nextHeight = Math.round(nextWidth / ratio)
    if (nextHeight < minSize) {
      nextHeight = minSize
      nextWidth = Math.round(nextHeight * ratio)
    }
    if (nextHeight > maxSize) {
      nextHeight = maxSize
      nextWidth = Math.round(nextHeight * ratio)
    }
    nextWidth = Math.max(1, nextWidth)
    nextHeight = Math.max(1, nextHeight)
    const centerX = data.x + data.width / 2
    const centerY = data.y + data.height / 2
    const nextX = Math.round(centerX - nextWidth / 2)
    const nextY = Math.round(centerY - nextHeight / 2)
    if (
      data.x === nextX &&
      data.y === nextY &&
      data.width === nextWidth &&
      data.height === nextHeight
    ) {
      return
    }
    data.x = nextX
    data.y = nextY
    data.width = nextWidth
    data.height = nextHeight
    win.setBounds({ x: nextX, y: nextY, width: nextWidth, height: nextHeight })
  })
  ipcMain.handle('capture:pin-close', (_event, id) => {
    const win = pinWindows.get(String(id || ''))
    if (win && !win.isDestroyed()) win.close()
    return { ok: true }
  })
  ipcMain.handle('capture:save-image', async (event, payload = {}) => {
    try {
      const parent = BrowserWindow.fromWebContents(event.sender)
      return await saveImageWithDialog(parent, payload)
    } catch (error) {
      return { ok: false, error: error?.message || '保存失败' }
    }
  })
  ipcMain.handle('capture:ocr', async (_event, payload = {}) => {
    try {
      const dataUrl = typeof payload === 'string' ? payload : payload?.dataUrl
      return await recognizeImageText(dataUrl)
    } catch (error) {
      return { ok: false, error: error?.message || '文字提取失败' }
    }
  })
  ipcMain.handle('ocr-result:get', () => ({ ...ocrResultPayload }))
  ipcMain.handle('ocr-result:show', (_event, payload = {}) =>
    showOcrResultWindow(payload?.text || '', payload?.source || '截图')
  )
  ipcMain.handle('ocr-result:close', () => {
    if (ocrResultWindow && !ocrResultWindow.isDestroyed()) ocrResultWindow.close()
    return { ok: true }
  })

  // ---------- 便签 ----------
  ipcMain.handle('notes:get', () => loadNotes())
  ipcMain.handle('notes:save', (_event, notes = []) => {
    const list = (Array.isArray(notes) ? notes : [])
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        id: String(item.id || `note-${Date.now().toString(36)}`),
        title: String(item.title || '').slice(0, 120),
        content: String(item.content || '').slice(0, 200000),
        updatedAt: Number(item.updatedAt) || Date.now()
      }))
      .slice(0, NOTES_LIMIT)
    const ok = writeSimpleList(NOTES_FILE_NAME, 'notes', list)
    return { ok, notes: list }
  })

  // ---------- 哈希计算 ----------
  ipcMain.handle('util:hash-text', (_event, text) => hashText(text))
  ipcMain.handle('util:hash-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择要计算哈希的文件',
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }
    const filePath = result.filePaths[0]
    try {
      const hashes = await hashFileStream(filePath)
      return { ok: true, path: filePath, name: path.basename(filePath), ...hashes }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  // ---------- 文件批量处理工具 ----------
  ipcMain.handle('files:pick-directory', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择目录',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }
    return { ok: true, path: result.filePaths[0] }
  })
  ipcMain.handle('files:list-dir', async (_event, dir) => {
    const root = path.resolve(String(dir || ''))
    try {
      const entries = await fs.promises.readdir(root, { withFileTypes: true })
      const files = []
      for (const entry of entries) {
        if (!entry.isFile()) continue
        try {
          const stat = await fs.promises.stat(path.join(root, entry.name))
          files.push({ name: entry.name, path: path.join(root, entry.name), size: stat.size })
        } catch {
          // 忽略无法访问的文件
        }
      }
      files.sort((a, b) => a.name.localeCompare(b.name))
      return { ok: true, dir: root, files }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })
  ipcMain.handle('files:batch-rename', async (_event, payload = {}) => {
    const root = path.resolve(String(payload.dir || ''))
    const renames = Array.isArray(payload.renames) ? payload.renames : []
    if (!renames.length) return { ok: false, error: '没有需要重命名的文件' }
    let existingNames = []
    try {
      const stat = await fs.promises.stat(root)
      if (!stat.isDirectory()) return { ok: false, error: '目录不存在' }
      existingNames = await fs.promises.readdir(root)
    } catch {
      return { ok: false, error: '目录不存在或无法访问' }
    }
    const existingSet = new Set(existingNames.map((name) => name.toLowerCase()))
    const results = new Array(renames.length)
    const ops = []
    const seenSources = new Set()
    for (let index = 0; index < renames.length; index += 1) {
      const item = renames[index]
      const from = String(item?.from || '')
      const to = String(item?.to || '').trim()
      if (!from || !to || from !== path.basename(from) || to !== path.basename(to)) {
        results[index] = { from, to, ok: false, error: '文件名不合法' }
        continue
      }
      const source = path.join(root, from)
      const target = path.join(root, to)
      if (!isInsideDir(root, source) || !isInsideDir(root, target)) {
        results[index] = { from, to, ok: false, error: '路径不合法' }
        continue
      }
      if (from === to) {
        results[index] = { from, to, ok: true, skipped: true }
        continue
      }
      if (seenSources.has(from.toLowerCase())) {
        results[index] = { from, to, ok: false, error: '源文件重复' }
        continue
      }
      if (!fs.existsSync(source)) {
        results[index] = { from, to, ok: false, error: '源文件不存在' }
        continue
      }
      seenSources.add(from.toLowerCase())
      ops.push({ index, from, to, source, target })
    }

    // 目标名称重复的条目全部拒绝，避免互相覆盖
    const targetCount = new Map()
    for (const op of ops) {
      const key = op.to.toLowerCase()
      targetCount.set(key, (targetCount.get(key) || 0) + 1)
    }
    const validOps = []
    const movingSources = new Set(ops.map((op) => op.from.toLowerCase()))
    for (const op of ops) {
      if ((targetCount.get(op.to.toLowerCase()) || 0) > 1) {
        results[op.index] = { from: op.from, to: op.to, ok: false, error: '目标名称重复' }
        continue
      }
      const targetKey = op.to.toLowerCase()
      if (existingSet.has(targetKey) && !movingSources.has(targetKey)) {
        results[op.index] = { from: op.from, to: op.to, ok: false, error: '目标文件已存在' }
        continue
      }
      validOps.push(op)
    }

    // 两阶段重命名：先全部改为临时名，再改为目标名，支持互换与链式重命名
    const temped = []
    const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
    for (let i = 0; i < validOps.length; i += 1) {
      const op = validOps[i]
      const tempPath = path.join(root, `.toas-rename-${suffix}-${i}`)
      try {
        await fs.promises.rename(op.source, tempPath)
        temped.push({ ...op, tempPath })
      } catch (error) {
        results[op.index] = { from: op.from, to: op.to, ok: false, error: error.message }
      }
    }
    for (const op of temped) {
      try {
        await fs.promises.rename(op.tempPath, op.target)
        results[op.index] = { from: op.from, to: op.to, ok: true }
      } catch (error) {
        // 目标名写入失败时尽量还原原始文件名
        try {
          await fs.promises.rename(op.tempPath, op.source)
        } catch {
          // 还原失败时保留临时文件，避免数据丢失
        }
        results[op.index] = { from: op.from, to: op.to, ok: false, error: error.message }
      }
    }

    const finalResults = results.map((item, index) => item || {
      from: String(renames[index]?.from || ''),
      to: String(renames[index]?.to || ''),
      ok: false,
      error: '未处理'
    })
    const failed = finalResults.filter((item) => !item.ok)
    const renamed = finalResults.filter((item) => item.ok && !item.skipped).length
    return { ok: failed.length === 0, renamed, failed, results: finalResults }
  })
  ipcMain.handle('files:find-duplicates', async (_event, dir) => {
    const root = path.resolve(String(dir || ''))
    try {
      const groups = await findDuplicateFiles(root)
      return { ok: true, groups }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })
  ipcMain.handle('files:find-empty-dirs', async (_event, dir) => {
    const root = path.resolve(String(dir || ''))
    try {
      const dirs = await findEmptyDirs(root)
      return { ok: true, dirs }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })
  ipcMain.handle('files:delete-files', async (_event, payload = {}) => {
    const root = path.resolve(String(payload.dir || ''))
    const files = Array.isArray(payload.files) ? payload.files : []
    let deleted = 0
    const failed = []
    for (const file of files) {
      const target = path.resolve(String(file || ''))
      if (!isInsideDir(root, target) || target === root) {
        failed.push({ path: target, error: '路径不合法' })
        continue
      }
      try {
        await fs.promises.unlink(target)
        deleted += 1
      } catch (error) {
        failed.push({ path: target, error: error.message })
      }
    }
    return { ok: failed.length === 0, deleted, failed }
  })
  ipcMain.handle('files:delete-empty-dirs', async (_event, payload = {}) => {
    const root = path.resolve(String(payload.dir || ''))
    const dirs = (Array.isArray(payload.dirs) ? payload.dirs : [])
      .map((item) => path.resolve(String(item || '')))
      .sort((a, b) => b.length - a.length)
    let deleted = 0
    const failed = []
    for (const target of dirs) {
      if (!isInsideDir(root, target) || target === root) {
        failed.push({ path: target, error: '路径不合法' })
        continue
      }
      try {
        const entries = await fs.promises.readdir(target)
        if (entries.length) {
          failed.push({ path: target, error: '目录非空，已跳过' })
          continue
        }
        await fs.promises.rmdir(target)
        deleted += 1
      } catch (error) {
        failed.push({ path: target, error: error.message })
      }
    }
    return { ok: failed.length === 0, deleted, failed }
  })

  // ---------- 配置备份与恢复 ----------
  ipcMain.handle('config:backup', async () => {
    const now = new Date()
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '备份配置',
      defaultPath: path.join(app.getPath('documents'), `toas-backup-${stamp}.ryiod`),
      filters: [{ name: 'ToAS 配置备份', extensions: ['ryiod'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    const target = result.filePath.toLowerCase().endsWith('.ryiod')
      ? result.filePath
      : `${result.filePath}.ryiod`
    try {
      const payload = buildBackupPayload()
      fs.writeFileSync(target, JSON.stringify(payload, null, 2), 'utf8')
      return {
        ok: true,
        path: target,
        dataCount: Object.keys(payload.dataFiles).length,
        layoutCount: Object.keys(payload.layoutFiles).length
      }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })
  ipcMain.handle('config:restore', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '恢复配置',
      properties: ['openFile'],
      filters: [{ name: 'ToAS 配置备份', extensions: ['ryiod'] }]
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }
    try {
      const content = fs.readFileSync(result.filePaths[0], 'utf8')
      const payload = JSON.parse(content)
      if (!payload || payload.app !== 'toas' || typeof payload.dataFiles !== 'object') {
        return { ok: false, error: '备份文件格式不正确' }
      }
      const dataDir = getDataDir()
      const layoutDir = getLayoutDir()
      fs.mkdirSync(dataDir, { recursive: true })
      fs.mkdirSync(layoutDir, { recursive: true })
      let dataCount = 0
      let layoutCount = 0
      for (const [name, text] of Object.entries(payload.dataFiles || {})) {
        if (!/\.ryiod$/i.test(name) || path.basename(name) !== name) continue
        if (typeof text !== 'string') continue
        writeFileAtomic(path.join(dataDir, name), text)
        dataCount += 1
      }
      for (const [name, text] of Object.entries(payload.layoutFiles || {})) {
        if (!/\.iolyt$/i.test(name) || path.basename(name) !== name) continue
        if (typeof text !== 'string') continue
        writeFileAtomic(path.join(layoutDir, name), text)
        layoutCount += 1
      }
      // 重新载入内存中的设置、事件、硬件清单与历史数据
      loadSettingsFile()
      loadEventsFile()
      loadBuildFile()
      loadHistoryFile()
      aiService.ensureFile()
      applyAutoStart()
      registerGlobalShortcuts()
      if (settings.localApiEnabled === false) await stopApiServer()
      else await startApiServer()
      if (settings.miniWidgetOpen) toggleMiniWindow(true)
      broadcastEvents()
      return { ok: true, dataCount, layoutCount, dataDir, layoutDir }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  ipcMain.handle('settings:pick-data-dir', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择数据目录',
      defaultPath: getDataDir(),
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }
    return { ok: true, path: result.filePaths[0] }
  })

  ipcMain.handle('settings:pick-layout-dir', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择布局目录',
      defaultPath: getLayoutDir(),
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }
    return { ok: true, path: result.filePaths[0] }
  })

  ipcMain.handle('layouts:list', () => buildLayoutState(ensureLayoutFile()))

  ipcMain.handle('layouts:load', (_event, name) => {
    const current = ensureLayoutFile()
    const state = buildLayoutState(sanitizeLayoutFileName(name) || current)
    settings = { ...settings, layoutFile: state.current }
    saveSettingsFile()
    return state
  })

  ipcMain.handle('layouts:save', (_event, name, layout) => {
    const current = ensureLayoutFile()
    const target = sanitizeLayoutFileName(name) || current
    try {
      fs.mkdirSync(getLayoutDir(), { recursive: true })
      writeLayoutFile(path.join(getLayoutDir(), target), layout)
    } catch (error) {
      return { ok: false, error: error.message }
    }
    settings = { ...settings, layoutFile: target }
    saveSettingsFile()
    return { ok: true, ...buildLayoutState(target) }
  })

  ipcMain.handle('layouts:create', () => {
    try {
      const dir = getLayoutDir()
      fs.mkdirSync(dir, { recursive: true })
      const existing = new Set(listLayoutFiles().map((file) => file.toLowerCase()))
      let index = 1
      while (existing.has(`layout${index}${LAYOUT_EXTENSION}`)) index += 1
      const name = `layout${index}${LAYOUT_EXTENSION}`
      // 新增布局默认全部为空白卡片
      const blank = Object.fromEntries(LAYOUT_SLOT_KEYS.map((key) => [key, 'empty']))
      writeLayoutFile(path.join(dir, name), blank)
      settings = { ...settings, layoutFile: name }
      saveSettingsFile()
      return { ok: true, ...buildLayoutState(name) }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  ipcMain.handle('layouts:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '导入布局',
      defaultPath: getLayoutDir(),
      properties: ['openFile'],
      filters: [{ name: 'IOnly 布局', extensions: ['iolyt'] }]
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }

    const source = result.filePaths[0]
    const layout = readLayoutFile(source)
    if (!layout) return { ok: false, error: '布局文件格式不正确' }

    try {
      const dir = getLayoutDir()
      fs.mkdirSync(dir, { recursive: true })
      const base = path.basename(source, path.extname(source))
      const existing = new Set(listLayoutFiles().map((file) => file.toLowerCase()))
      let name = sanitizeLayoutFileName(base) || DEFAULT_LAYOUT_FILE_NAME
      if (existing.has(name.toLowerCase())) {
        let index = 2
        while (existing.has(`${base}${index}${LAYOUT_EXTENSION}`.toLowerCase())) index += 1
        name = `${base}${index}${LAYOUT_EXTENSION}`
      }
      writeLayoutFile(path.join(dir, name), layout)
      settings = { ...settings, layoutFile: name }
      saveSettingsFile()
      return { ok: true, ...buildLayoutState(name) }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  ipcMain.handle('layouts:export', async (_event, name, layout) => {
    const defaultName = sanitizeLayoutFileName(name) || DEFAULT_LAYOUT_FILE_NAME
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '导出布局',
      defaultPath: path.join(getLayoutDir(), defaultName),
      filters: [{ name: 'IOnly 布局', extensions: ['iolyt'] }]
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }

    const target = result.filePath.toLowerCase().endsWith(LAYOUT_EXTENSION)
      ? result.filePath
      : `${result.filePath}${LAYOUT_EXTENSION}`
    try {
      writeLayoutFile(target, layout)
      return { ok: true, path: target }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  ipcMain.handle('quick-commands:get', () => loadQuickCommandsFile())

  ipcMain.handle('quick-commands:save', (_event, commands) => writeQuickCommandsFile(commands))

  ipcMain.handle('settings:relaunch-admin', async () => {
    if (await checkAdmin()) return { ok: true, already: true }
    if (!app.isPackaged) return { ok: false, error: '仅安装版支持以管理员身份重启' }
    // 先释放单实例锁，避免管理员新实例被锁拦截而启动失败
    try {
      app.releaseSingleInstanceLock()
    } catch {
      // 忽略
    }
    const started = await relaunchAsAdmin(['--elevated-attempt'])
    if (!started) {
      app.requestSingleInstanceLock()
      return { ok: false, error: '已取消管理员授权' }
    }
    setTimeout(() => app.exit(0), 500)
    return { ok: true }
  })

  ipcMain.handle('update:check', () => checkForUpdates())
  ipcMain.handle('update:download', () => downloadUpdateFile())
  ipcMain.handle('update:state', () => ({
    ok: true,
    currentVersion: getAppVersion(),
    pending: loadPendingUpdateState(),
    lastInstall: readUpdateResult()
  }))
  ipcMain.handle('update:install', async () => {
    const pending = loadPendingUpdateState()
    if (!pending?.installerPath) return { ok: false, error: '没有已下载的更新包' }
    if (!fs.existsSync(pending.installerPath)) return { ok: false, error: '更新包不存在，请重新下载' }
    if (process.platform !== 'win32') return { ok: false, error: '当前系统暂不支持自动安装更新' }
    if (!isPackagedInstall()) return { ok: false, error: '开发模式不会自动安装更新，请使用安装版' }
    if (updateQuitTimer) return { ok: true, version: pending.version }
    if (!scheduleUpdateInstallation()) return { ok: false, error: '无法启动更新安装任务，请重试或手动打开安装包' }
    const version = pending.version
    sendUpdateProgress({ phase: 'installing', percent: 80, version, message: '正在校验更新包并准备安装' })
    setTimeout(() => {
      sendUpdateProgress({ phase: 'installing', percent: 86, version, message: '正在后台准备安装任务' })
    }, 520)
    setTimeout(() => {
      sendUpdateProgress({ phase: 'installing', percent: 92, version, message: '正在关闭工具箱并启动安装程序' })
    }, 1050)
    setTimeout(() => {
      sendUpdateProgress({ phase: 'installing', percent: 96, version, message: '安装程序即将接管，完成后会自动打开新版本' })
    }, 1600)
    updateQuitTimer = setTimeout(() => {
      updateQuitTimer = null
      isQuitting = true
      app.quit()
    }, 2400)
    return { ok: true, version }
  })
  ipcMain.handle('update:open-installer', async () => {
    const pending = loadPendingUpdateState()
    if (!pending?.installerPath || !fs.existsSync(pending.installerPath)) {
      return { ok: false, error: '更新安装包不存在，请重新下载' }
    }
    try {
      const error = await shell.openPath(pending.installerPath)
      if (error) return { ok: false, error }
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error?.message || '无法打开安装包' }
    }
  })

  // ---------- SSH 远程服务器 ----------
  // 终端输出中的 ANSI 控制序列（标题栏 OSC、颜色 SGR 等）在纯文本面板中无法渲染，统一清洗
  const ANSI_PATTERN = /[\u001B\u009B][[\]()#;?]*(?:(?:(?:[a-zA-Z\d]*(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*)?\u0007)|(?:(?:\d{1,4}(?:[;:]\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~]))/g

  function sanitizeSshOutput(text) {
    return String(text)
      .replace(ANSI_PATTERN, '')
      .replace(/\u0007/g, '')
      // 兜底：清除未被完整匹配的 ESC / CSI 前导字符，避免终端出现乱码
      .replace(/[\u001B\u009B]/g, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '')
  }

  // 多标签终端：每个 sessionId 对应一条独立 SSH 连接
  const sshSessions = new Map()
  // 正在建立中的连接，关闭标签时可以立即取消，避免连接完成后变成孤立会话
  const pendingSshSessions = new Map()
  getSshStats = () => ({ active: sshSessions.size, pending: pendingSshSessions.size })

  function makeServerId() {
    return `srv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  }

  function normalizeForwards(list) {
    if (!Array.isArray(list)) return []
    return list
      .map((item) => ({
        localPort: Number(item?.localPort) || 0,
        remoteHost: String(item?.remoteHost || '127.0.0.1').trim() || '127.0.0.1',
        remotePort: Number(item?.remotePort) || 0
      }))
      .filter((item) => item.localPort >= 1 && item.localPort <= 65535 && item.remotePort >= 1 && item.remotePort <= 65535)
      .slice(0, 20)
  }

  function normalizeServer(input = {}) {
    const host = String(input.host || '').trim()
    return {
      id: String(input.id || '').trim() || makeServerId(),
      name: String(input.name || '').trim() || host || '未命名服务器',
      host,
      port: Number(input.port) || 22,
      username: String(input.username || 'root').trim() || 'root',
      password: String(input.password || ''),
      authType: input.authType === 'key' ? 'key' : 'password',
      privateKey: String(input.privateKey || ''),
      passphrase: String(input.passphrase || ''),
      keepAlive: input.keepAlive !== false,
      forwards: normalizeForwards(input.forwards)
    }
  }

  function loadServerConfig() {
    const data = readStoreFile(SERVER_CONFIG_FILE_NAME)
    const raw = Array.isArray(data.server) ? data.server[0] : null
    let servers = []
    let defaultId = ''
    let migrated = false
    if (raw && Array.isArray(raw.servers)) {
      servers = raw.servers.map((item) => normalizeServer(item)).filter((item) => item.host)
      defaultId = String(raw.defaultId || '')
    } else if (raw && (raw.host || raw.username)) {
      // 兼容旧版单服务器配置，并在读取时立即迁移为新格式
      servers = [normalizeServer({ ...raw, id: 'default', name: '默认服务器' })]
      defaultId = servers[0].id
      migrated = true
    }
    if (!servers.length) return { servers: [], defaultId: '' }
    if (!servers.some((item) => item.id === defaultId)) defaultId = servers[0].id
    const state = { servers, defaultId }
    if (migrated) saveServerConfigFile(state)
    return state
  }

  function saveServerConfigFile(state = {}) {
    const servers = (Array.isArray(state.servers) ? state.servers : [])
      .map((item) => normalizeServer(item))
      .filter((item) => item.host)
    let defaultId = String(state.defaultId || '')
    if (!servers.some((item) => item.id === defaultId)) defaultId = servers[0]?.id || ''
    const filePath = getDataFilePath(SERVER_CONFIG_FILE_NAME)
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true })
      const tempPath = `${filePath}.tmp`
      const content = { servers, defaultId }
      fs.writeFileSync(tempPath, serializeStoreSection('server', [content]), 'utf8')
      fs.renameSync(tempPath, filePath)
      return { ok: true, servers, defaultId, path: filePath }
    } catch (error) {
      console.error(`[Server] 保存 ${filePath} 失败: ${error.message}`)
      return { ok: false, error: error.message, path: filePath }
    }
  }

  // 连接成功后把实际使用的连接参数写回对应服务器（没有则新增）
  function rememberServerConnection(config = {}) {
    const state = loadServerConfig()
    const host = String(config.host || '').trim()
    if (!host) return state
    const matched = state.servers.find((item) => item.id && item.id === config.id)
      || state.servers.find((item) => item.host === host && item.username === (config.username || 'root'))
    const payload = {
      ...(matched || {}),
      ...config,
      host: host,
      id: matched?.id || config.id || '',
      name: matched?.name || config.name || ''
    }
    const normalized = normalizeServer(payload)
    const index = state.servers.findIndex((item) => item.id === normalized.id)
    if (index >= 0) state.servers[index] = normalized
    else state.servers.push(normalized)
    if (!state.defaultId) state.defaultId = normalized.id
    saveServerConfigFile(state)
    return loadServerConfig()
  }

  function getSshSession(sessionId) {
    if (sessionId && sshSessions.has(sessionId)) return sshSessions.get(sessionId)
    if (!sessionId) return sshSessions.values().next().value || null
    return null
  }

  function buildSshConnectOptions(config = {}) {
    const host = String(config.host || '').trim()
    const port = Number(config.port) || 22
    const username = String(config.username || 'root').trim() || 'root'
    const options = {
      host,
      port,
      username,
      readyTimeout: 15000,
      keepaliveInterval: config.keepAlive === false ? 0 : 15000,
      keepaliveCountMax: 3
    }
    if (config.authType === 'key' && String(config.privateKey || '').trim()) {
      options.privateKey = String(config.privateKey)
      if (config.passphrase) options.passphrase = String(config.passphrase)
    } else {
      options.password = String(config.password || '')
    }
    return options
  }

  function closeSshSession(sessionId) {
    const session = sessionId ? sshSessions.get(sessionId) : null
    const targets = session ? [session] : Array.from(sshSessions.values())
    for (const item of targets) {
      item.closed = true
      for (const localServer of item.localServers || []) {
        try {
          localServer.close()
        } catch {
          // 忽略关闭异常
        }
      }
      item.localServers = []
      closeSessionSftp(item)
      try {
        item.stream?.end()
      } catch {
        // 忽略关闭异常
      }
      try {
        item.client?.end()
      } catch {
        // 忽略关闭异常
      }
      if (item.sessionId) sshSessions.delete(item.sessionId)
    }
    const pendingTargets = sessionId
      ? (pendingSshSessions.has(sessionId) ? [pendingSshSessions.get(sessionId)] : [])
      : Array.from(pendingSshSessions.values())
    for (const item of pendingTargets) {
      item.closed = true
      pendingSshSessions.delete(item.sessionId)
      try {
        item.finish?.({ ok: false, error: '连接已取消', sessionId: item.sessionId })
      } catch {
        // 忽略回调异常
      }
      try {
        item.client?.end()
      } catch {
        // 忽略关闭异常
      }
      try {
        item.client?.destroy?.()
      } catch {
        // 忽略关闭异常
      }
    }
  }

  closeAllSshSessions = () => {
    closeSshSession(null)
  }

  function startPortForwards(client, session) {
    const statuses = []
    const localServers = []
    for (const rule of session.forwards || []) {
      const status = {
        localPort: rule.localPort,
        remoteHost: rule.remoteHost,
        remotePort: rule.remotePort,
        status: 'listening',
        error: ''
      }
      statuses.push(status)
      const server = net.createServer((socket) => {
        client.forwardOut('127.0.0.1', rule.localPort, rule.remoteHost, rule.remotePort, (error, stream) => {
          if (error) {
            socket.destroy()
            return
          }
          socket.pipe(stream).pipe(socket)
          socket.on('error', () => stream.destroy())
          stream.on('error', () => socket.destroy())
        })
      })
      server.on('error', (error) => {
        status.status = 'error'
        status.error = error.code === 'EADDRINUSE' ? '本地端口已被占用' : error.message
      })
      server.listen(rule.localPort, '127.0.0.1', () => {
        // 监听成功
      })
      localServers.push(server)
    }
    session.localServers = localServers
    return statuses
  }

  // 服务器监控：定时 TCP 探测延迟，并对已连接会话读取负载与内存
  const serverMonitorState = {}

  function tcpProbe(host, port, timeout = 3000) {
    return new Promise((resolve) => {
      const startedAt = Date.now()
      const socket = new net.Socket()
      let settled = false
      const done = (result) => {
        if (settled) return
        settled = true
        try {
          socket.destroy()
        } catch {
          // 忽略
        }
        resolve(result)
      }
      socket.setTimeout(timeout)
      socket.once('connect', () => done({ online: true, latency: Date.now() - startedAt }))
      socket.once('timeout', () => done({ online: false, latency: null, error: '连接超时' }))
      socket.once('error', (error) => done({ online: false, latency: null, error: error.code || error.message }))
      try {
        socket.connect(Number(port) || 22, host)
      } catch (error) {
        done({ online: false, latency: null, error: error.message })
      }
    })
  }

  function execOnClient(client, command, timeout = 5000) {
    return new Promise((resolve) => {
      let settled = false
      const finish = (result) => {
        if (settled) return
        settled = true
        resolve(result)
      }
      const timer = setTimeout(() => finish({ ok: false, error: '执行超时' }), timeout)
      try {
        client.exec(command, (error, stream) => {
          if (error) {
            clearTimeout(timer)
            finish({ ok: false, error: error.message })
            return
          }
          let output = ''
          stream.on('data', (chunk) => {
            output += chunk.toString()
          })
          stream.stderr.on('data', (chunk) => {
            output += chunk.toString()
          })
          stream.on('close', () => {
            clearTimeout(timer)
            finish({ ok: true, output })
          })
        })
      } catch (error) {
        clearTimeout(timer)
        finish({ ok: false, error: error.message })
      }
    })
  }

  async function readSshLoad(session) {
    const result = await execOnClient(
      session.client,
      'cat /proc/loadavg 2>/dev/null; free -m 2>/dev/null; df -P / 2>/dev/null | tail -n 1; cat /proc/uptime 2>/dev/null',
      5000
    )
    if (!result.ok) return null
    const lines = result.output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    const loadLine = lines.find((line) => /^[\d.]+\s+[\d.]+\s+[\d.]+/.test(line))
    const memLine = lines.find((line) => /^Mem:/i.test(line))
    const diskLine = lines.find((line) => /\s\d+%\s\//.test(line))
    const uptimeLine = lines.find((line) => /^\d+(?:\.\d+)?\s+\d+(?:\.\d+)?$/.test(line))
    const info = {}
    if (loadLine) {
      const parts = loadLine.split(/\s+/)
      info.load1 = Number(parts[0])
      info.load5 = Number(parts[1])
      info.load15 = Number(parts[2])
    }
    if (memLine) {
      const parts = memLine.split(/\s+/)
      const total = Number(parts[1])
      const used = Number(parts[2])
      if (total > 0) info.memUsage = Math.min(100, Math.max(0, Math.round((used / total) * 100)))
    }
    if (diskLine) {
      const parts = diskLine.split(/\s+/)
      const percent = Number(String(parts[4] || '').replace('%', ''))
      if (Number.isFinite(percent)) info.diskUsage = Math.min(100, Math.max(0, Math.round(percent)))
    }
    if (uptimeLine) {
      const seconds = Number(uptimeLine.split(/\s+/)[0])
      if (Number.isFinite(seconds)) info.uptimeSeconds = Math.max(0, Math.round(seconds))
    }
    return info
  }

  async function refreshServerMonitor() {
    const state = loadServerConfig()
    const servers = state.servers || []
    const tasks = servers.map(async (server) => {
      const probe = await tcpProbe(server.host, server.port)
      const entry = {
        id: server.id,
        name: server.name,
        host: server.host,
        port: server.port,
        online: probe.online,
        latency: probe.latency,
        error: probe.error || '',
        load1: null,
        load5: null,
        load15: null,
        memUsage: null,
        diskUsage: null,
        uptimeSeconds: null,
        lastCheck: Date.now()
      }
      if (probe.online) {
        const session = Array.from(sshSessions.values()).find(
          (item) => item.serverId === server.id || (item.host === server.host && item.port === server.port)
        )
        if (session && session.client) {
          const load = await readSshLoad(session)
          if (load) {
            if (Number.isFinite(load.load1)) entry.load1 = load.load1
            if (Number.isFinite(load.load5)) entry.load5 = load.load5
            if (Number.isFinite(load.load15)) entry.load15 = load.load15
            if (Number.isFinite(load.memUsage)) entry.memUsage = load.memUsage
            if (Number.isFinite(load.diskUsage)) entry.diskUsage = load.diskUsage
            if (Number.isFinite(load.uptimeSeconds)) entry.uptimeSeconds = load.uptimeSeconds
          }
        }
      }
      serverMonitorState[server.id] = entry
      return entry
    })
    await Promise.all(tasks)
    // 清理已删除服务器
    const validIds = new Set(servers.map((server) => server.id))
    for (const id of Object.keys(serverMonitorState)) {
      if (!validIds.has(id)) delete serverMonitorState[id]
    }
    return cloneList(Object.values(serverMonitorState))
  }

  ipcMain.handle('server:monitor-get', () => cloneList(Object.values(serverMonitorState)))
  ipcMain.handle('server:monitor-refresh', () => refreshServerMonitor())

  ipcMain.handle('ssh:pick-key-file', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择私钥文件',
      properties: ['openFile'],
      filters: [
        { name: '私钥文件', extensions: ['pem', 'key', 'ppk', 'id_rsa', 'id_ed25519', '*'] },
        { name: '所有文件', extensions: ['*'] }
      ]
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }
    try {
      const content = fs.readFileSync(result.filePaths[0], 'utf8')
      return { ok: true, path: result.filePaths[0], content }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  // ---------- SFTP 文件浏览与上传下载 ----------
  function closeSessionSftp(session) {
    if (!session) return
    const sftp = session.sftp
    session.sftp = null
    session.sftpPromise = null
    session.dirCache?.clear?.()
    session.dirPending?.clear?.()
    if (sftp) {
      try {
        sftp.end()
      } catch {
        // 忽略关闭异常
      }
    }
  }

  // 复用每个 SSH 会话的持久 SFTP 通道，避免每次补全/浏览都重新握手
  function getSessionSftp(session) {
    if (!session?.client) return Promise.resolve({ ok: false, error: '尚未连接服务器' })
    if (session.sftp) return Promise.resolve({ ok: true, sftp: session.sftp })
    if (session.sftpPromise) return session.sftpPromise
    session.sftpPromise = new Promise((resolve) => {
      try {
        session.client.sftp((error, sftp) => {
          session.sftpPromise = null
          if (error) {
            resolve({ ok: false, error: error.message || '打开 SFTP 失败' })
            return
          }
          if (session.closed) {
            try {
              sftp.end()
            } catch {
              // 忽略关闭异常
            }
            resolve({ ok: false, error: '连接已关闭' })
            return
          }
          session.sftp = sftp
          const reset = () => {
            if (session.sftp === sftp) session.sftp = null
          }
          sftp.on('close', reset)
          sftp.on('end', reset)
          sftp.on('error', reset)
          resolve({ ok: true, sftp })
        })
      } catch (error) {
        session.sftpPromise = null
        resolve({ ok: false, error: error?.message || '打开 SFTP 失败' })
      }
    })
    return session.sftpPromise
  }

  async function withSftp(sessionId, handler) {
    const session = getSshSession(sessionId)
    if (!session?.client) return { ok: false, error: '尚未连接服务器' }
    const opened = await getSessionSftp(session)
    if (!opened.ok) return { ok: false, error: opened.error }
    try {
      return await handler(opened.sftp)
    } catch (error) {
      return { ok: false, error: error?.message || String(error) }
    }
  }

  ipcMain.handle('sftp:list', (_event, sessionId, remotePath = '') => {
    return withSftp(sessionId, (sftp) => {
      return new Promise((resolve) => {
        const readDir = (target) => {
          sftp.readdir(target, (error, list) => {
            if (error) {
              resolve({ ok: false, error: error.message || '读取远端目录失败' })
              return
            }
            const entries = (Array.isArray(list) ? list : [])
              .filter((entry) => entry.filename && entry.filename !== '.' && entry.filename !== '..')
              .map((entry) => {
                const isDir = entry.attrs?.isDirectory?.() || entry.attrs?.modeType === 'd' || String(entry.longname || '').startsWith('d')
                return {
                  name: entry.filename,
                  path: path.posix.join(target, entry.filename),
                  isDir: Boolean(isDir),
                  size: Number(entry.attrs?.size) || 0,
                  mtime: Number(entry.attrs?.mtime) ? Number(entry.attrs.mtime) * 1000 : 0
                }
              })
              .sort((a, b) => (a.isDir === b.isDir ? a.name.localeCompare(b.name) : a.isDir ? -1 : 1))
            resolve({ ok: true, path: target, entries })
          })
        }
        const wanted = String(remotePath || '').trim()
        if (wanted) {
          readDir(wanted)
        } else {
          sftp.realpath('.', (error, absPath) => {
            readDir(!error && absPath ? absPath : '.')
          })
        }
      })
    })
  })

  ipcMain.handle('sftp:download', async (_event, sessionId, remotePath) => {
    const remote = String(remotePath || '').trim()
    if (!remote) return { ok: false, error: '未选择文件' }
    const result = await dialog.showSaveDialog(mainWindow, {
      title: '下载文件',
      defaultPath: path.join(app.getPath('downloads'), path.posix.basename(remote))
    })
    if (result.canceled || !result.filePath) return { ok: false, canceled: true }
    return withSftp(sessionId, (sftp) => {
      return new Promise((resolve) => {
        const readStream = sftp.createReadStream(remote)
        const writeStream = fs.createWriteStream(result.filePath)
        let done = false
        const finish = (res) => {
          if (done) return
          done = true
          resolve(res)
        }
        readStream.on('error', (error) => {
          writeStream.destroy()
          finish({ ok: false, error: error.message || '下载失败' })
        })
        writeStream.on('error', (error) => {
          readStream.destroy()
          finish({ ok: false, error: error.message || '写入本地文件失败' })
        })
        writeStream.on('finish', () => finish({ ok: true, path: result.filePath }))
        readStream.pipe(writeStream)
      })
    })
  })

  ipcMain.handle('sftp:upload', async (_event, sessionId, remoteDir) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: '选择要上传的文件',
      properties: ['openFile', 'multiSelections']
    })
    if (result.canceled || !result.filePaths.length) return { ok: false, canceled: true }
    const uploadResult = await withSftp(sessionId, async (sftp) => {
      const uploaded = []
      const failed = []
      for (const filePath of result.filePaths) {
        const remote = path.posix.join(String(remoteDir || '.'), path.basename(filePath))
        const item = await new Promise((resolve) => {
          let done = false
          const finish = (res) => {
            if (done) return
            done = true
            resolve(res)
          }
          const readStream = fs.createReadStream(filePath)
          const writeStream = sftp.createWriteStream(remote)
          readStream.on('error', (error) => {
            writeStream.destroy()
            finish({ ok: false, error: error.message })
          })
          writeStream.on('error', (error) => {
            readStream.destroy()
            finish({ ok: false, error: error.message })
          })
          writeStream.on('finish', () => finish({ ok: true }))
          readStream.pipe(writeStream)
        })
        if (item.ok) uploaded.push(remote)
        else failed.push({ path: filePath, error: item.error })
      }
      return { ok: failed.length === 0, uploaded, failed }
    })
    getSshSession(sessionId)?.dirCache?.clear?.()
    return uploadResult
  })

  ipcMain.handle('sftp:mkdir', (_event, sessionId, remotePath) => {
    const target = String(remotePath || '').trim()
    if (!target) return Promise.resolve({ ok: false, error: '目录名不能为空' })
    return withSftp(sessionId, (sftp) => new Promise((resolve) => {
      sftp.mkdir(target, (error) => {
        if (error) resolve({ ok: false, error: error.message || '创建目录失败' })
        else resolve({ ok: true, path: target })
      })
    })).then((result) => {
      getSshSession(sessionId)?.dirCache?.clear?.()
      return result
    })
  })

  ipcMain.handle('sftp:delete', (_event, sessionId, remotePath, isDir = false) => {
    const target = String(remotePath || '').trim()
    if (!target) return Promise.resolve({ ok: false, error: '路径不能为空' })
    return withSftp(sessionId, (sftp) => new Promise((resolve) => {
      const callback = (error) => {
        if (error) resolve({ ok: false, error: error.message || '删除失败' })
        else resolve({ ok: true })
      }
      if (isDir) sftp.rmdir(target, callback)
      else sftp.unlink(target, callback)
    })).then((result) => {
      getSshSession(sessionId)?.dirCache?.clear?.()
      return result
    })
  })

  ipcMain.handle('snippets:get', () => loadSnippets())
  ipcMain.handle('snippets:save', (_event, snippets = []) => {
    const list = (Array.isArray(snippets) ? snippets : [])
      .filter((item) => item && typeof item === 'object')
      .map((item) => ({
        id: String(item.id || `snip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`),
        name: String(item.name || '').slice(0, 80),
        command: String(item.command || '').slice(0, 4000)
      }))
      .filter((item) => item.command.trim())
      .slice(0, 100)
    const ok = writeSimpleList(SNIPPETS_FILE_NAME, 'snippets', list)
    return { ok, snippets: list }
  })

  // 多服务器批量执行：短连接逐台执行命令并汇总输出
  ipcMain.handle('ssh:batch-exec', async (_event, payload = {}) => {
    const ids = Array.isArray(payload.serverIds) ? payload.serverIds.map((id) => String(id)) : []
    const command = String(payload.command || '').trim()
    if (!command) return { ok: false, error: '命令不能为空' }
    if (!ids.length) return { ok: false, error: '请选择至少一台服务器' }
    const state = loadServerConfig()
    const targets = state.servers.filter((server) => ids.includes(server.id))
    if (!targets.length) return { ok: false, error: '未找到所选服务器' }

    let Client
    try {
      ;({ Client } = require('ssh2'))
    } catch (error) {
      return { ok: false, error: `SSH 模块加载失败：${error.message}` }
    }

    const runOne = (server) =>
      new Promise((resolve) => {
        const startedAt = Date.now()
        const client = new Client()
        let settled = false
        const finish = (result) => {
          if (settled) return
          settled = true
          try {
            client.end()
          } catch {
            // 忽略关闭异常
          }
          resolve({ serverId: server.id, name: server.name, host: server.host, elapsed: Date.now() - startedAt, ...result })
        }
        const timer = setTimeout(() => finish({ ok: false, error: '连接或执行超时' }), 25000)
        client.on('ready', () => {
          client.exec(command, (error, stream) => {
            if (error) {
              clearTimeout(timer)
              finish({ ok: false, error: error.message })
              return
            }
            let output = ''
            stream.on('data', (chunk) => {
              output += chunk.toString()
            })
            stream.stderr.on('data', (chunk) => {
              output += chunk.toString()
            })
            stream.on('close', () => {
              clearTimeout(timer)
              finish({ ok: true, output: output.slice(0, 20000) })
            })
          })
        })
        client.on('error', (error) => {
          clearTimeout(timer)
          finish({ ok: false, error: error.message })
        })
        try {
          client.connect(buildSshConnectOptions({ ...server, keepAlive: false }))
        } catch (error) {
          clearTimeout(timer)
          finish({ ok: false, error: error.message })
        }
      })

    const results = await Promise.all(targets.map((server) => runOne(server)))
    return { ok: true, results, command }
  })

  // 远程命令历史保存在数据目录的 historycmd.ryiod 中，最多保留 50 条
  function loadCommandHistory() {
    const data = readStoreFile(HISTORY_CMD_FILE_NAME)
    const items = Array.isArray(data.historycmd) ? data.historycmd : []
    const commands = items
      .map((item) => (typeof item === 'string' ? item : item && item.command))
      .filter((item) => typeof item === 'string' && item.trim())
    return commands.slice(-HISTORY_CMD_LIMIT)
  }

  function saveCommandHistory(list = []) {
    const commands = []
    for (const item of Array.isArray(list) ? list : []) {
      const command = String(item ?? '')
      if (!command.trim()) continue
      if (commands[commands.length - 1] === command) continue
      commands.push(command)
    }
    const trimmed = commands.slice(-HISTORY_CMD_LIMIT)
    writeFileAtomic(
      getDataFilePath(HISTORY_CMD_FILE_NAME),
      serializeStoreSection('historycmd', trimmed.map((command) => ({ command })))
    )
    return trimmed
  }

  ipcMain.handle('server-config:get', () => loadServerConfig())
  ipcMain.handle('server-config:save', (_event, server = {}) => {
    const state = loadServerConfig()
    const existing = state.servers.find((item) => item.id && item.id === server.id)
    // 已有服务器只更新提交的字段，保留原来的名称
    const incoming = normalizeServer(existing ? { ...existing, ...server } : server)
    if (!incoming.host) return { ok: false, error: '请填写服务器 IP 或域名' }
    const index = state.servers.findIndex((item) => item.id === incoming.id)
    if (index >= 0) state.servers[index] = incoming
    else state.servers.push(incoming)
    if (!state.defaultId) state.defaultId = incoming.id
    const result = saveServerConfigFile(state)
    return { ...result, savedId: incoming.id }
  })
  ipcMain.handle('server-config:delete', (_event, id) => {
    const state = loadServerConfig()
    const targetId = String(id || '')
    state.servers = state.servers.filter((item) => item.id !== targetId)
    if (state.defaultId === targetId) state.defaultId = state.servers[0]?.id || ''
    return saveServerConfigFile(state)
  })
  ipcMain.handle('server-config:set-default', (_event, id) => {
    const state = loadServerConfig()
    const targetId = String(id || '')
    if (!state.servers.some((item) => item.id === targetId)) {
      return { ok: false, error: '服务器不存在' }
    }
    state.defaultId = targetId
    return saveServerConfigFile(state)
  })

  ipcMain.handle('ssh:history-get', () => loadCommandHistory())
  ipcMain.handle('ssh:history-add', (_event, command) => {
    const list = loadCommandHistory()
    const text = String(command ?? '')
    if (text.trim()) list.push(text)
    return saveCommandHistory(list)
  })

  ipcMain.handle('ssh:connect', async (event, config = {}) => {
    const sessionId = String(config.sessionId || `ssh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`)
    closeSshSession(sessionId)
    const savedState = loadServerConfig()
    const saved = savedState.servers.find((item) => item.id && item.id === config.id) || {}
    const merged = { ...saved, ...config }
    const host = String(merged.host || '').trim()
    const port = Number(merged.port) || 22
    const username = String(merged.username || 'root').trim() || 'root'
    const password = String(merged.password || '')
    const authType = merged.authType === 'key' ? 'key' : 'password'
    const privateKey = String(merged.privateKey || '')
    const passphrase = String(merged.passphrase || '')
    const keepAlive = merged.keepAlive !== false && settings.sshKeepAlive !== false
    const forwards = normalizeForwards(merged.forwards)
    if (!host) return { ok: false, error: '请填写服务器 IP 或域名' }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { ok: false, error: '端口需在 1-65535 之间' }
    }
    if (authType === 'key' && !privateKey.trim()) {
      return { ok: false, error: '请填写或选择私钥内容' }
    }

    let Client
    try {
      ;({ Client } = require('ssh2'))
    } catch (error) {
      return { ok: false, error: `SSH 模块加载失败：${error.message}` }
    }

    return new Promise((resolve) => {
      const client = new Client()
      const session = {
        sessionId,
        client,
        stream: null,
        serverId: merged.id || '',
        name: merged.name || host,
        host,
        port,
        sender: event.sender,
        forwards,
        localServers: [],
        cwd: '',
        home: '',
        commands: null,
        commandsLoading: null,
        sftp: null,
        sftpPromise: null,
        dirCache: new Map(),
        dirPending: new Map(),
        closed: false
      }
      let settled = false
      const finish = (result) => {
        if (settled) return
        settled = true
        resolve(result)
      }
      session.finish = finish
      pendingSshSessions.set(sessionId, session)
      const notifyClosed = () => {
        if (session.closed) return
        session.closed = true
        if (sshSessions.get(sessionId) === session) sshSessions.delete(sessionId)
        for (const localServer of session.localServers || []) {
          try {
            localServer.close()
          } catch {
            // 忽略关闭异常
          }
        }
        session.localServers = []
        closeSessionSftp(session)
        if (!event.sender.isDestroyed()) event.sender.send('ssh:closed', { sessionId })
      }

      client.on('ready', () => {
        if (session.closed) {
          try {
            client.end()
          } catch {
            // 忽略关闭异常
          }
          return
        }
        // 打开持久 shell，保持 cd、环境变量等会话状态
        client.shell({ term: 'xterm-256color', cols: 120, rows: 32 }, async (error, stream) => {
          pendingSshSessions.delete(sessionId)
          if (session.closed) {
            try {
              stream?.close?.()
            } catch {
              // 忽略关闭异常
            }
            try {
              client.end()
            } catch {
              // 忽略关闭异常
            }
            return
          }
          if (error) {
            finish({ ok: false, error: error.message })
            try {
              client.end()
            } catch {
              // 忽略关闭异常
            }
            return
          }
          const sender = event.sender
          session.stream = stream
          sshSessions.set(sessionId, session)
          rememberServerConnection({
            id: merged.id,
            name: merged.name,
            host,
            port,
            username,
            password,
            authType,
            privateKey,
            passphrase,
            keepAlive,
            forwards
          })
          const forwardStatuses = startPortForwards(client, session)

          stream.on('data', (chunk) => {
            if (!sender.isDestroyed()) sender.send('ssh:output', { sessionId, data: sanitizeSshOutput(chunk.toString()) })
          })
          stream.stderr.on('data', (chunk) => {
            if (!sender.isDestroyed()) sender.send('ssh:output', { sessionId, data: sanitizeSshOutput(chunk.toString()) })
          })
          stream.on('close', () => {
            notifyClosed()
          })
          // 与目录探测并行建立持久 SFTP 通道，减少首次 Tab 补全等待
          getSessionSftp(session)
          await initSshSessionLocation(session)
          // 后台预热 SFTP 目录与命令列表，首次 Tab 补全无需等待握手
          warmCompletionCaches(session)
          finish({ ok: true, sessionId, forwards: forwardStatuses, cwd: session.cwd, home: session.home })
        })
      })
      client.on('error', (error) => {
        pendingSshSessions.delete(sessionId)
        finish({ ok: false, error: error.message, sessionId })
      })
      client.on('close', () => {
        pendingSshSessions.delete(sessionId)
        if (sshSessions.get(sessionId) === session) {
          notifyClosed()
        }
        finish({ ok: false, error: '连接已关闭', sessionId })
      })

      try {
        client.connect(
          buildSshConnectOptions({ host, port, username, password, authType, privateKey, passphrase, keepAlive })
        )
      } catch (error) {
        finish({ ok: false, error: error.message, sessionId })
      }
    })
  })

  // 直接写入原始字符（Ctrl+C 等控制字符），不追加换行
  ipcMain.handle('ssh:input', async (_event, sessionId, data) => {
    if (data === undefined) {
      data = sessionId
      sessionId = null
    }
    const text = String(data ?? '')
    if (!text) return { ok: false, error: '内容为空' }
    const session = getSshSession(sessionId)
    if (!session?.stream) return { ok: false, error: '尚未连接服务器' }
    try {
      session.stream.write(text)
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  ipcMain.handle('ssh:exec', async (_event, sessionId, command) => {
    if (command === undefined) {
      command = sessionId
      sessionId = null
    }
    const text = String(command ?? '')
    if (!text.trim()) return { ok: false, error: '命令不能为空' }
    const session = getSshSession(sessionId)
    if (!session?.stream) return { ok: false, error: '尚未连接服务器' }
    try {
      session.stream.write(`${text}\n`)
      // 可能修改目录内容的命令执行后清掉补全缓存，避免看到过期文件列表
      if (/\b(?:mkdir|rmdir|touch|rm|mv|cp|ln|tee|tar|unzip|wget|curl)\b|(^|\s)\d?>>?/.test(text)) {
        session.dirCache?.clear?.()
      }
      const previousCwd = session.cwd
      session.cwd = updateCwdFromCommand(session.cwd, session.home, text)
      if (session.cwd !== previousCwd && session.cwd) warmSftpDir(session, session.cwd)
      return { ok: true, cwd: session.cwd }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  async function initSshSessionLocation(session) {
    if (!session?.client) return
    const result = await execOnClient(session.client, 'pwd; echo "$HOME"', 4000)
    const lines = result.ok
      ? String(result.output || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
      : []
    const pwd = lines.find((line) => line.startsWith('/'))
    const home = lines.filter((line) => line.startsWith('/')).pop()
    if (pwd) session.cwd = pwd
    if (home) session.home = home
    if (!session.home) session.home = session.cwd || '/'
    if (!session.cwd) session.cwd = session.home
  }

  const SFTP_DIR_CACHE_TTL = 20000
  const SFTP_DIR_CACHE_LIMIT = 200

  async function listSftpDir(session, remoteDir) {
    const target = String(remoteDir || '/')
    if (!session?.dirCache) session.dirCache = new Map()
    if (!session.dirPending) session.dirPending = new Map()
    const cached = session.dirCache.get(target)
    if (cached && Date.now() - cached.at < SFTP_DIR_CACHE_TTL) return cached.result
    const pending = session.dirPending.get(target)
    if (pending) return pending
    const task = (async () => {
      const opened = await getSessionSftp(session)
      if (!opened.ok) return { ok: false, error: opened.error }
      return await new Promise((resolve) => {
        opened.sftp.readdir(target, (error, list) => {
          if (error) {
            resolve({ ok: false, error: error.message || '读取目录失败' })
            return
          }
          const entries = (Array.isArray(list) ? list : [])
            .filter((entry) => entry.filename && entry.filename !== '.' && entry.filename !== '..')
            .map((entry) => ({
              name: entry.filename,
              isDir: Boolean(
                entry.attrs?.isDirectory?.() ||
                entry.attrs?.modeType === 'd' ||
                String(entry.longname || '').startsWith('d')
              )
            }))
          resolve({ ok: true, entries })
        })
      })
    })()
      .then((result) => {
        session.dirPending.delete(target)
        if (result?.ok) {
          session.dirCache.set(target, { at: Date.now(), result })
          if (session.dirCache.size > SFTP_DIR_CACHE_LIMIT) {
            let oldestKey = ''
            let oldestAt = Infinity
            for (const [key, value] of session.dirCache) {
              if (value.at < oldestAt) {
                oldestAt = value.at
                oldestKey = key
              }
            }
            if (oldestKey) session.dirCache.delete(oldestKey)
          }
        }
        return result
      })
      .catch((error) => {
        session.dirPending.delete(target)
        return { ok: false, error: error?.message || '读取目录失败' }
      })
    session.dirPending.set(target, task)
    return task
  }

  function warmSftpDir(session, dir) {
    if (!session?.client || session.closed || !dir) return
    listSftpDir(session, dir).catch(() => {})
  }

  function warmCompletionCaches(session) {
    if (!session?.client || session.closed) return
    warmSftpDir(session, session.cwd || session.home || '/')
    getSessionCommands(session).catch(() => {})
  }

  async function getSessionCommands(session) {
    if (Array.isArray(session.commands)) return session.commands
    if (session.commandsLoading) return session.commandsLoading
    session.commandsLoading = (async () => {
      const result = await execOnClient(
        session.client,
        '(command -v compgen >/dev/null 2>&1 && compgen -c) || ls -1 /usr/bin /bin /usr/local/bin /usr/sbin 2>/dev/null',
        4000
      )
      const seen = new Set()
      const list = []
      if (result.ok) {
        for (const line of String(result.output || '').split(/\r?\n/)) {
          const name = line.trim()
          if (!name || /\s/.test(name) || !/^[\w.+-]+$/.test(name) || seen.has(name)) continue
          seen.add(name)
          list.push(name)
          if (list.length >= 4000) break
        }
      }
      session.commands = list
      session.commandsLoading = null
      return list
    })()
    return session.commandsLoading
  }

  // 解析当前输入 token 对应的远程目录与名称前缀（补全和输入时预取共用）
  function resolvePathCompletionContext(session, info) {
    const home = session.home || session.cwd || '/'
    const cwd = session.cwd || home
    const token = info.token
    const commandName = info.command || ''
    const cdOnly = commandName === 'cd' || commandName === 'pushd'
    let typedDirPart = ''
    let namePart = token
    let baseDir = cwd
    if (token === '~') {
      typedDirPart = '~/'
      namePart = ''
      baseDir = home
    } else if (token.startsWith('~/')) {
      const rest = token.slice(2)
      const index = rest.lastIndexOf('/')
      const dirRest = index >= 0 ? rest.slice(0, index + 1) : ''
      namePart = index >= 0 ? rest.slice(index + 1) : rest
      typedDirPart = `~/${dirRest}`
      baseDir = path.posix.resolve(home, dirRest || '.')
    } else {
      const index = token.lastIndexOf('/')
      if (index >= 0) {
        typedDirPart = token.slice(0, index + 1)
        namePart = token.slice(index + 1)
        baseDir = typedDirPart.startsWith('/')
          ? path.posix.normalize(typedDirPart)
          : path.posix.resolve(cwd, typedDirPart || '.')
      }
    }
    if (!baseDir) baseDir = '/'
    return { home, cwd, token, cdOnly, typedDirPart, namePart, baseDir }
  }

  // 输入停顿期间提前预读目录，正式 Tab 补全时尽量直接命中缓存
  async function prefetchSshInput(session, line) {
    const info = parseCompletionInput(String(line || ''))
    if (info.isCurrentFirstToken) {
      if (info.token && !info.token.includes('/')) getSessionCommands(session).catch(() => {})
      return { ok: true }
    }
    if (!session.cwd) await initSshSessionLocation(session)
    const ctx = resolvePathCompletionContext(session, info)
    listSftpDir(session, ctx.baseDir)
      .then((listed) => {
        if (!listed?.ok || !ctx.namePart) return
        const allowHidden = ctx.namePart.startsWith('.')
        const matchDirs = (caseInsensitive) => {
          const lower = ctx.namePart.toLowerCase()
          return listed.entries.filter((entry) => {
            if (!entry.isDir) return false
            if (!allowHidden && entry.name.startsWith('.')) return false
            const name = caseInsensitive ? entry.name.toLowerCase() : entry.name
            return name.startsWith(caseInsensitive ? lower : ctx.namePart)
          })
        }
        let dirs = matchDirs(false)
        if (!dirs.length) dirs = matchDirs(true)
        if (dirs.length === 1) {
          warmSftpDir(session, path.posix.join(ctx.baseDir, dirs[0].name))
        }
      })
      .catch(() => {})
    return { ok: true }
  }

  async function completeSshInput(session, line) {
    const text = String(line || '')
    const info = parseCompletionInput(text)
    if (!session.cwd) await initSshSessionLocation(session)
    const empty = {
      ok: true,
      start: info.start,
      end: info.end,
      token: info.rawToken,
      quote: info.quote,
      kind: 'path',
      candidates: [],
      common: info.rawToken
    }
    if (info.isCurrentFirstToken) {
      const prefix = info.token
      if (!prefix || prefix.startsWith('-') || prefix.includes('/')) return empty
      const commands = await getSessionCommands(session)
      let matches = commands.filter((name) => name.startsWith(prefix))
      if (!matches.length && prefix) {
        const lower = prefix.toLowerCase()
        matches = commands.filter((name) => name.toLowerCase().startsWith(lower))
      }
      matches.sort((left, right) => left.localeCompare(right))
      const candidates = matches.slice(0, 80).map((name) => ({
        value: quoteCompletionValue(name, info.quote),
        label: name,
        name,
        isDir: false,
        kind: 'command'
      }))
      const common = longestCommonPrefix(candidates.map((item) => item.value))
      return {
        ...empty,
        kind: 'command',
        candidates,
        common: common.length > info.rawToken.length ? common : info.rawToken
      }
    }

    const { typedDirPart, namePart, baseDir, cdOnly } = resolvePathCompletionContext(session, info)
    const listed = await listSftpDir(session, baseDir)
    if (!listed?.ok) return empty
    let entries = listed.entries.filter((entry) => entry.name.startsWith(namePart))
    if (!entries.length && namePart) {
      const lower = namePart.toLowerCase()
      entries = listed.entries.filter((entry) => entry.name.toLowerCase().startsWith(lower))
    }
    if (!namePart.startsWith('.')) entries = entries.filter((entry) => !entry.name.startsWith('.'))
    if (cdOnly) entries = entries.filter((entry) => entry.isDir)
    entries.sort((left, right) =>
      left.isDir === right.isDir ? left.name.localeCompare(right.name) : left.isDir ? -1 : 1
    )
    const limitedEntries = entries.slice(0, 200)
    const candidates = limitedEntries.map((entry) => {
      const suffix = entry.isDir ? '/' : ''
      const unquoted = `${typedDirPart}${entry.name}${suffix}`
      return {
        value: quoteCompletionValue(unquoted, info.quote),
        label: `${entry.name}${suffix}`,
        name: entry.name,
        isDir: entry.isDir,
        kind: entry.isDir ? 'dir' : 'file'
      }
    })
    // 只有一个目录候选时用户大概率会继续 Tab 进入，提前预读下一层目录
    if (limitedEntries.length === 1 && limitedEntries[0].isDir) {
      warmSftpDir(session, path.posix.join(baseDir, limitedEntries[0].name))
    }
    const common = longestCommonPrefix(candidates.map((item) => item.value))
    return {
      ...empty,
      kind: 'path',
      candidates,
      common: common.length > info.rawToken.length ? common : info.rawToken
    }
  }

  ipcMain.handle('ssh:complete', async (_event, sessionId, line) => {
    try {
      const session = getSshSession(String(sessionId || ''))
      if (!session?.client) return { ok: false, error: '尚未连接服务器' }
      return await completeSshInput(session, line)
    } catch (error) {
      return { ok: false, error: error?.message || '补全失败' }
    }
  })

  ipcMain.handle('ssh:prefetch', async (_event, sessionId, line) => {
    try {
      const session = getSshSession(String(sessionId || ''))
      if (!session?.client) return { ok: false }
      return await prefetchSshInput(session, line)
    } catch {
      return { ok: false }
    }
  })

  ipcMain.handle('ssh:disconnect', (_event, sessionId) => {
    if (sessionId) closeSshSession(String(sessionId))
    else closeAllSshSessions()
    return { ok: true }
  })

  ipcMain.on('window:minimize', () => mainWindow?.minimize())
  ipcMain.on('window:toggle-maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize()
    } else {
      mainWindow.maximize()
    }
  })
  ipcMain.on('window:close', () => mainWindow?.close())
  ipcMain.on('window:toggle-devtools', () => mainWindow?.webContents.toggleDevTools())
  ipcMain.on('window:enter-fullscreen', () => mainWindow?.setFullScreen(true))
  ipcMain.on('window:exit-fullscreen', () => mainWindow?.setFullScreen(false))
  ipcMain.on('window:toggle-fullscreen', () => {
    if (!mainWindow) return
    mainWindow.setFullScreen(!mainWindow.isFullScreen())
  })

  ipcMain.on('app:relaunch', () => {
    app.relaunch()
    app.exit(0)
  })
  ipcMain.on('app:quit', () => app.quit())

  // 系统状态采样与本地接口
  sampleStatus()
  statusTimer = setInterval(sampleStatus, 2500)
  startApiServer().catch(() => {})
  collectHardwareInfo().catch(() => {})
  collectTelemetry()
  // CPU/GPU 频率与温度每 2.5 秒刷新一次
  setInterval(collectTelemetry, 2500)
  collectSystemExtras()
  setInterval(collectSystemExtras, 5000)

  // 加载事件、设置并启动全局事件调度
  loadSettingsFile()
  migrateLegacyStoreFiles()
  loadHistoryFile()
  ensureDiyDefaultFiles()
  loadEventsFile()
  aiService.ensureFile()
  // 清理旧版本遗留的调试日志，仅保留错误级日志 error.log
  try {
    const logsDir = path.join(app.getPath('userData'), 'logs')
    if (fs.existsSync(logsDir)) {
      for (const entry of fs.readdirSync(logsDir)) {
        if (!/^error\.log(\.\d+)?$/i.test(entry)) {
          fs.rmSync(path.join(logsDir, entry), { recursive: true, force: true })
        }
      }
    }
  } catch {
    // 清理失败不影响启动
  }
  loadBuildFile()
  applyAutoStart()
  startEventScheduler()
  startConditionChecker()

  // 自动存储首次写入并每 10 秒刷新一次
  writeInformationFile()
  storeTimer = setInterval(writeInformationFile, STORE_INTERVAL_MS)

  createWindow()
  createTray()
  registerGlobalShortcuts()
  startClipboardWatcher()
  ensureMiniWindow()
  if (settings.miniWidgetOpen) toggleMiniWindow(true)
  if (settings.screenshotHotkeysEnabled !== false) {
    setTimeout(() => {
      if (isQuitting) return
      prewarmScreenshotHelper()
      prewarmCaptureOverlay()
    }, 400)
  }
  refreshServerMonitor().catch(() => {})
  serverMonitorTimer = setInterval(() => {
    refreshServerMonitor().catch(() => {})
  }, 15000)

  // P2P 远程：局域网设备发现、远程文件访问与桌面控制
  p2pService = startP2P({
    dataDir: getDataDir(),
    version: getAppVersion(),
    getWindow: () => mainWindow
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  isQuitting = true
})

app.on('will-quit', () => {
  if (statusTimer) clearInterval(statusTimer)
  if (storeTimer) clearInterval(storeTimer)
  if (serverMonitorTimer) clearInterval(serverMonitorTimer)
  globalShortcut.unregisterAll()
  stopScreenshotProcess()
  if (capturePrewarmWindow && !capturePrewarmWindow.isDestroyed()) {
    try {
      capturePrewarmWindow.destroy()
    } catch {
      // 忽略
    }
  }
  closeAllSshSessions()
  try {
    p2pService?.stop()
  } catch {
    // 忽略 P2P 服务停止异常
  }
  try {
    tray?.destroy()
  } catch {
    // 忽略托盘销毁异常
  }
  saveEventsFile()
  saveEventLogsFile()
  saveBuildFile()
  writeInformationFile()
  apiServer?.close()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
