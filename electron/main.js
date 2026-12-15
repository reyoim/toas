const { app, BrowserWindow, ipcMain, Menu, dialog, shell, screen } = require('electron')
const { Worker } = require('node:worker_threads')
const { execFile, execFileSync, spawn } = require('node:child_process')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs')

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    // 极端环境不支持 Atomics.wait 时直接跳过等待
  }
}

// i3-3240 等老平台多搭配旧款 Intel 核显，开启硬件加速容易出现白屏/闪烁，故关闭
app.disableHardwareAcceleration()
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

// 本地接口端口，仅监听 127.0.0.1，不对外网开放
const API_PORT = 18790
const API_ENDPOINTS = ['/snap', '/data', '/health']

// CPU 性能测试：每个阶段固定压测时长与最大工作线程数
const BENCHMARK_DURATION_MS = 2000
const BENCHMARK_MAX_WORKERS = 32

let mainWindow = null
let apiServer = null
let statusCache = null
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
let smtpConfig = null
let settings = {
  autoStart: false,
  requireAdmin: false,
  autoFullscreenIOnly: false,
  hideCursorFullscreen: true,
  confirmLeaveServer: true,
  autoConnectServer: true
}
// 自定义数据目录记录在默认 data 目录的 location.ryiod 中
let customDataDir = ''
const statusSamples = []
let storeTimer = null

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

function saveEventsFile() {
  return writeFileAtomic(getDataFilePath(EVENTS_FILE_NAME), serializeStoreSection('events', events))
}

function saveEventLogsFile() {
  return writeFileAtomic(getDataFilePath(EVENT_LOGS_FILE_NAME), serializeStoreSection('eventlogs', eventLogs))
}

function loadBuildFile() {
  const data = readStoreFile(BUILD_FILE_NAME)
  buildItems = Array.isArray(data.build) ? data.build : []
}

function saveBuildFile() {
  writeFileAtomic(getDataFilePath(BUILD_FILE_NAME), serializeStoreSection('build', buildItems))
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
  }

  writeFileAtomic(getDataFilePath(INFO_FILE_NAME), serializeStoreSection('devicestatus', statusSamples))
}

