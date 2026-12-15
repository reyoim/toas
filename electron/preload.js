const { contextBridge, ipcRenderer } = require('electron')

// 统一的监听封装：返回取消订阅函数，避免渲染层重复注册
function subscribe(channel, handler) {
  const listener = (_event, ...args) => handler(...args)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('electronAPI', {
  // ---------- 窗口 ----------
  minimize: () => ipcRenderer.send('window:minimize'),
  toggleMaximize: () => ipcRenderer.send('window:toggle-maximize'),
  close: () => ipcRenderer.send('window:close'),
  toggleDevTools: () => ipcRenderer.send('window:toggle-devtools'),
  enterFullscreen: () => ipcRenderer.send('window:enter-fullscreen'),
  exitFullscreen: () => ipcRenderer.send('window:exit-fullscreen'),
  toggleFullscreen: () => ipcRenderer.send('window:toggle-fullscreen'),
  onMaximizeChange: (handler) => subscribe('window:maximized-changed', handler),
  onFullscreenChange: (handler) => subscribe('window:fullscreen-changed', handler),
  showAbout: () => ipcRenderer.send('app:about'),

  // ---------- 系统与状态 ----------
  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),
  getStatus: () => ipcRenderer.invoke('get-status'),
  getApiInfo: () => ipcRenderer.invoke('api:get-info'),

  // ---------- CPU 性能测试 ----------
  runCpuBenchmark: () => ipcRenderer.invoke('run-cpu-benchmark'),

  // ---------- 事件 ----------
  getEvents: () => ipcRenderer.invoke('events:get'),
  saveEvents: (events, logs) => ipcRenderer.invoke('events:save', { events, logs }),
  triggerEvent: (id, force = false) => ipcRenderer.invoke('events:trigger', id, force),
  setSmtp: (config) => ipcRenderer.invoke('events:set-smtp', config),
  onEventsUpdated: (handler) => subscribe('events:updated', handler),
  onEventSound: (handler) => subscribe('events:sound', handler),
  playDiarySound: (count) => ipcRenderer.invoke('play-diary-sound', count),
  pickSoundFile: () => ipcRenderer.invoke('pick-sound-file'),
  runDiaryAction: (action) => ipcRenderer.invoke('run-diary-action', action),
  sendDiaryMail: (payload) => ipcRenderer.invoke('send-diary-mail', payload),

  // ---------- 调试日志 ----------
  debugLog: (message) => ipcRenderer.send('debug:log', message),
  getDebugLogPath: () => ipcRenderer.invoke('debug:log-path'),

  // ---------- 电脑组装 / 配件 ----------
  getBuild: () => ipcRenderer.invoke('build:get'),
  saveBuild: (items) => ipcRenderer.invoke('build:save', items),
  getDiyParts: () => ipcRenderer.invoke('diy:get'),

  // ---------- 设置 ----------
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  pickDataDir: () => ipcRenderer.invoke('settings:pick-data-dir'),
  pickLayoutDir: () => ipcRenderer.invoke('settings:pick-layout-dir'),
  relaunchAdmin: () => ipcRenderer.invoke('settings:relaunch-admin'),

  // ---------- IOnly 布局 ----------
  loadLayout: (name = '') => ipcRenderer.invoke('layouts:load', name),
  saveLayout: (name, layout) => ipcRenderer.invoke('layouts:save', name, layout),
  createLayout: () => ipcRenderer.invoke('layouts:create'),
  importLayout: () => ipcRenderer.invoke('layouts:import'),
  exportLayout: (name, layout) => ipcRenderer.invoke('layouts:export', name, layout),

  // ---------- 服务器配置 ----------
  getServerConfig: () => ipcRenderer.invoke('server-config:get'),
  saveServerConfig: (server) => ipcRenderer.invoke('server-config:save', server),
  deleteServerConfig: (id) => ipcRenderer.invoke('server-config:delete', id),
  setDefaultServer: (id) => ipcRenderer.invoke('server-config:set-default', id),

  // ---------- SSH ----------
  getCommandHistory: () => ipcRenderer.invoke('ssh:history-get'),
  addCommandHistory: (command) => ipcRenderer.invoke('ssh:history-add', command),
  sshConnect: (config) => ipcRenderer.invoke('ssh:connect', config),
  sshInput: (data) => ipcRenderer.invoke('ssh:input', data),
  sshExec: (command) => ipcRenderer.invoke('ssh:exec', command),
  sshDisconnect: () => ipcRenderer.invoke('ssh:disconnect'),
  onSshOutput: (handler) => subscribe('ssh:output', handler),
  onSshClosed: (handler) => subscribe('ssh:closed', handler)
})
