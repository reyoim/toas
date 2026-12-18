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

  // ---------- 系统与状态 ----------
  getSystemInfo: () => ipcRenderer.invoke('get-system-info'),
  getStatus: () => ipcRenderer.invoke('get-status'),
  getHistory: () => ipcRenderer.invoke('history:get'),
  killProcess: (pid) => ipcRenderer.invoke('process:kill', pid),
  getStartupItems: () => ipcRenderer.invoke('system:startup-list'),
  removeStartupItem: (item) => ipcRenderer.invoke('system:startup-remove', item),
  getServices: () => ipcRenderer.invoke('system:service-list'),
  serviceAction: (name, action) => ipcRenderer.invoke('system:service-action', name, action),
  getApiInfo: () => ipcRenderer.invoke('api:get-info'),

  // ---------- CPU 性能测试 ----------
  runCpuBenchmark: () => ipcRenderer.invoke('run-cpu-benchmark'),

  // ---------- 事件 ----------
  getEvents: () => ipcRenderer.invoke('events:get'),
  saveEvents: (events, logs) => ipcRenderer.invoke('events:save', logs === undefined ? { events } : { events, logs }),
  triggerEvent: (id, force = false) => ipcRenderer.invoke('events:trigger', id, force),
  setSmtp: (config) => ipcRenderer.invoke('events:set-smtp', config),
  onEventsUpdated: (handler) => subscribe('events:updated', handler),
  onEventSound: (handler) => subscribe('events:sound', handler),
  onMonitorAlert: (handler) => subscribe('monitor:alert', handler),
  playDiarySound: (count) => ipcRenderer.invoke('play-diary-sound', count),
  pickSoundFile: () => ipcRenderer.invoke('pick-sound-file'),
  onCommandPanelOpen: (handler) => subscribe('command-panel:open', handler),
  onNavigate: (handler) => subscribe('app:navigate', handler),
  onRequestFullscreen: (handler) => subscribe('window:enter-fullscreen-request', handler),
  toggleMini: () => ipcRenderer.invoke('mini:toggle'),
  getMiniState: () => ipcRenderer.invoke('mini:state'),
  hideMini: () => ipcRenderer.send('mini:hide'),
  miniOpenMain: (route = '') => ipcRenderer.send('mini:open-main', route),
  getClipboardHistory: () => ipcRenderer.invoke('clipboard:history-get'),
  copyClipboardItem: (text) => ipcRenderer.invoke('clipboard:copy', text),
  deleteClipboardItem: (id) => ipcRenderer.invoke('clipboard:delete', id),
  clearClipboardHistory: () => ipcRenderer.invoke('clipboard:clear'),

  // ---------- 截图 / 贴图 / 文字提取 ----------
  startRegionCapture: () => ipcRenderer.invoke('capture:start-region'),
  quickCaptureCopy: () => ipcRenderer.invoke('capture:quick-copy'),
  quickCapturePin: () => ipcRenderer.invoke('capture:quick-pin'),
  getCaptureStatus: () => ipcRenderer.invoke('capture:status'),
  getCaptureSession: () => ipcRenderer.invoke('capture:get-session'),
  onCaptureSession: (handler) => subscribe('capture:session', handler),
  onCaptureReset: (handler) => subscribe('capture:reset', handler),
  captureReady: (payload) => ipcRenderer.send('capture:ready', payload || {}),
  finishCapture: (payload) => ipcRenderer.invoke('capture:finish', payload),
  copyImage: (dataUrl) => ipcRenderer.invoke('capture:copy-image', dataUrl),
  pinImage: (payload) => ipcRenderer.invoke('capture:pin-image', payload),
  getPinData: (id) => ipcRenderer.invoke('capture:pin-data', id),
  getPinBounds: (id) => ipcRenderer.invoke('capture:pin-bounds', id),
  movePin: (id, x, y) => ipcRenderer.send('capture:pin-move', id, x, y),
  scalePin: (id, factor) => ipcRenderer.send('capture:pin-scale', id, factor),
  closePin: (id) => ipcRenderer.invoke('capture:pin-close', id),
  saveImage: (payload) => ipcRenderer.invoke('capture:save-image', payload),
  recognizeText: (payload) => ipcRenderer.invoke('capture:ocr', payload),
  getOcrResult: () => ipcRenderer.invoke('ocr-result:get'),
  showOcrResult: (text, source = '截图') => ipcRenderer.invoke('ocr-result:show', { text, source }),
  closeOcrResult: () => ipcRenderer.invoke('ocr-result:close'),
  onOcrResult: (handler) => subscribe('ocr-result:updated', handler),
  getNotes: () => ipcRenderer.invoke('notes:get'),
  saveNotes: (notes) => ipcRenderer.invoke('notes:save', notes),
  hashText: (text) => ipcRenderer.invoke('util:hash-text', text),
  hashFile: () => ipcRenderer.invoke('util:hash-file'),
  pickToolDirectory: () => ipcRenderer.invoke('files:pick-directory'),
  listDirectoryFiles: (dir) => ipcRenderer.invoke('files:list-dir', dir),
  batchRenameFiles: (payload) => ipcRenderer.invoke('files:batch-rename', payload),
  findDuplicateFiles: (dir) => ipcRenderer.invoke('files:find-duplicates', dir),
  findEmptyDirs: (dir) => ipcRenderer.invoke('files:find-empty-dirs', dir),
  deleteFiles: (payload) => ipcRenderer.invoke('files:delete-files', payload),
  deleteEmptyDirs: (payload) => ipcRenderer.invoke('files:delete-empty-dirs', payload),
  backupConfig: () => ipcRenderer.invoke('config:backup'),
  restoreConfig: () => ipcRenderer.invoke('config:restore'),
  pickExeFile: (kind = 'kill') => ipcRenderer.invoke('pick-exe-file', kind),
  runDiaryAction: (action) => ipcRenderer.invoke('run-diary-action', action),
  runCommand: (command) => ipcRenderer.invoke('run-command', command),
  runAction: (action) => ipcRenderer.invoke('run-action', action),
  runActions: (actions) => ipcRenderer.invoke('run-actions', actions),
  sendDiaryMail: (payload) => ipcRenderer.invoke('send-diary-mail', payload),

  // ---------- 电脑组装 / 配件 ----------
  getBuild: () => ipcRenderer.invoke('build:get'),
  saveBuild: (items) => ipcRenderer.invoke('build:save', items),
  getDiyParts: () => ipcRenderer.invoke('diy:get'),

  // ---------- 设置 ----------
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  suspendGlobalShortcuts: (suspended) => ipcRenderer.invoke('hotkeys:suspend', suspended),
  pickDataDir: () => ipcRenderer.invoke('settings:pick-data-dir'),
  pickLayoutDir: () => ipcRenderer.invoke('settings:pick-layout-dir'),
  relaunchAdmin: () => ipcRenderer.invoke('settings:relaunch-admin'),

  // ---------- 应用更新 ----------
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  downloadUpdate: () => ipcRenderer.invoke('update:download'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  getUpdateState: () => ipcRenderer.invoke('update:state'),
  onUpdateProgress: (handler) => subscribe('update:progress', handler),

  // ---------- IOnly 布局 ----------
  loadLayout: (name = '') => ipcRenderer.invoke('layouts:load', name),
  saveLayout: (name, layout) => ipcRenderer.invoke('layouts:save', name, layout),
  createLayout: () => ipcRenderer.invoke('layouts:create'),
  importLayout: () => ipcRenderer.invoke('layouts:import'),
  exportLayout: (name, layout) => ipcRenderer.invoke('layouts:export', name, layout),

  // ---------- 快捷动作 ----------
  getQuickCommands: () => ipcRenderer.invoke('quick-commands:get'),
  saveQuickCommands: (commands) => ipcRenderer.invoke('quick-commands:save', commands),

  // ---------- 服务器配置 ----------
  getServerConfig: () => ipcRenderer.invoke('server-config:get'),
  saveServerConfig: (server) => ipcRenderer.invoke('server-config:save', server),
  deleteServerConfig: (id) => ipcRenderer.invoke('server-config:delete', id),
  setDefaultServer: (id) => ipcRenderer.invoke('server-config:set-default', id),

  // ---------- SSH ----------
  getCommandHistory: () => ipcRenderer.invoke('ssh:history-get'),
  addCommandHistory: (command) => ipcRenderer.invoke('ssh:history-add', command),
  sshConnect: (config) => ipcRenderer.invoke('ssh:connect', config),
  sshInput: (sessionId, data) => ipcRenderer.invoke('ssh:input', sessionId, data),
  sshExec: (sessionId, command) => ipcRenderer.invoke('ssh:exec', sessionId, command),
  sshComplete: (sessionId, line) => ipcRenderer.invoke('ssh:complete', sessionId, line),
  sshPrefetch: (sessionId, line) => ipcRenderer.invoke('ssh:prefetch', sessionId, line),
  sshDisconnect: (sessionId) => ipcRenderer.invoke('ssh:disconnect', sessionId),
  sshBatchExec: (payload) => ipcRenderer.invoke('ssh:batch-exec', payload),
  sshPickKeyFile: () => ipcRenderer.invoke('ssh:pick-key-file', undefined),
  getSnippets: () => ipcRenderer.invoke('snippets:get'),
  saveSnippets: (snippets) => ipcRenderer.invoke('snippets:save', snippets),
  getServerMonitor: () => ipcRenderer.invoke('server:monitor-get'),
  refreshServerMonitor: () => ipcRenderer.invoke('server:monitor-refresh'),
  sftpList: (sessionId, remotePath = '') => ipcRenderer.invoke('sftp:list', sessionId, remotePath),
  sftpDownload: (sessionId, remotePath) => ipcRenderer.invoke('sftp:download', sessionId, remotePath),
  sftpUpload: (sessionId, remoteDir) => ipcRenderer.invoke('sftp:upload', sessionId, remoteDir),
  sftpMkdir: (sessionId, remotePath) => ipcRenderer.invoke('sftp:mkdir', sessionId, remotePath),
  sftpDelete: (sessionId, remotePath, isDir = false) => ipcRenderer.invoke('sftp:delete', sessionId, remotePath, isDir),
  onSshOutput: (handler) => subscribe('ssh:output', handler),
  onSshClosed: (handler) => subscribe('ssh:closed', handler),

  // ---------- P2P 远程 ----------
  p2pGetStatus: () => ipcRenderer.invoke('p2p:get-status'),
  p2pGetConfig: () => ipcRenderer.invoke('p2p:get-config'),
  p2pUpdateConfig: (payload) => ipcRenderer.invoke('p2p:update-config', payload),
  p2pConnect: (peerId, password = '') => ipcRenderer.invoke('p2p:connect', peerId, password),
  p2pCancelConnect: (peerId) => ipcRenderer.invoke('p2p:cancel-connect', peerId),
  p2pDisconnect: (peerId) => ipcRenderer.invoke('p2p:disconnect', peerId),
  p2pFilesList: (peerId, remotePath = '') => ipcRenderer.invoke('p2p:files-list', peerId, remotePath),
  p2pDownloadFile: (peerId, remotePath) => ipcRenderer.invoke('p2p:file-download', peerId, remotePath),
  p2pShowInFolder: (localPath) => ipcRenderer.invoke('p2p:show-in-folder', localPath),
  p2pAddManualPeer: (address) => ipcRenderer.invoke('p2p:add-manual-peer', address),
  p2pRemoveManualPeer: (peerId) => ipcRenderer.invoke('p2p:remove-manual-peer', peerId),
  p2pStartScreenStream: (peerId, params) => ipcRenderer.invoke('p2p:screen-stream-start', peerId, params),
  p2pStopScreenStream: (streamId) => ipcRenderer.invoke('p2p:screen-stream-stop', streamId),
  p2pRequestScreenKeyframe: (streamId) => ipcRenderer.invoke('p2p:screen-stream-keyframe', streamId),
  p2pRemoteInput: (peerId, event) => ipcRenderer.send('p2p:remote-input', peerId, event),
  onP2PScreenFrame: (handler) => subscribe('p2p:screen-frame', handler),
  onP2PScreenStreamEnded: (handler) => subscribe('p2p:screen-stream-ended', handler),
  onP2PInputWarning: (handler) => subscribe('p2p:input-warning', handler),
  onP2PSessionRevoked: (handler) => subscribe('p2p:session-revoked', handler),
  p2pRevokeIncoming: (token) => ipcRenderer.invoke('p2p:revoke-incoming', token),
  p2pRespondAccess: (requestId, allow) => ipcRenderer.invoke('p2p:respond-access', requestId, allow),
  p2pCopyText: (text) => ipcRenderer.invoke('p2p:copy-text', text),
  onP2PUpdated: (handler) => subscribe('p2p:updated', handler),
  onP2PDownloadProgress: (handler) => subscribe('p2p:download-progress', handler),
  onP2PAccessRequest: (handler) => subscribe('p2p:access-request', handler),
  onP2PAccessCancel: (handler) => subscribe('p2p:access-cancel', handler)
})