// 默认数据目录首次启用时，把旧用户数据目录中的 ryiod 文件迁移过来
function migrateLegacyStoreFiles() {
  const targetDir = getDataDir()
  const userDir = app.getPath('userData')
  if (path.resolve(targetDir) === path.resolve(userDir)) return

  for (const name of [EVENTS_FILE_NAME, EVENT_LOGS_FILE_NAME, INFO_FILE_NAME]) {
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
  for (const name of [EVENTS_FILE_NAME, EVENT_LOGS_FILE_NAME, INFO_FILE_NAME]) {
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
  return {
    type,
    value: String(value ?? '').trim().slice(0, 500),
    keepRunning: Boolean(item.keepRunning)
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
      path: process.execPath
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

function pad2(value) {
  return String(value).padStart(2, '0')
}

function formatTimestamp(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`
}

function formatEventFrequency(event) {
  if (event.frequency === 'once') return '一次'
  if (event.frequency === 'daily') return '每日'
  if (event.frequency === 'date') return event.date || '指定日期'
  const labels = ['一', '二', '三', '四', '五', '六', '日']
  return `每周${labels[(Number(event.weekday) || 1) - 1]}`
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

async function runEventActions(actions) {
  const context = { output: '', results: [] }
  const steps = []
  for (let index = 0; index < actions.length; index += 1) {
    const action = actions[index]
    if (!action?.type || action.type === 'none') continue
    const value = applyActionVariables(action.value || '', context)
    try {
      const result = await runEventAction({ ...action, value })
      // 命令返回 { code, output, error }，其余类型返回字符串或空
      if (result && typeof result === 'object') {
        const text = String(result.output || '')
        context.results[index] = text
        context.output = text
        steps.push({ index, type: action.type, ok: !result.error, output: text, error: result.error || '' })
      } else {
        const text = typeof result === 'string' ? result : ''
        context.results[index] = text
        steps.push({ index, type: action.type, ok: true, output: text, error: '' })
      }
    } catch (error) {
      // 单步失败不影响后续步骤，失败原因写入触发记录
      steps.push({ index, type: action.type, ok: false, output: '', error: error?.message || '执行失败' })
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
    // 等待单位为毫秒，最长 1 小时
    const milliseconds = Math.min(3600000, Math.max(0, Number.parseFloat(value) || 0))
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

  throw new Error('未知事件类型')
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

  if (source === 'time' && Number(event.soundCount) > 0) {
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
  runEventActions(actions)
    .then((steps) => {
      if (!steps.length) return
      logEntry.detail = buildActionDetail(steps)
      logEntry.failed = steps.some((step) => !step.ok)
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
      if ((event.triggerMode || 'time') === 'click') continue
      if (event.time !== time) continue
      if (event.frequency === 'weekly' && Number(event.weekday) !== (current.getDay() || 7)) continue
      if (event.frequency === 'date') {
        const today = `${current.getFullYear()}-${pad2(current.getMonth() + 1)}-${pad2(current.getDate())}`
        if (event.date !== today) continue
      }
      if (event.lastTriggeredAt === stamp) continue

      event.lastTriggeredAt = stamp
      if (event.frequency === 'once' || event.frequency === 'date') event.enabled = false
      changed = true
      triggerEvent(event, 'time')
    }

    if (changed) saveEventsFile()
  }, 500)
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
    appVersion: app.getVersion(),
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
    history
  }
}

function runPowerShell(script) {
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', script],
      { timeout: 5000, windowsHide: true, maxBuffer: 1024 * 1024 },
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

function startApiServer() {
  apiServer = http.createServer(async (req, res) => {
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

  apiServer.on('error', (error) => {
    console.error(`[API] 本地接口启动失败: ${error.message}`)
  })

  apiServer.listen(API_PORT, '127.0.0.1', () => {
    console.log(`[API] 本地接口已启动: http://127.0.0.1:${API_PORT}`)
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

function createWindow() {
  mainWindow = new BrowserWindow({
    icon: fs.existsSync(APP_ICON) ? APP_ICON : undefined,
    width: 1280,
    height: 720,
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

  // 等页面渲染完成再显示，避免启动白屏
  mainWindow.once('ready-to-show', () => mainWindow.show())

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

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(async () => {
  // 使用自绘菜单，去掉系统默认菜单
  Menu.setApplicationMenu(null)

  // 先读取设置：开启“请求管理员权限”时在创建窗口前完成提权
  loadSettingsFile()
  if (
    settings.requireAdmin &&
    !process.argv.includes('--elevated-attempt') &&
    !(await checkAdmin()) &&
    (await relaunchAsAdmin(['--elevated-attempt']))
  ) {
    app.exit(0)
    return
  }

  ipcMain.handle('get-system-info', () => ({
    appVersion: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: `${process.platform} ${process.arch}`
  }))
  ipcMain.handle('get-status', () => statusCache)
  ipcMain.handle('api:get-info', () => ({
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
    if (incoming) events = cloneList(incoming)
    if (Array.isArray(payload.logs)) {
      eventLogs = cloneList(payload.logs)
      saveEventLogsFile()
    }
    const saved = saveEventsFile()
    broadcastEvents()
    return { ok: saved }
  })

  ipcMain.handle('build:get', () => cloneList(buildItems))

  ipcMain.handle('diy:get', () => getDiyParts())

  ipcMain.handle('build:save', (_event, items = []) => {
    buildItems = Array.isArray(items) ? cloneList(items) : []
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

  const getSettingsSnapshot = async () => ({
    ...settings,
    dataDir: getDataDir(),
    defaultDataDir: getDefaultDataDir(),
    layoutDir: getLayoutDir(),
    defaultLayoutDir: getDefaultLayoutDir(),
    isAdmin: await checkAdmin()
  })

  ipcMain.handle('settings:get', getSettingsSnapshot)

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
        broadcastEvents()
        writeInformationFile()
      }
    }
    settings = { ...settings, ...rest }
    if (rest.autoStart !== undefined) applyAutoStart()
    saveSettingsFile()
    return getSettingsSnapshot()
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
    const started = await relaunchAsAdmin(['--elevated-attempt'])
    if (!started) return { ok: false, error: '已取消管理员授权' }
    setTimeout(() => app.exit(0), 500)
    return { ok: true }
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

  let sshConnection = null
  let sshShell = null

  // 服务器连接配置统一保存在数据目录的 serverconfig.ryiod 中，支持多服务器与默认服务器
  function makeServerId() {
    return `srv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  }

  function normalizeServer(input = {}) {
    const host = String(input.host || '').trim()
    return {
      id: String(input.id || '').trim() || makeServerId(),
      name: String(input.name || '').trim() || host || '未命名服务器',
      host,
      port: Number(input.port) || 22,
      username: String(input.username || 'root').trim() || 'root',
      password: String(input.password || '')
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

  function closeSshConnection() {
    sshShell = null
    if (!sshConnection) return
    try {
      sshConnection.end()
    } catch {
      // 忽略关闭异常
    }
    sshConnection = null
  }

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
    closeSshConnection()
    const host = String(config.host || '').trim()
    const port = Number(config.port) || 22
    const username = String(config.username || 'root').trim() || 'root'
    const password = String(config.password || '')
    if (!host) return { ok: false, error: '请填写服务器 IP 或域名' }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      return { ok: false, error: '端口需在 1-65535 之间' }
    }

    let Client
    try {
      ;({ Client } = require('ssh2'))
    } catch (error) {
      return { ok: false, error: `SSH 模块加载失败：${error.message}` }
    }

    return new Promise((resolve) => {
      const client = new Client()
      let settled = false
      const finish = (result) => {
        if (settled) return
        settled = true
        resolve(result)
      }

      client.on('ready', () => {
        // 打开持久 shell，保持 cd、环境变量等会话状态
        client.shell({ term: 'xterm-256color', cols: 120, rows: 32 }, (error, stream) => {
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
          sshConnection = client
          sshShell = stream
          rememberServerConnection({ id: config.id, name: config.name, host, port, username, password })

          stream.on('data', (chunk) => {
            if (!sender.isDestroyed()) sender.send('ssh:output', sanitizeSshOutput(chunk.toString()))
          })
          stream.stderr.on('data', (chunk) => {
            if (!sender.isDestroyed()) sender.send('ssh:output', sanitizeSshOutput(chunk.toString()))
          })
          stream.on('close', () => {
            sshShell = null
            if (sshConnection === client) sshConnection = null
            if (!sender.isDestroyed()) sender.send('ssh:closed')
          })

          finish({ ok: true })
        })
      })
      client.on('error', (error) => {
        finish({ ok: false, error: error.message })
      })
      client.on('close', () => {
        if (sshConnection === client) sshConnection = null
        if (!event.sender.isDestroyed()) event.sender.send('ssh:closed')
        finish({ ok: false, error: '连接已关闭' })
      })

      try {
        client.connect({ host, port, username, password, readyTimeout: 15000 })
      } catch (error) {
        finish({ ok: false, error: error.message })
      }
    })
  })

  // 直接写入原始字符（Ctrl+C 等控制字符），不追加换行
  ipcMain.handle('ssh:input', async (_event, data) => {
    const text = String(data ?? '')
    if (!text) return { ok: false, error: '内容为空' }
    if (!sshShell) return { ok: false, error: '尚未连接服务器' }
    try {
      sshShell.write(text)
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  ipcMain.handle('ssh:exec', async (_event, command) => {
    const text = String(command ?? '')
    if (!text.trim()) return { ok: false, error: '命令不能为空' }
    if (!sshShell) return { ok: false, error: '尚未连接服务器' }
    try {
      sshShell.write(`${text}\n`)
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error.message }
    }
  })

  ipcMain.handle('ssh:disconnect', () => {
    closeSshConnection()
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
  startApiServer()
  collectHardwareInfo().catch(() => {})
  collectTelemetry()
  // CPU/GPU 频率与温度每 2.5 秒刷新一次
  setInterval(collectTelemetry, 2500)

  // 加载事件、设置并启动全局事件调度
  loadSettingsFile()
  migrateLegacyStoreFiles()
  ensureDiyDefaultFiles()
  loadEventsFile()
  // 清理旧版本遗留的调试日志目录
  try {
    fs.rmSync(path.join(app.getPath('userData'), 'logs'), { recursive: true, force: true })
  } catch {
    // 清理失败不影响启动
  }
  loadBuildFile()
  applyAutoStart()
  startEventScheduler()

  // 自动存储首次写入并每 10 秒刷新一次
  writeInformationFile()
  storeTimer = setInterval(writeInformationFile, STORE_INTERVAL_MS)

  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('will-quit', () => {
  if (statusTimer) clearInterval(statusTimer)
  if (storeTimer) clearInterval(storeTimer)
  saveEventsFile()
  saveEventLogsFile()
  saveBuildFile()
  writeInformationFile()
  apiServer?.close()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
