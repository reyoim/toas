<script>
const QUALITY_PRESETS = {
  smooth: { width: 1280, quality: 55, fps: 60, delay: 6 },
  balanced: { width: 1600, quality: 65, fps: 60, delay: 6 },
  sharp: { width: 1920, quality: 78, fps: 60, delay: 6 },
  original: { width: 4096, quality: 85, fps: 60, delay: 6 }
}

const FPS_OPTIONS = [60, 90, 100, 120]
// 鼠标移动发送频率上限：约 250Hz，兼顾跟手与流畅度，避免 500Hz 高频发送造成抖动
const POINTER_MOVE_SEND_INTERVAL_MS = 1000 / 250
const P2P_PREFS_STORAGE_KEY = 'toas-p2p-prefs'

function toBytes(value) {
  if (!value) return null
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (value.type === 'Buffer' && Array.isArray(value.data)) return new Uint8Array(value.data)
  if (Array.isArray(value)) return new Uint8Array(value)
  if (value.buffer instanceof ArrayBuffer) {
    return new Uint8Array(value.buffer, value.byteOffset || 0, value.byteLength || value.length || 0)
  }
  return null
}

export default {
  name: 'P2PPage',
  data() {
    return {
      api: null,
      status: {
        deviceId: '',
        deviceName: '',
        hasPassword: false,
        platform: '',
        version: '',
        httpPort: 0,
        discoveryPort: 0,
        httpError: '',
        discoveryError: '',
        lanIps: [],
        cloudError: '',
        cloudLastOk: 0,
        peers: [],
        authorized: [],
        connectedPeers: []
      },
      unsubscribeUpdated: null,
      unsubscribeProgress: null,
      unsubscribeFullscreen: null,
      configName: '',
      configPassword: '',
      configSaving: false,
      isFullscreen: false,
      fullscreenOwned: false,
      connectTarget: null,
      connectPassword: '',
      connectError: '',
      activePeerId: '',
      activeTab: 'files',
      connectingId: '',
      connectSeq: 0,
      actionError: '',
      actionMessage: '',
      manualAddress: '',
      manualConnecting: false,
      peerFilter: '',
      refreshing: false,
      copiedAddress: '',
      copiedTimer: null,
      // 文件访问
      filePath: '',
      fileParent: '',
      fileEntries: [],
      fileFilter: '',
      fileSortBy: 'name',
      fileSortAsc: true,
      filesLoading: false,
      downloadingPath: '',
      downloadedPath: '',
      downloadProgress: null,
      // 远程桌面
      desktopQuality: 'balanced',
      desktopFps: 60,
      fpsOptions: FPS_OPTIONS,
      desktopBitrate: 0,
      bitrateOptions: [
        { value: 0, label: '自动' },
        { value: 2000000, label: '2 Mbps' },
        { value: 4000000, label: '4 Mbps' },
        { value: 6000000, label: '6 Mbps' },
        { value: 8000000, label: '8 Mbps' },
        { value: 12000000, label: '12 Mbps' },
        { value: 16000000, label: '16 Mbps' },
        { value: 20000000, label: '20 Mbps' },
        { value: 24000000, label: '24 Mbps' }
      ],
      desktopActive: false,
      streamId: '',
      desktopGeneration: 0,
      hasFrame: false,
      frameWidth: 0,
      frameHeight: 0,
      frameError: '',
      inputWarning: '',
      frameFps: 0,
      frameCount: 0,
      fpsWindowStarted: 0,
      displayIndex: 0,
      displayCount: 1,
      displayInitialized: false,
      controlEnabled: false,
      controlToggling: false,
      screenScaleMode: 'fit',
      scaleModeOptions: [
        { value: 'fit', label: '缩放', title: '按原始比例缩放以适应窗口' },
        { value: 'fill', label: '占满', title: '拉伸填满整个显示区域' },
        { value: 'actual', label: '实际大小', title: '实际大小，超出窗口时自动缩小以适应窗口' }
      ],
      viewerFocused: false,
      pointerOverRemote: false,
      pointerHz: 0,
      fpsTimer: null,
      streamRetryTimer: null,
      pressedButton: null,
      unsubscribeFrame: null,
      unsubscribeStreamEnded: null,
      unsubscribeInputWarning: null,
      unsubscribeSessionRevoked: null
    }
  },
  watch: {
    activeScaleMode() {
      this.$nextTick(() => {
        this.ensureViewerObserver()
        this.invalidateViewerRect()
      })
    },
    fullscreenMode() {
      this.$nextTick(() => {
        this.ensureViewerObserver()
        this.invalidateViewerRect()
      })
    },
    desktopMode() {
      this.$nextTick(() => {
        this.ensureViewerObserver()
        this.invalidateViewerRect()
      })
    },
    activeTab() {
      this.$nextTick(() => {
        this.ensureViewerObserver()
        this.invalidateViewerRect()
      })
    },
    actionError(value) {
      if (value) this.armNoticeDismiss('actionError')
    },
    actionMessage(value) {
      if (value) this.armNoticeDismiss('actionMessage')
    },
    inputWarning(value) {
      if (value) this.armNoticeDismiss('inputWarning')
    },
    fileSortBy() {
      this.savePrefs()
    },
    fileSortAsc() {
      this.savePrefs()
    }
  },
  computed: {
    shortId() {
      const id = String(this.status.deviceId || '')
      return id ? id.slice(0, 8) : '—'
    },
    activePeer() {
      return (this.status.peers || []).find((peer) => peer.id === this.activePeerId) || null
    },
    currentPathLabel() {
      return this.filePath || '此电脑'
    },
    localAddresses() {
      const port = this.status.httpPort
      return (this.status.lanIps || []).map((ip) => (port ? `${ip}:${port}` : ip))
    },
    filteredPeers() {
      const keyword = String(this.peerFilter || '').trim().toLowerCase()
      const list = Array.isArray(this.status.peers) ? this.status.peers.slice() : []
      const matched = keyword
        ? list.filter((peer) => [peer.name, peer.ip, peer.platform, peer.version].join(' ').toLowerCase().includes(keyword))
        : list
      return matched.sort((a, b) => {
        const diff = Number(this.isConnected(b.id)) - Number(this.isConnected(a.id))
        if (diff !== 0) return diff
        return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN')
      })
    },
    filteredEntries() {
      const keyword = this.fileFilter.trim().toLowerCase()
      const matched = !keyword
        ? this.fileEntries
        : this.fileEntries.filter((entry) => String(entry.name || '').toLowerCase().includes(keyword))
      const direction = this.fileSortAsc ? 1 : -1
      const key = this.fileSortBy
      return matched.slice().sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
        if (key === 'size') return ((Number(a.size) || 0) - (Number(b.size) || 0)) * direction
        if (key === 'time') return ((Number(a.mtime) || 0) - (Number(b.mtime) || 0)) * direction
        return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN', { numeric: true }) * direction
      })
    },
    downloadPercent() {
      const progress = this.downloadProgress
      if (!progress) return null
      if (Number(progress.total) > 0) {
        return Math.min(100, Math.round((Number(progress.received) / Number(progress.total)) * 100))
      }
      return progress.done ? 100 : null
    },
    cloudStatusText() {
      if (this.status.cloudError) return this.status.cloudError
      if (this.status.cloudLastOk) return '云端发现已连接'
      return '正在连接…'
    },
    fullscreenMode() {
      return this.isFullscreen && Boolean(this.activePeer) && this.activeTab === 'desktop'
    },
    activeScaleMode() {
      return this.fullscreenMode ? this.screenScaleMode : 'fit'
    },
    hideLocalCursor() {
      return Boolean((this.controlEnabled && this.pointerOverRemote) || this.pressedButton !== null)
    },
    desktopMode() {
      return Boolean(this.activePeer) && this.activeTab === 'desktop'
    },
    toastNotice() {
      if (this.actionError) return { type: 'error', text: this.actionError }
      if (this.inputWarning) return { type: 'error', text: this.inputWarning }
      if (this.actionMessage) return { type: 'success', text: this.actionMessage }
      return null
    }
  },
  mounted() {
    this.api = window.electronAPI || null
    this.pressedKeyCodes = new Set()
    this.noticeTimers = {}
    this.videoDecoder = null
    this.videoDecoderWidth = 0
    this.videoDecoderHeight = 0
    this.videoLastSeq = 0
    this.videoWaitingKeyframe = true
    this.videoTimestamp = 0
    this.screenCtx = null
    this.screenCtxCanvas = null
    this.lastScreenFrameAt = 0
    this.keyframeRequestAt = 0
    this.streamRetryAttempt = 0
    // 高频鼠标事件使用的非响应式状态，避免 250Hz 以上事件触发 Vue 响应式更新开销
    this.moveTimer = null
    this.lastMoveAt = 0
    this.moveNextAt = 0
    this.pendingMove = null
    this.lastSentPoint = null
    this.lastRemotePoint = { x: 0, y: 0 }
    this.moveSendCount = 0
    this.rawPointerActive = false
    this.viewerRectCache = null
    this.stageSizeCache = null
    this.viewerResizeObserver = null
    this.winKeyCaptureActive = false
    this.winKeyCapturePeerId = ''
    this.loadPrefs()
    this.refreshStatus()
    this.loadConfig()
    this.isFullscreen = Boolean(window.__TOAS_STATE__?.fullscreen)
    this.unsubscribeUpdated = this.api?.onP2PUpdated?.((snapshot) => {
      if (!snapshot || snapshot.ok === false) return
      this.status = snapshot
      if (this.activePeerId && !(snapshot.connectedPeers || []).includes(this.activePeerId)) {
        this.handleSessionLost(this.activePeerId, '访问授权已失效或对方已离线，请重新连接')
      }
    })
    this.unsubscribeProgress = this.api?.onP2PDownloadProgress?.((payload) => {
      if (!payload || payload.remotePath !== this.downloadingPath) return
      this.downloadProgress = payload
    })
    this.unsubscribeFullscreen = this.api?.onFullscreenChange?.((value) => {
      this.isFullscreen = Boolean(value)
      if (!value) this.fullscreenOwned = false
    })
    this.unsubscribeFrame = this.api?.onP2PScreenFrame?.((payload) => this.onScreenFrame(payload))
    this.unsubscribeStreamEnded = this.api?.onP2PScreenStreamEnded?.((payload) => this.onScreenStreamEnded(payload))
    this.unsubscribeInputWarning = this.api?.onP2PInputWarning?.((payload) => {
      if (!payload?.message) return
      this.inputWarning = String(payload.message)
    })
    this.unsubscribeSessionRevoked = this.api?.onP2PSessionRevoked?.((payload) => {
      if (!payload?.peerId) return
      this.handleSessionLost(payload.peerId, payload.message || '访问授权已失效，请重新连接')
    })
    window.addEventListener('mouseup', this.onWindowMouseUp)
    window.addEventListener('pointerup', this.onWindowMouseUp)
    window.addEventListener('pointercancel', this.onWindowMouseUp)
    window.addEventListener('keydown', this.onRemoteKeyDown, true)
    window.addEventListener('keyup', this.onRemoteKeyUp, true)
    window.addEventListener('blur', this.onWindowBlur)
    window.addEventListener('focus', this.onWindowFocus)
    window.addEventListener('resize', this.invalidateViewerRect)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.$nextTick(() => this.ensureViewerObserver())
  },
  beforeUnmount() {
    window.removeEventListener('mouseup', this.onWindowMouseUp)
    window.removeEventListener('pointerup', this.onWindowMouseUp)
    window.removeEventListener('pointercancel', this.onWindowMouseUp)
    window.removeEventListener('keydown', this.onRemoteKeyDown, true)
    window.removeEventListener('keyup', this.onRemoteKeyUp, true)
    window.removeEventListener('blur', this.onWindowBlur)
    window.removeEventListener('focus', this.onWindowFocus)
    window.removeEventListener('resize', this.invalidateViewerRect)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.setWinKeyCapture(false)
    this.setDragCursorHidden(false)
    if (this.moveTimer) {
      clearTimeout(this.moveTimer)
      this.moveTimer = null
    }
    if (this.viewerResizeObserver) {
      try {
        this.viewerResizeObserver.disconnect()
      } catch {
        // 忽略
      }
      this.viewerResizeObserver = null
    }
    if (this.copiedTimer) {
      clearTimeout(this.copiedTimer)
      this.copiedTimer = null
    }
    if (this.unsubscribeFullscreen) {
      try {
        this.unsubscribeFullscreen()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeFullscreen = null
    }
    if (this.unsubscribeFrame) {
      try {
        this.unsubscribeFrame()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeFrame = null
    }
    if (this.unsubscribeStreamEnded) {
      try {
        this.unsubscribeStreamEnded()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeStreamEnded = null
    }
    if (this.unsubscribeInputWarning) {
      try {
        this.unsubscribeInputWarning()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeInputWarning = null
    }
    if (this.unsubscribeSessionRevoked) {
      try {
        this.unsubscribeSessionRevoked()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeSessionRevoked = null
    }
    for (const key of Object.keys(this.noticeTimers || {})) {
      const timer = this.noticeTimers[key]
      if (timer) clearTimeout(timer)
    }
    this.noticeTimers = {}
    const connecting = this.connectingId
    this.connectSeq += 1
    this.connectingId = ''
    if (connecting) {
      try {
        Promise.resolve(this.api?.p2pCancelConnect?.(connecting)).catch(() => {})
      } catch {
        // 忽略取消连接异常
      }
    }
    if (this.fullscreenOwned) this.exitFullscreenByP2P()
    this.stopDesktop()
    if (this.unsubscribeUpdated) {
      try {
        this.unsubscribeUpdated()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeUpdated = null
    }
    if (this.unsubscribeProgress) {
      try {
        this.unsubscribeProgress()
      } catch {
        // 忽略取消订阅异常
      }
      this.unsubscribeProgress = null
    }
  },
  methods: {
    loadPrefs() {
      try {
        const saved = JSON.parse(localStorage.getItem(P2P_PREFS_STORAGE_KEY) || 'null')
        if (!saved || typeof saved !== 'object') return
        if (QUALITY_PRESETS[saved.desktopQuality]) this.desktopQuality = saved.desktopQuality
        const fps = Number(saved.desktopFps)
        if (FPS_OPTIONS.includes(fps)) this.desktopFps = fps
        const bitrate = Number(saved.desktopBitrate)
        if (this.bitrateOptions.some((item) => item.value === bitrate)) this.desktopBitrate = bitrate
        if (this.scaleModeOptions.some((item) => item.value === saved.screenScaleMode)) {
          this.screenScaleMode = saved.screenScaleMode
        }
        if (['name', 'size', 'time'].includes(saved.fileSortBy)) this.fileSortBy = saved.fileSortBy
        if (typeof saved.fileSortAsc === 'boolean') this.fileSortAsc = saved.fileSortAsc
      } catch {
        // 忽略本地配置读取失败
      }
    },
    savePrefs() {
      try {
        localStorage.setItem(P2P_PREFS_STORAGE_KEY, JSON.stringify({
          desktopQuality: this.desktopQuality,
          desktopFps: this.desktopFps,
          desktopBitrate: this.desktopBitrate,
          screenScaleMode: this.screenScaleMode,
          fileSortBy: this.fileSortBy,
          fileSortAsc: this.fileSortAsc
        }))
      } catch {
        // 忽略本地配置保存失败
      }
    },
    armNoticeDismiss(field) {
      if (!this.noticeTimers) this.noticeTimers = {}
      if (this.noticeTimers[field]) clearTimeout(this.noticeTimers[field])
      this.noticeTimers[field] = setTimeout(() => {
        this.noticeTimers[field] = null
        if (this[field]) this[field] = ''
      }, 3000)
    },
    dismissNotice() {
      for (const key of Object.keys(this.noticeTimers || {})) {
        const timer = this.noticeTimers[key]
        if (timer) clearTimeout(timer)
        this.noticeTimers[key] = null
      }
      this.actionError = ''
      this.actionMessage = ''
      this.inputWarning = ''
    },
    async loadConfig() {
      if (!this.api?.p2pGetConfig) return
      try {
        const result = await this.api.p2pGetConfig()
        if (result?.ok) {
          this.configName = String(result.deviceName || '')
          this.configPassword = String(result.accessPassword || '')
        }
      } catch {
        // 忽略读取配置失败
      }
    },
    async saveConfig() {
      if (this.configSaving || !this.api?.p2pUpdateConfig) return
      const name = this.configName.trim()
      if (!name) {
        this.actionError = '远程名称不能为空'
        return
      }
      this.configSaving = true
      this.actionError = ''
      this.actionMessage = ''
      try {
        const result = await this.api.p2pUpdateConfig({
          deviceName: name,
          accessPassword: this.configPassword
        })
        if (result?.ok) {
          this.configName = String(result.deviceName || name)
          this.configPassword = String(result.accessPassword || '')
          this.actionMessage = '远程设置已保存'
          await this.refreshStatus()
        } else {
          this.actionError = result?.error || '保存远程设置失败'
        }
      } catch (error) {
        this.actionError = error?.message || '保存远程设置失败'
      } finally {
        this.configSaving = false
      }
    },
    enterFullscreenByP2P() {
      if (this.isFullscreen) return
      this.fullscreenOwned = true
      this.isFullscreen = true
      this.api?.enterFullscreen?.()
    },
    exitFullscreenByP2P() {
      if (!this.isFullscreen && !this.fullscreenOwned) return
      this.fullscreenOwned = false
      this.isFullscreen = false
      this.api?.exitFullscreen?.()
    },
    toggleFullscreenByP2P() {
      if (this.isFullscreen) {
        this.exitFullscreenByP2P()
      } else {
        this.enterFullscreenByP2P()
      }
    },
    async refreshStatus() {
      if (!this.api?.p2pGetStatus || this.refreshing) return
      this.refreshing = true
      try {
        const result = await this.api.p2pGetStatus()
        if (result?.ok) this.status = result
      } catch (error) {
        this.actionError = error?.message || '获取 P2P 状态失败'
      } finally {
        this.refreshing = false
      }
    },
    isConnected(peerId) {
      return (this.status.connectedPeers || []).includes(peerId)
    },
    formatTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return '—'
      const pad = (num) => String(num).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    },
    formatSize(value) {
      if (value === null || value === undefined || !Number.isFinite(Number(value))) return '—'
      const size = Number(value)
      if (size < 1024) return `${size} B`
      if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
      if (size < 1024 * 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
      return `${(size / 1024 / 1024 / 1024).toFixed(2)} GB`
    },
    async openPeer(peer, tab) {
      if (this.isConnected(peer.id)) {
        await this.activateWorkspace(peer, tab)
        return
      }
      if (this.connectTarget || this.connectingId) return
      this.actionError = ''
      this.actionMessage = ''
      this.connectTarget = { peer, tab }
      this.connectPassword = ''
      this.connectError = ''
      this.$nextTick(() => this.$refs.connectPasswordInput?.focus?.())
    },
    cancelConnect() {
      const connectingPeerId = this.connectingId
      this.connectSeq += 1
      this.connectingId = ''
      this.connectTarget = null
      this.connectPassword = ''
      this.connectError = ''
      if (connectingPeerId) {
        try {
          Promise.resolve(this.api?.p2pCancelConnect?.(connectingPeerId)).catch(() => {})
        } catch {
          // 忽略取消失败
        }
      }
    },
    async confirmConnect() {
      const target = this.connectTarget
      if (!target || this.connectingId || !this.api?.p2pConnect) return
      const peer = target.peer
      const tab = target.tab
      const seq = ++this.connectSeq
      this.connectingId = peer.id
      this.connectError = ''
      this.actionError = ''
      this.actionMessage = ''
      try {
        const result = await this.api.p2pConnect(peer.id, this.connectPassword)
        if (seq !== this.connectSeq) {
          if (result?.ok) {
            try {
              await this.api?.p2pDisconnect?.(peer.id)
            } catch {
              // 忽略清理连接异常
            }
          }
          return
        }
        if (!result?.ok) {
          this.connectError = result?.error || '连接失败'
          return
        }
        this.connectTarget = null
        this.connectPassword = ''
        this.connectingId = ''
        this.actionMessage = result.autoApproved
          ? `已通过连接密码获得 ${peer.name} 的访问授权`
          : `已获得 ${peer.name} 的访问授权`
        await this.refreshStatus()
        if (seq !== this.connectSeq) return
        await this.activateWorkspace(peer, tab)
      } catch (error) {
        if (seq !== this.connectSeq) return
        this.connectError = error?.message || '连接失败'
      } finally {
        if (seq === this.connectSeq && this.connectingId === peer.id) this.connectingId = ''
      }
    },
    async activateWorkspace(peer, tab) {
      this.stopDesktop()
      if (this.fullscreenOwned) this.exitFullscreenByP2P()
      this.activePeerId = peer.id
      this.activeTab = tab
      this.filePath = ''
      this.fileParent = ''
      this.fileEntries = []
      this.fileFilter = ''
      this.downloadedPath = ''
      this.downloadProgress = null
      this.actionError = ''
      this.actionMessage = ''
      if (tab === 'desktop') {
        this.startDesktop()
      } else {
        await this.loadFiles('')
      }
    },
    async switchTab(tab) {
      if (this.activeTab === tab) return
      if (this.activeTab === 'desktop' && this.fullscreenOwned) {
        this.exitFullscreenByP2P()
      }
      this.stopDesktop()
      this.activeTab = tab
      this.actionError = ''
      if (tab === 'desktop') {
        this.startDesktop()
      } else if (!this.fileEntries.length) {
        await this.loadFiles('')
      }
    },
    closeWorkspace() {
      if (this.fullscreenOwned) this.exitFullscreenByP2P()
      this.stopDesktop()
      this.activePeerId = ''
      this.activeTab = 'files'
      this.fileEntries = []
      this.fileFilter = ''
      this.filePath = ''
      this.fileParent = ''
      this.downloadedPath = ''
      this.downloadProgress = null
    },
    async addManualPeer() {
      const address = this.manualAddress.trim()
      if (!address || this.manualConnecting || !this.api?.p2pAddManualPeer) return
      this.actionError = ''
      this.actionMessage = ''
      this.manualConnecting = true
      try {
        const result = await this.api.p2pAddManualPeer(address)
        if (result?.ok) {
          this.manualAddress = ''
          this.actionMessage = `已手动添加设备 ${result.peer?.name || address}`
          await this.refreshStatus()
        } else {
          this.actionError = result?.error || '手动连接失败'
        }
      } catch (error) {
        this.actionError = error?.message || '手动连接失败'
      } finally {
        this.manualConnecting = false
      }
    },
    async removeManualPeer(peer) {
      if (this.activePeerId === peer.id) this.closeWorkspace()
      try {
        const result = await this.api?.p2pRemoveManualPeer?.(peer.id)
        if (result?.ok) {
          this.actionMessage = `已移除手动设备 ${peer.name}`
          await this.refreshStatus()
        } else {
          this.actionError = result?.error || '移除失败'
        }
      } catch (error) {
        this.actionError = error?.message || '移除失败'
      }
    },
    async loadFiles(targetPath) {
      if (!this.activePeerId || this.filesLoading || !this.api?.p2pFilesList) return
      this.filesLoading = true
      this.actionError = ''
      try {
        const result = await this.api.p2pFilesList(this.activePeerId, targetPath || '')
        if (!result?.ok) {
          this.actionError = result?.error || '读取远程目录失败'
          return
        }
        this.filePath = result.path || ''
        this.fileParent = result.parent || ''
        this.fileEntries = Array.isArray(result.entries) ? result.entries : []
        this.fileFilter = ''
        this.downloadedPath = ''
      } catch (error) {
        this.actionError = error?.message || '读取远程目录失败'
      } finally {
        this.filesLoading = false
      }
    },
    async enterEntry(entry) {
      if (entry.isDir) {
        await this.loadFiles(entry.path)
      } else {
        await this.downloadEntry(entry)
      }
    },
    async goUp() {
      if (!this.filePath) return
      await this.loadFiles(this.fileParent || '')
    },
    async downloadEntry(entry) {
      if (!this.activePeerId || this.downloadingPath || !this.api?.p2pDownloadFile) return
      this.downloadingPath = entry.path
      this.downloadedPath = ''
      this.downloadProgress = { remotePath: entry.path, received: 0, total: 0, done: false }
      this.actionError = ''
      this.actionMessage = ''
      try {
        const result = await this.api.p2pDownloadFile(this.activePeerId, entry.path)
        if (result?.ok) {
          this.downloadedPath = result.path
          this.actionMessage = `下载完成：${entry.name}`
        } else if (!result?.canceled) {
          this.actionError = result?.error || '下载失败'
        }
      } catch (error) {
        this.actionError = error?.message || '下载失败'
      } finally {
        this.downloadingPath = ''
        if (!this.downloadedPath) this.downloadProgress = null
      }
    },
    showInFolder(filePath) {
      this.api?.p2pShowInFolder?.(filePath)
    },
    async copyAddress(text) {
      if (!text) return
      try {
        const result = await this.api?.p2pCopyText?.(text)
        if (result?.ok) {
          this.copiedAddress = text
          if (this.copiedTimer) clearTimeout(this.copiedTimer)
          this.copiedTimer = setTimeout(() => {
            this.copiedAddress = ''
            this.copiedTimer = null
          }, 1600)
          this.actionMessage = `已复制本机地址：${text}`
          return
        }
      } catch {
        // 忽略复制异常，下方使用提示回退
      }
      this.actionMessage = `本机地址：${text}`
    },
    async disconnectPeer(peer) {
      this.actionError = ''
      if (this.activePeerId === peer.id) this.closeWorkspace()
      try {
        await this.api?.p2pDisconnect?.(peer.id)
        await this.refreshStatus()
        this.actionMessage = `已断开与 ${peer.name} 的连接`
      } catch (error) {
        this.actionError = error?.message || '断开连接失败'
      }
    },
    async revokeIncoming(item) {
      this.actionError = ''
      try {
        const result = await this.api?.p2pRevokeIncoming?.(item.token)
        if (result?.ok) {
          this.actionMessage = `已解除 ${item.peerName} 的访问授权`
          await this.refreshStatus()
        } else {
          this.actionError = result?.error || '解除授权失败'
        }
      } catch (error) {
        this.actionError = error?.message || '解除授权失败'
      }
    },
    stopDesktopTimers() {
      if (this.fpsTimer) {
        clearInterval(this.fpsTimer)
        this.fpsTimer = null
      }
      if (this.streamRetryTimer) {
        clearTimeout(this.streamRetryTimer)
        this.streamRetryTimer = null
      }
      if (this.moveTimer) {
        clearTimeout(this.moveTimer)
        this.moveTimer = null
      }
      this.pendingMove = null
    },
    clearFrame() {
      this.hasFrame = false
      this.resetVideoDecoder()
      const canvas = this.$refs.screenCanvas
      if (canvas) {
        try {
          const ctx = canvas.getContext('2d')
          if (ctx && canvas.width && canvas.height) ctx.clearRect(0, 0, canvas.width, canvas.height)
        } catch {
          // 忽略清屏异常
        }
      }
    },
    stopScreenTransport() {
      this.desktopGeneration += 1
      this.resetVideoDecoder()
      if (this.streamId) {
        const id = this.streamId
        this.streamId = ''
        try {
          Promise.resolve(this.api?.p2pStopScreenStream?.(id)).catch(() => {})
        } catch {
          // 忽略停止流异常
        }
      }
      if (this.streamRetryTimer) {
        clearTimeout(this.streamRetryTimer)
        this.streamRetryTimer = null
      }
    },
    releaseRemoteInputs() {
      if (this.pressedKeyCodes) this.pressedKeyCodes.clear()
      if (this.moveTimer) {
        clearTimeout(this.moveTimer)
        this.moveTimer = null
      }
      this.pressedButton = null
      this.pendingMove = null
      this.lastSentPoint = null
      this.pointerOverRemote = false
      this.setDragCursorHidden(false)
      if (!this.activePeerId) return
      this.sendInput({ type: 'reset' })
    },
    stopDesktop() {
      this.setWinKeyCapture(false)
      if (this.controlEnabled) this.releaseRemoteInputs()
      this.stopScreenTransport()
      this.stopDesktopTimers()
      this.desktopActive = false
      this.clearFrame()
      this.frameError = ''
      this.frameWidth = 0
      this.frameHeight = 0
      this.frameFps = 0
      this.frameCount = 0
      this.lastScreenFrameAt = 0
      this.keyframeRequestAt = 0
      this.streamRetryAttempt = 0
      this.displayIndex = 0
      this.displayCount = 1
      this.displayInitialized = false
      this.controlEnabled = false
      this.pressedButton = null
      this.pointerOverRemote = false
      this.pointerHz = 0
      this.moveSendCount = 0
      this.pendingMove = null
      this.viewerRectCache = null
      this.setDragCursorHidden(false)
      this.viewerFocused = false
      this.lastSentPoint = null
      this.lastRemotePoint = { x: 0, y: 0 }
    },
    startDesktop() {
      if (!this.activePeerId || typeof this.api?.p2pStartScreenStream !== 'function') return
      if (!this.isConnected(this.activePeerId)) {
        this.frameError = '尚未获得对方访问授权，请重新连接'
        this.desktopActive = false
        return
      }
      this.stopDesktop()
      this.desktopActive = true
      this.frameError = ''
      this.frameCount = 0
      this.lastScreenFrameAt = 0
      this.keyframeRequestAt = 0
      this.streamRetryAttempt = 0
      this.moveSendCount = 0
      this.pointerHz = 0
      this.pendingMove = null
      if (this.moveTimer) {
        clearTimeout(this.moveTimer)
        this.moveTimer = null
      }
      this.$nextTick(() => {
        this.ensureViewerObserver()
        this.invalidateViewerRect()
      })
      this.fpsWindowStarted = Date.now()
      this.fpsTimer = setInterval(() => {
        const now = Date.now()
        const elapsed = (now - this.fpsWindowStarted) / 1000
        if (elapsed >= 0.6) {
          this.frameFps = Math.round((this.frameCount / elapsed) * 10) / 10
          this.frameCount = 0
          this.pointerHz = Math.round((this.moveSendCount || 0) / elapsed)
          this.moveSendCount = 0
          this.fpsWindowStarted = now
        }
        // 画面流长时间无新帧时自动重建连接，避免假死
        if (
          this.desktopActive &&
          this.streamId &&
          this.lastScreenFrameAt &&
          now - this.lastScreenFrameAt > 4000
        ) {
          this.restartScreenTransport()
          this.frameError = '画面响应超时，正在重新连接…'
        }
      }, 1000)
      this.beginScreenTransport()
    },
    beginScreenTransport() {
      if (!this.desktopActive || !this.activePeerId) return
      const peerId = this.activePeerId
      const generation = this.desktopGeneration
      const preset = QUALITY_PRESETS[this.desktopQuality] || QUALITY_PRESETS.balanced
      const params = { width: preset.width, quality: preset.quality, fps: Number(this.desktopFps) || preset.fps }
      const bitrate = Number(this.desktopBitrate) || 0
      if (bitrate > 0) params.bitrate = bitrate
      if (this.displayInitialized) params.display = this.displayIndex
      this.resetVideoDecoder()
      this.lastScreenFrameAt = Date.now()
      this.keyframeRequestAt = 0
      Promise.resolve()
        .then(() => this.api.p2pStartScreenStream(peerId, params))
        .then((result) => {
          if (generation !== this.desktopGeneration || !this.desktopActive) {
            if (result?.streamId) {
              try {
                Promise.resolve(this.api?.p2pStopScreenStream?.(result.streamId)).catch(() => {})
              } catch {
                // 忽略
              }
            }
            return
          }
          if (result?.ok && result.streamId) {
            this.streamId = result.streamId
            this.frameError = ''
            return
          }
          const message = result?.error || '无法启动远程画面'
          if (/授权|未授权|失效|不在线|离线|拒绝|撤销/.test(message)) {
            this.handleDesktopAuthError(message)
            return
          }
          this.frameError = message
        })
        .catch(() => {
          if (generation !== this.desktopGeneration || !this.desktopActive) return
          this.frameError = '无法启动远程画面'
        })
    },
    restartScreenTransport() {
      if (!this.desktopActive) return
      if (this.controlEnabled) this.releaseRemoteInputs()
      this.stopScreenTransport()
      this.clearFrame()
      this.frameError = ''
      this.beginScreenTransport()
    },
    handleDesktopAuthError(message) {
      const text = message || '访问授权已失效，请重新连接'
      this.closeWorkspace()
      this.actionError = text
    },
    handleSessionLost(peerId, message) {
      if (!peerId || this.activePeerId !== peerId) return
      const text = message || '访问授权已失效，请重新连接'
      this.closeWorkspace()
      this.actionError = text
    },
    onVisibilityChange() {
      if (document.hidden) {
        this.setWinKeyCapture(false)
        if (this.desktopActive) {
          if (this.controlEnabled) this.releaseRemoteInputs()
          this.stopScreenTransport()
          this.clearFrame()
        }
        return
      }
      if (this.desktopActive && !this.streamId && !this.streamRetryTimer) {
        this.frameError = ''
        this.beginScreenTransport()
      }
      if (this.controlEnabled) this.onWindowFocus()
    },
    onDisplayChange() {
      if (!this.desktopActive) return
      this.displayInitialized = true
      this.restartScreenTransport()
    },
    onQualityChange() {
      this.savePrefs()
      this.restartScreenTransport()
    },
    onFpsChange() {
      this.savePrefs()
      this.restartScreenTransport()
    },
    onBitrateChange() {
      this.savePrefs()
      this.restartScreenTransport()
    },
    requestRemoteKeyframe() {
      if (!this.streamId) return
      if (typeof this.api?.p2pRequestScreenKeyframe !== 'function') return
      const now = Date.now()
      if (now - (this.keyframeRequestAt || 0) < 350) return
      this.keyframeRequestAt = now
      Promise.resolve(this.api.p2pRequestScreenKeyframe(this.streamId)).catch(() => {})
    },
    onScreenFrame(payload) {
      if (!this.desktopActive || !payload) return
      if (!this.streamId || payload.streamId !== this.streamId) return
      this.lastScreenFrameAt = Date.now()
      this.streamRetryAttempt = 0
      this.handleVideoChunk(payload)
    },
    resetVideoDecoder() {
      if (this.videoDecoder) {
        try {
          this.videoDecoder.close()
        } catch {
          // 忽略
        }
        this.videoDecoder = null
      }
      this.videoDecoderWidth = 0
      this.videoDecoderHeight = 0
      this.videoLastSeq = 0
      this.videoWaitingKeyframe = true
      this.videoTimestamp = 0
    },
    createVideoDecoder(width, height) {
      if (typeof VideoDecoder === 'undefined') {
        this.frameError = '当前环境不支持视频解码'
        return null
      }
      let decoder = null
      decoder = new VideoDecoder({
        output: (frame) => {
          if (!this.desktopActive || this.videoDecoder !== decoder) {
            try {
              frame.close()
            } catch {
              // 忽略
            }
            return
          }
          // 解码完成后立即绘制，减少等待下一帧刷新带来的额外延迟
          this.drawVideoFrame(frame)
        },
        error: () => {
          if (this.videoDecoder !== decoder) return
          this.videoWaitingKeyframe = true
          this.resetVideoDecoder()
          this.frameError = '画面解码异常，正在恢复关键帧…'
          this.requestRemoteKeyframe()
        }
      })
      try {
        decoder.configure({
          codec: 'vp8',
          codedWidth: width || 1280,
          codedHeight: height || 720,
          optimizeForLatency: true
        })
      } catch {
        try {
          decoder.close()
        } catch {
          // 忽略
        }
        this.frameError = '无法初始化解码器'
        return null
      }
      this.videoDecoder = decoder
      this.videoDecoderWidth = width
      this.videoDecoderHeight = height
      return decoder
    },
    handleVideoChunk(payload) {
      const bytes = toBytes(payload.data)
      if (!bytes || !bytes.length) return
      const seq = Number(payload.seq) || 0
      const key = Boolean(payload.key)
      const width = Number(payload.width) || 0
      const height = Number(payload.height) || 0
      const count = Math.max(1, Number(payload.displayCount) || 1)
      const index = Number(payload.displayIndex) || 0
      if (this.displayCount !== count) this.displayCount = count
      if (!this.displayInitialized) {
        this.displayIndex = index
        this.displayInitialized = true
      } else if (this.displayIndex >= count) {
        this.displayIndex = Math.max(0, count - 1)
      }
      const hasGap = this.videoLastSeq && seq !== this.videoLastSeq + 1
      const needFreshDecoder =
        !this.videoDecoder || hasGap || this.videoDecoderWidth !== width || this.videoDecoderHeight !== height
      if (needFreshDecoder && !key) {
        this.videoWaitingKeyframe = true
        if (this.videoDecoder && (hasGap || this.videoDecoderWidth !== width || this.videoDecoderHeight !== height)) {
          this.resetVideoDecoder()
        }
        this.frameError = '正在同步画面…'
        this.requestRemoteKeyframe()
        return
      }
      if (needFreshDecoder) {
        this.resetVideoDecoder()
        if (!this.createVideoDecoder(width, height)) return
      }
      if (this.videoWaitingKeyframe) {
        if (!key) return
        this.videoWaitingKeyframe = false
      }
      let timestamp = Number(payload.timestamp) || 0
      if (!timestamp || timestamp <= this.videoTimestamp) {
        timestamp = this.videoTimestamp + Math.round(1000000 / 60)
      }
      this.videoTimestamp = timestamp
      try {
        const chunk = new EncodedVideoChunk({
          type: key ? 'key' : 'delta',
          timestamp,
          duration: Math.round(1000000 / 60),
          data: bytes
        })
        this.videoLastSeq = seq
        this.videoDecoder.decode(chunk)
      } catch {
        this.videoWaitingKeyframe = true
        this.resetVideoDecoder()
        this.requestRemoteKeyframe()
      }
    },
    onScreenStreamEnded(payload) {
      if (!payload || !this.desktopActive) return
      if (!this.streamId || payload.streamId !== this.streamId) return
      this.resetVideoDecoder()
      const message = payload.error || '远程画面流已断开'
      this.streamId = ''
      if (/授权|未授权|失效|不在线|离线|拒绝|撤销/.test(message)) {
        this.handleDesktopAuthError(message)
        return
      }
      this.streamRetryAttempt = Math.min((this.streamRetryAttempt || 0) + 1, 5)
      const retryDelay = Math.min(800 * Math.pow(1.6, this.streamRetryAttempt - 1), 5000)
      this.frameError = `画面流已断开，正在重新连接（${this.streamRetryAttempt}/5）…`
      const generation = this.desktopGeneration
      if (this.streamRetryTimer) clearTimeout(this.streamRetryTimer)
      this.streamRetryTimer = setTimeout(() => {
        this.streamRetryTimer = null
        if (!this.desktopActive || generation !== this.desktopGeneration) return
        this.beginScreenTransport()
      }, retryDelay)
    },
    getScreenContext(canvas) {
      if (!canvas) return null
      if (this.screenCtxCanvas !== canvas || !this.screenCtx) {
        this.screenCtx = canvas.getContext('2d', { alpha: false, desynchronized: true })
        this.screenCtxCanvas = canvas
      }
      return this.screenCtx
    },
    drawVideoFrame(frame) {
      try {
        if (!this.desktopActive || !frame) return
        const canvas = this.$refs.screenCanvas
        if (!canvas) return
        const fw = frame.displayWidth || this.videoDecoderWidth
        const fh = frame.displayHeight || this.videoDecoderHeight
        if (!fw || !fh) return
        // 画布内部像素按实际显示区域（含 DPR）限制，避免在关闭硬件加速时
        // 每帧软件重绘 4K 等超大画布阻塞主线程，导致鼠标事件采样被拖延
        let targetW = fw
        let targetH = fh
        // 可用显示尺寸由 ResizeObserver/切换时刷新，避免每帧读取布局拖慢主线程
        let stageSize = this.stageSizeCache
        if (!stageSize) {
          const stage = this.$refs.screenStage
          const viewer = this.$refs.viewer
          const stageW = Math.max(0, Math.round(stage?.clientWidth || 0))
          const stageH = Math.max(0, Math.round(stage?.clientHeight || 0))
          if (stageW > 1 && stageH > 1) {
            stageSize = { width: stageW, height: stageH }
            this.stageSizeCache = stageSize
          } else if (viewer) {
            // 首帧时画布节点尚未显示，先用容器尺寸估算，等节点可见后由 ResizeObserver 刷新
            const viewerW = Math.max(0, Math.round(viewer.clientWidth))
            const viewerH = Math.max(0, Math.round(viewer.clientHeight))
            if (viewerW > 1 && viewerH > 1) stageSize = { width: viewerW, height: viewerH }
          }
        }
        if (stageSize) {
          const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
          const maxW = Math.max(320, Math.round(stageSize.width * dpr))
          const maxH = Math.max(240, Math.round(stageSize.height * dpr))
          if (fw > maxW || fh > maxH) {
            const scale = Math.min(maxW / fw, maxH / fh)
            targetW = Math.max(2, Math.round(fw * scale))
            targetH = Math.max(2, Math.round(fh * scale))
            targetW -= targetW % 2
            targetH -= targetH % 2
          }
        }
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW
          canvas.height = targetH
          this.viewerRectCache = null
        }
        const ctx = this.getScreenContext(canvas)
        if (!ctx) return
        if (targetW === fw && targetH === fh) {
          ctx.drawImage(frame, 0, 0)
        } else {
          ctx.drawImage(frame, 0, 0, targetW, targetH)
        }
        if (!this.hasFrame) this.hasFrame = true
        if (this.frameWidth !== fw) this.frameWidth = fw
        if (this.frameHeight !== fh) this.frameHeight = fh
        if (this.frameError) this.frameError = ''
        this.frameCount += 1
      } catch {
        // 忽略单帧绘制异常
      } finally {
        try {
          frame?.close()
        } catch {
          // 忽略
        }
      }
    },
    setWinKeyCapture(enabled) {
      if (!this.api?.p2pSetWinKeyCapture) return Promise.resolve(false)
      if (!enabled) {
        if (!this.winKeyCaptureActive && !this.winKeyCapturePeerId) return Promise.resolve(true)
        const peerId = this.activePeerId || this.winKeyCapturePeerId || ''
        this.winKeyCaptureActive = false
        this.winKeyCapturePeerId = ''
        try {
          return Promise.resolve(this.api.p2pSetWinKeyCapture(peerId, false)).then(
            () => true,
            () => false
          )
        } catch {
          return Promise.resolve(false)
        }
      }
      const peerId = this.activePeerId || ''
      if (!peerId || !this.desktopActive) return Promise.resolve(false)
      this.winKeyCaptureActive = true
      this.winKeyCapturePeerId = peerId
      try {
        return Promise.resolve(this.api.p2pSetWinKeyCapture(peerId, true)).then(
          (result) => result || { ok: false, ready: false },
          () => ({ ok: false, ready: false })
        )
      } catch {
        return Promise.resolve({ ok: false, ready: false })
      }
    },
    async toggleControl() {
      if (!this.desktopActive || this.controlToggling) return
      if (this.controlEnabled) {
        this.controlEnabled = false
        this.setWinKeyCapture(false)
        this.releaseRemoteInputs()
        return
      }
      this.controlToggling = true
      try {
        // 等待控制端 Win 键拦截钩子就绪并开启后再进入控制状态，避免首次按键触发本机菜单
        const result = await this.setWinKeyCapture(true)
        const ready = Boolean(result && (result.ok ?? result.ready))
        if (!this.desktopActive || !this.activePeerId) {
          this.setWinKeyCapture(false)
          return
        }
        this.controlEnabled = true
        this.pointerOverRemote = false
        this.$nextTick(() => this.$refs.viewer?.focus?.())
        if (!ready && !result?.unsupported) {
          this.inputWarning = 'Win 键拦截未就绪，首次按下 Win 键可能会先触发本机菜单'
        }
      } finally {
        this.controlToggling = false
      }
    },
    invalidateViewerRect() {
      this.viewerRectCache = null
      this.stageSizeCache = null
    },
    ensureViewerObserver() {
      const viewer = this.$refs.viewer
      if (!viewer || typeof ResizeObserver === 'undefined') return
      if (this.viewerResizeObserver) {
        try {
          this.viewerResizeObserver.disconnect()
        } catch {
          // 忽略
        }
        this.viewerResizeObserver = null
      }
      try {
        this.viewerResizeObserver = new ResizeObserver(() => {
          this.viewerRectCache = null
          this.stageSizeCache = null
        })
        this.viewerResizeObserver.observe(viewer)
        if (this.$refs.screenStage) this.viewerResizeObserver.observe(this.$refs.screenStage)
      } catch {
        this.viewerResizeObserver = null
      }
    },
    refreshViewerRect() {
      const canvas = this.$refs.screenCanvas
      if (!canvas) {
        this.viewerRectCache = null
        return null
      }
      const rect = canvas.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) {
        this.viewerRectCache = null
        return null
      }
      let left = rect.left
      let top = rect.top
      let width = rect.width
      let height = rect.height
      // “缩放”模式使用 object-fit: contain 居中显示，按实际画面区域换算坐标
      if (this.activeScaleMode === 'fit') {
        const contentWidth = Number(canvas.width) || this.frameWidth || 1
        const contentHeight = Number(canvas.height) || this.frameHeight || 1
        const ratio = contentWidth / contentHeight
        if (width / height > ratio) {
          width = height * ratio
        } else {
          height = width / ratio
        }
        left = rect.left + (rect.width - width) / 2
        top = rect.top + (rect.height - height) / 2
      }
      const content = { left, top, width, height, measuredAt: performance.now() }
      this.viewerRectCache = content
      return content
    },
    getViewerPoint(event, allowOutside = false) {
      // 高频指针事件命中缓存，避免每次移动都调用 getBoundingClientRect 触发同步布局
      let content = this.viewerRectCache
      if (!content || performance.now() - (content.measuredAt || 0) > 500) {
        content = this.refreshViewerRect()
      }
      if (!content) return null
      const nx = (event.clientX - content.left) / content.width
      const ny = (event.clientY - content.top) / content.height
      if (!Number.isFinite(nx) || !Number.isFinite(ny)) return null
      const inside = nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1
      if (!inside && !allowOutside) return { inside: false, x: 0, y: 0 }
      return {
        inside,
        x: Math.min(1, Math.max(0, nx)),
        y: Math.min(1, Math.max(0, ny))
      }
    },
    setScreenScaleMode(mode) {
      if (!this.scaleModeOptions.some((item) => item.value === mode)) return
      this.screenScaleMode = mode
      this.savePrefs()
    },
    setDragCursorHidden(hidden) {
      if (typeof document === 'undefined' || !document.body) return
      document.body.classList.toggle('p2p-hide-cursor', Boolean(hidden))
    },
    sendInput(payload) {
      if (!this.activePeerId || !this.api?.p2pRemoteInput) return
      this.api.p2pRemoteInput(this.activePeerId, { ...payload, displayIndex: this.displayIndex })
    },
    scheduleMove(point) {
      this.pendingMove = point
      this.lastRemotePoint = point
      const now = performance.now()
      const interval = POINTER_MOVE_SEND_INTERVAL_MS
      if (!this.moveNextAt) this.moveNextAt = now
      if (now >= this.moveNextAt) {
        if (this.moveTimer) {
          clearTimeout(this.moveTimer)
          this.moveTimer = null
        }
        // 按固定节拍推进下一次发送时间，避免高频事件时超过 250Hz
        const overdue = now - this.moveNextAt
        this.moveNextAt =
          overdue > interval * 4
            ? now + interval
            : this.moveNextAt + interval * (Math.floor(overdue / interval) + 1)
        this.flushPendingMove(now)
        return
      }
      if (this.moveTimer) return
      const wait = Math.max(1, Math.ceil(this.moveNextAt - now))
      this.moveTimer = setTimeout(() => {
        this.moveTimer = null
        const fireAt = performance.now()
        this.moveNextAt = fireAt + interval
        this.flushPendingMove(fireAt)
      }, wait)
    },
    flushPendingMove(now) {
      this.lastMoveAt = now
      if (!this.pendingMove || !this.controlEnabled || !this.desktopActive) return
      const target = this.pendingMove
      this.pendingMove = null
      const last = this.lastSentPoint
      if (
        last &&
        Math.abs(target.x - last.x) < 0.0002 &&
        Math.abs(target.y - last.y) < 0.0002
      ) {
        return
      }
      this.lastSentPoint = target
      this.moveSendCount = (this.moveSendCount || 0) + 1
      this.sendInput({ type: 'mouseMove', x: target.x, y: target.y })
    },
    onViewerRawPointerMove(event) {
      // pointerrawupdate 不受渲染帧合并，可保留高回报率鼠标的原始采样点
      this.rawPointerActive = true
      this.handleViewerPointerMove(event)
    },
    onViewerMouseMove(event) {
      // 支持 pointerrawupdate 时忽略按帧合并的 pointermove，避免重复发送
      if (this.rawPointerActive) return
      this.handleViewerPointerMove(event)
    },
    handleViewerPointerMove(event) {
      const target = event.target
      if (target && target !== this.$refs.screenCanvas && target.closest?.('.fullscreen-scale-switch')) {
        if (this.pointerOverRemote) this.pointerOverRemote = false
        return
      }
      if (!this.controlEnabled || !this.desktopActive) {
        if (this.pointerOverRemote) this.pointerOverRemote = false
        return
      }
      const dragging = this.pressedButton !== null
      const point = this.getViewerPoint(event, dragging)
      if (!point) {
        if (this.pointerOverRemote) this.pointerOverRemote = false
        return
      }
      const inside = Boolean(point.inside)
      if (this.pointerOverRemote !== inside) this.pointerOverRemote = inside
      if (!inside && !dragging) {
        this.pendingMove = null
        return
      }
      this.scheduleMove({ x: point.x, y: point.y })
    },
    onViewerMouseLeave() {
      if (this.pressedButton !== null) return
      if (this.pointerOverRemote) this.pointerOverRemote = false
      this.pendingMove = null
    },
    onViewerMouseDown(event) {
      if (event.target?.closest?.('.fullscreen-scale-switch')) return
      if (!this.controlEnabled || !this.desktopActive) return
      this.viewerRectCache = null
      const point = this.getViewerPoint(event, false)
      if (!point || !point.inside) return
      event.preventDefault()
      try {
        if (event.currentTarget?.setPointerCapture && Number.isInteger(event.pointerId)) {
          event.currentTarget.setPointerCapture(event.pointerId)
        }
      } catch {
        // 忽略指针捕获异常
      }
      this.$refs.viewer?.focus?.()
      if (this.pressedButton !== null && this.pressedButton !== event.button) {
        const previous = this.pressedButton
        this.sendInput({ type: 'mouseUp', button: previous, x: point.x, y: point.y })
      }
      this.pressedButton = event.button
      this.pointerOverRemote = true
      this.setDragCursorHidden(true)
      this.lastRemotePoint = { x: point.x, y: point.y }
      this.lastSentPoint = { x: point.x, y: point.y }
      this.sendInput({ type: 'mouseDown', button: event.button, x: point.x, y: point.y })
    },
    onWindowMouseUp(event) {
      if (this.pressedButton === null) return
      const button = this.pressedButton
      this.pressedButton = null
      this.setDragCursorHidden(false)
      if (!this.desktopActive || !this.controlEnabled) {
        this.pointerOverRemote = false
        return
      }
      const point = this.getViewerPoint(event, true) || this.lastRemotePoint || { x: 0, y: 0 }
      this.pointerOverRemote = Boolean(point?.inside)
      if (!point) return
      this.lastRemotePoint = { x: point.x, y: point.y }
      this.lastSentPoint = { x: point.x, y: point.y }
      this.sendInput({ type: 'mouseUp', button, x: point.x, y: point.y })
    },
    onViewerWheel(event) {
      if (!this.controlEnabled || !this.desktopActive) return
      event.preventDefault()
      let delta = Number(event.deltaY) || 0
      if (event.deltaMode === 1) delta *= 40
      else if (event.deltaMode === 2) delta *= 400
      if (!delta) return
      this.sendInput({ type: 'wheel', deltaY: delta })
    },
    isEditableTarget(target) {
      if (!target || !target.tagName) return false
      const tag = String(target.tagName).toUpperCase()
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
      return Boolean(target.isContentEditable)
    },
    shouldHandleRemoteKey(event) {
      if (!this.controlEnabled || !this.desktopActive || !this.activePeerId) return false
      if (event.isComposing) return false
      if (this.isEditableTarget(event.target)) return false
      if (document.querySelector('.modal-mask')) return false
      return true
    },
    buildKeyPayload(type, event) {
      return {
        type,
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey
      }
    },
    onRemoteKeyDown(event) {
      if (!this.shouldHandleRemoteKey(event)) return
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation?.()
      const code = event.code || event.key
      if (this.pressedKeyCodes) this.pressedKeyCodes.add(code)
      this.sendInput(this.buildKeyPayload('keyDown', event))
    },
    onRemoteKeyUp(event) {
      if (!this.shouldHandleRemoteKey(event)) return
      event.preventDefault()
      event.stopPropagation()
      event.stopImmediatePropagation?.()
      const code = event.code || event.key
      if (this.pressedKeyCodes) this.pressedKeyCodes.delete(code)
      this.sendInput(this.buildKeyPayload('keyUp', event))
    },
    onWindowBlur() {
      this.setWinKeyCapture(false)
      if (this.controlEnabled) this.releaseRemoteInputs()
      this.viewerFocused = false
    },
    onWindowFocus() {
      if (document.hasFocus() && this.controlEnabled && this.desktopActive && this.activePeerId) {
        this.setWinKeyCapture(true)
      }
    }
  }
}
</script>

<template>
  <div class="page p2p-page" :class="{ 'fullscreen-mode': fullscreenMode, 'desktop-mode': desktopMode }">
    <transition name="toast-fade">
      <div v-if="toastNotice" class="p2p-toast" :class="toastNotice.type" role="status" aria-live="polite">
        <span class="p2p-toast-dot" aria-hidden="true"></span>
        <span class="p2p-toast-text">{{ toastNotice.text }}</span>
        <button class="p2p-toast-close" type="button" @click="dismissNotice">关闭</button>
      </div>
    </transition>

    <div class="p2p-layout">
      <aside class="p2p-sidebar">
        <section class="card p2p-device-card p2p-discovered-card">
          <div class="card-header">
            <span class="card-title">发现的设备</span>
            <div class="row">
              <span class="badge">{{ (status.peers || []).length }}</span>
              <button class="btn sm" type="button" :disabled="refreshing" title="刷新设备列表" @click="refreshStatus">
                {{ refreshing ? '刷新中…' : '刷新' }}
              </button>
            </div>
          </div>
          <div v-if="(status.peers || []).length > 2" class="peer-filter-bar">
            <input v-model="peerFilter" class="input" type="text" placeholder="搜索设备名称、IP 或系统" />
            <button v-if="peerFilter.trim()" class="btn sm" type="button" @click="peerFilter = ''">清除</button>
          </div>
          <div class="card-body p2p-card-body p2p-device-body">
            <div v-if="!(status.peers || []).length" class="p2p-empty">
              <span>暂未发现其他 ToAS 设备</span>
              <span class="muted small">确认对方已打开 ToAS工具箱 并在同一网络，或使用下方手动连接</span>
            </div>
            <div v-else-if="!filteredPeers.length" class="p2p-empty">
              <span>没有匹配「{{ peerFilter.trim() }}」的设备</span>
              <button class="btn sm" type="button" @click="peerFilter = ''">清除筛选</button>
            </div>
            <div v-else class="peer-list">
              <div
                v-for="peer in filteredPeers"
                :key="peer.id"
                class="peer-row"
                :class="{ active: activePeerId === peer.id }"
              >
                <div class="peer-main">
                  <span class="state-dot" :class="{ on: isConnected(peer.id) }"></span>
                  <div class="peer-info">
                    <div class="peer-name-line">
                      <strong class="truncate" :title="peer.name">{{ peer.name }}</strong>
                      <span v-if="peer.cloud" class="badge primary">跨网段</span>
                      <span v-if="peer.manual" class="badge">手动</span>
                      <span v-if="peer.hasPassword" class="badge">已设密码</span>
                      <span v-if="isConnected(peer.id)" class="badge success">已授权</span>
                    </div>
                    <div class="peer-meta">
                      <span class="mono">{{ peer.ip }}:{{ peer.port }}</span>
                      <span>{{ peer.platform || '未知系统' }}</span>
                      <span v-if="peer.version">v{{ peer.version }}</span>
                    </div>
                  </div>
                </div>
                <div class="peer-actions">
                  <button class="btn sm primary" type="button" :disabled="connectingId === peer.id" @click="openPeer(peer, 'files')">
                    {{ connectingId === peer.id ? '等待确认…' : '文件访问' }}
                  </button>
                  <button class="btn sm" type="button" :disabled="connectingId === peer.id" @click="openPeer(peer, 'desktop')">远程桌面</button>
                  <button v-if="isConnected(peer.id)" class="btn sm danger" type="button" @click="disconnectPeer(peer)">断开</button>
                  <button v-if="peer.manual" class="btn sm ghost" type="button" @click="removeManualPeer(peer)">移除</button>
                </div>
              </div>
            </div>
          </div>
          <div class="manual-box">
            <div class="manual-title">手动连接</div>
            <div class="manual-row">
              <input
                v-model="manualAddress"
                class="input mono"
                type="text"
                placeholder="IP 或 IP:端口，如 192.168.1.20:47891"
                @keyup.enter="addManualPeer"
              />
              <button class="btn" type="button" :disabled="manualConnecting || !manualAddress.trim()" @click="addManualPeer">
                {{ manualConnecting ? '连接中…' : '连接' }}
              </button>
            </div>
            <div class="muted small manual-hint">跨网段或广播受限时，可使用对方本机地址手动连接</div>
          </div>
        </section>

        <section class="card p2p-device-card p2p-authorized-card">
          <div class="card-header">
            <span class="card-title">已授权访问本机的设备</span>
            <span class="badge">{{ (status.authorized || []).length }}</span>
          </div>
          <div class="card-body p2p-card-body p2p-device-body">
            <div v-if="!(status.authorized || []).length" class="muted small authorized-empty">
              暂无设备获得本机授权，对方发起连接时需要在本机弹窗确认
            </div>
            <div v-else class="auth-list">
              <div v-for="item in status.authorized" :key="item.token" class="auth-row">
                <div class="auth-info">
                  <div class="auth-name-line">
                    <strong class="truncate">{{ item.peerName }}</strong>
                    <span v-if="item.autoApproved" class="badge">密码授权</span>
                  </div>
                  <span class="muted small">{{ formatTime(item.grantedAt) }} 授权</span>
                </div>
                <button class="btn sm danger" type="button" @click="revokeIncoming(item)">解除授权</button>
              </div>
            </div>
          </div>
        </section>
      </aside>

      <main class="p2p-main">
        <section v-if="!activePeer" class="card remote-settings-card">
          <div class="card-header remote-settings-head">
            <div class="remote-settings-title">
              <span class="card-title">远程设置</span>
              <span class="badge" :class="status.httpPort ? 'success' : 'danger'">
                {{ status.httpPort ? '本机服务运行中' : '本机服务未启动' }}
              </span>
            </div>
            <div class="btn-group">
              <button class="btn sm" type="button" :disabled="refreshing" @click="refreshStatus">
                {{ refreshing ? '刷新中…' : '刷新状态' }}
              </button>
              <button class="btn sm primary" type="button" :disabled="configSaving" @click="saveConfig">
                {{ configSaving ? '保存中…' : '保存设置' }}
              </button>
            </div>
          </div>
          <div class="card-body remote-settings-body">
            <div class="settings-grid">
              <div class="form-row">
                <label class="form-label" for="p2p-config-name">远程名称</label>
                <input
                  id="p2p-config-name"
                  v-model="configName"
                  class="input"
                  type="text"
                  maxlength="40"
                  placeholder="其他设备看到的本机名称"
                  @keyup.enter="saveConfig"
                />
              </div>
              <div class="form-row">
                <label class="form-label" for="p2p-config-password">连接密码</label>
                <input
                  id="p2p-config-password"
                  v-model="configPassword"
                  class="input"
                  type="password"
                  maxlength="64"
                  autocomplete="new-password"
                  placeholder="默认为空"
                  @keyup.enter="saveConfig"
                />
              </div>
            </div>
            <div class="muted small settings-tip">
              连接密码默认为空：留空时对方访问必须由本机弹窗确认；设置密码后，对方输入正确密码即可直接访问，无需本机确认。
            </div>
          </div>
        </section>

        <section v-if="activePeer" class="card workspace-card">
          <div class="card-header workspace-head">
            <div class="workspace-title">
              <span class="card-title">正在访问 {{ activePeer.name }}</span>
              <span class="muted small mono">{{ activePeer.ip }}:{{ activePeer.port }}</span>
            </div>
            <button class="btn sm" type="button" @click="closeWorkspace">关闭</button>
          </div>

          <div class="workspace-tabs">
            <button class="tab-btn" :class="{ active: activeTab === 'files' }" type="button" @click="switchTab('files')">文件访问</button>
            <button class="tab-btn" :class="{ active: activeTab === 'desktop' }" type="button" @click="switchTab('desktop')">远程桌面</button>
          </div>

          <div class="card-body workspace-body">
            <div v-if="activeTab === 'files'" class="files-panel">
              <div class="files-toolbar">
                <button class="btn sm" type="button" :disabled="!filePath || filesLoading" @click="goUp">返回上级</button>
                <div class="path-bar mono truncate" :title="currentPathLabel">{{ currentPathLabel }}</div>
                <input v-model="fileFilter" class="input search-input" type="text" placeholder="筛选当前目录" :disabled="!fileEntries.length" />
                <select v-model="fileSortBy" class="select sm-select file-sort-select" title="排序字段" :disabled="!fileEntries.length">
                  <option value="name">名称</option>
                  <option value="size">大小</option>
                  <option value="time">时间</option>
                </select>
                <button
                  class="btn sm"
                  type="button"
                  :disabled="!fileEntries.length"
                  :title="fileSortAsc ? '当前升序，点击切换降序' : '当前降序，点击切换升序'"
                  @click="fileSortAsc = !fileSortAsc"
                >{{ fileSortAsc ? '↑' : '↓' }}</button>
                <button class="btn sm" type="button" :disabled="filesLoading" @click="loadFiles(filePath)">刷新</button>
              </div>

              <div v-if="downloadProgress && downloadingPath" class="download-progress">
                <div class="download-progress-head">
                  <span class="truncate">正在下载：{{ downloadingPath.split('\\').pop().split('/').pop() }}</span>
                  <span class="mono">
                    {{ formatSize(downloadProgress.received) }}<template v-if="downloadProgress.total"> / {{ formatSize(downloadProgress.total) }}</template>
                    <template v-if="downloadPercent !== null"> · {{ downloadPercent }}%</template>
                  </span>
                </div>
                <div class="progress-track">
                  <div
                    class="progress-fill"
                    :class="{ indeterminate: downloadPercent === null }"
                    :style="downloadPercent !== null ? { width: `${downloadPercent}%` } : {}"
                  ></div>
                </div>
              </div>

              <div v-if="downloadedPath" class="download-done">
                <span class="truncate">已保存到：{{ downloadedPath }}</span>
                <button class="btn sm" type="button" @click="showInFolder(downloadedPath)">打开所在文件夹</button>
              </div>

              <div v-if="filesLoading" class="p2p-empty small">正在读取远程目录…</div>
              <div v-else-if="!fileEntries.length" class="p2p-empty small">此目录为空</div>
              <div v-else-if="!filteredEntries.length" class="p2p-empty small">没有匹配的文件或文件夹</div>
              <div v-else class="file-table">
                <div class="file-row file-header">
                  <span class="col-name">名称</span>
                  <span class="col-size">大小</span>
                  <span class="col-time">修改时间</span>
                  <span class="col-action">操作</span>
                </div>
                <div
                  v-for="entry in filteredEntries"
                  :key="entry.path"
                  class="file-row"
                  @dblclick="enterEntry(entry)"
                >
                  <div class="col-name">
                    <span class="badge" :class="{ primary: entry.isDir }">{{ entry.isDir ? '目录' : '文件' }}</span>
                    <span class="truncate" :title="entry.name">{{ entry.name }}</span>
                  </div>
                  <span class="col-size mono">{{ entry.isDir ? '—' : formatSize(entry.size) }}</span>
                  <span class="col-time">{{ formatTime(entry.mtime) }}</span>
                  <div class="col-action">
                    <button class="btn sm" type="button" @click="enterEntry(entry)">
                      {{ entry.isDir ? '打开' : downloadingPath === entry.path ? '下载中…' : '下载' }}
                    </button>
                  </div>
                </div>
              </div>
              <div class="files-footer muted small">
                <span>共 {{ fileEntries.length }} 项<template v-if="fileFilter.trim()">，匹配 {{ filteredEntries.length }} 项</template></span>
                <span>双击文件夹进入，双击文件下载</span>
              </div>
            </div>

            <div v-else class="desktop-panel">
              <div class="desktop-toolbar">
                <div class="desktop-info">
                  <span v-if="hasFrame" class="badge" :class="{ success: controlEnabled }">{{ controlEnabled ? '控制中' : '仅查看' }}</span>
                  <span v-if="frameWidth && frameHeight" class="badge">{{ frameWidth }} × {{ frameHeight }}</span>
                  <span v-if="desktopActive" class="badge success">{{ frameFps || 0 }} / {{ desktopFps }} FPS</span>
                  <span v-if="desktopActive && controlEnabled" class="badge" title="远程鼠标移动事件的实际发送频率">鼠标 {{ pointerHz || 0 }} Hz</span>
                  <span v-if="frameError && hasFrame" class="badge danger">{{ frameError }}</span>
                </div>
                <div class="btn-group">
                  <div
                    v-if="fullscreenMode"
                    class="fullscreen-scale-switch"
                    role="group"
                    aria-label="画面显示模式"
                  >
                    <button
                      v-for="option in scaleModeOptions"
                      :key="option.value"
                      class="scale-switch-btn"
                      :class="{ active: screenScaleMode === option.value }"
                      type="button"
                      :title="option.title"
                      @click="setScreenScaleMode(option.value)"
                    >
                      {{ option.label }}
                    </button>
                  </div>
                  <label class="inline-select">
                    <span>画质</span>
                    <select v-model="desktopQuality" class="select sm-select" @change="onQualityChange">
                      <option value="smooth">流畅</option>
                      <option value="balanced">均衡</option>
                      <option value="sharp">高清</option>
                      <option value="original">原画</option>
                    </select>
                  </label>
                  <label class="inline-select">
                    <span>帧率</span>
                    <select v-model.number="desktopFps" class="select sm-select" @change="onFpsChange">
                      <option v-for="fps in fpsOptions" :key="fps" :value="fps">{{ fps }} FPS</option>
                    </select>
                  </label>
                  <label class="inline-select">
                    <span>码率</span>
                    <select v-model.number="desktopBitrate" class="select sm-select" @change="onBitrateChange">
                      <option v-for="option in bitrateOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
                    </select>
                  </label>
                  <label v-if="displayCount > 1" class="inline-select">
                    <span>显示器</span>
                    <select v-model.number="displayIndex" class="select sm-select" @change="onDisplayChange">
                      <option v-for="n in displayCount" :key="n" :value="n - 1">显示器 {{ n }}</option>
                    </select>
                  </label>
                  <button class="btn sm" type="button" :disabled="!desktopActive" @click="startDesktop">重连画面</button>
                  <button
                    class="btn sm"
                    :class="controlEnabled ? 'danger' : 'primary'"
                    type="button"
                    :disabled="!desktopActive || controlToggling"
                    @click="toggleControl"
                  >
                    {{ controlToggling ? '准备控制…' : controlEnabled ? '关闭控制' : '开启控制' }}
                  </button>
                  <button class="btn sm" type="button" @click="toggleFullscreenByP2P">
                    {{ isFullscreen ? '退出全屏' : '全屏' }}
                  </button>
                  <button v-if="fullscreenMode" class="btn sm" type="button" @click="closeWorkspace">关闭访问</button>
                </div>
              </div>

              <div
                ref="viewer"
                class="screen-viewer"
                :class="{ controlling: controlEnabled, focused: viewerFocused, 'hide-local-cursor': hideLocalCursor }"
                tabindex="0"
                @focus="viewerFocused = true"
                @blur="viewerFocused = false"
                @pointerrawupdate.capture="onViewerRawPointerMove"
                @pointermove="onViewerMouseMove"
                @pointerenter="invalidateViewerRect"
                @pointerdown="onViewerMouseDown"
                @pointerleave="onViewerMouseLeave"
                @wheel="onViewerWheel"
                @contextmenu.prevent
              >
                <div ref="screenStage" class="screen-stage" :class="{ hidden: !hasFrame }">
                  <canvas ref="screenCanvas" class="screen-canvas" :class="'scale-' + activeScaleMode"></canvas>
                </div>
                <div v-if="!hasFrame" class="screen-placeholder">
                  <span v-if="frameError" class="screen-error">{{ frameError }}</span>
                  <span v-else-if="desktopActive" class="muted">正在连接远程桌面画面…</span>
                  <span v-else class="muted">远程桌面未连接</span>
                  <button v-if="!desktopActive" class="btn primary sm" type="button" @click="startDesktop">开始远程桌面</button>
                  <button v-else-if="frameError" class="btn sm" type="button" @click="startDesktop">立即重试</button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section v-else class="card local-info-card">
          <div class="card-header">
            <span class="card-title">本机信息</span>
            <span class="badge" :class="status.httpPort ? 'success' : 'danger'">{{ status.httpPort ? '运行中' : '未启动' }}</span>
          </div>
          <div class="card-body p2p-card-body">
            <div class="empty workspace-empty local-empty-hint">
              <span>请选择设备开始远程协助</span>
              <span class="muted small">在左侧选择设备并点击「文件访问」或「远程桌面」，对方确认授权后即可使用</span>
            </div>
            <div class="info-row">
              <span>本机地址</span>
              <div class="address-list">
                <span v-if="!localAddresses.length" class="muted">—</span>
                <span v-for="address in localAddresses" :key="address" class="address-line">
                  <span class="mono">{{ address }}</span>
                  <button class="btn sm" type="button" @click="copyAddress(address)">{{ copiedAddress === address ? '已复制' : '复制' }}</button>
                </span>
              </div>
            </div>
            <div class="info-row">
              <span>设备名称</span>
              <strong class="truncate" :title="status.deviceName">{{ status.deviceName || '—' }}</strong>
            </div>
            <div class="info-row">
              <span>设备 ID</span>
              <strong class="mono">{{ shortId }}</strong>
            </div>
            <div class="info-row">
              <span>远程服务</span>
              <strong class="mono">{{ status.httpPort ? `0.0.0.0:${status.httpPort}` : status.httpError || '—' }}</strong>
            </div>
            <div class="info-row">
              <span>局域网发现</span>
              <strong :class="{ 'danger-text': Boolean(status.discoveryError) }">
                {{ status.discoveryError ? `异常：${status.discoveryError}` : `UDP ${status.discoveryPort} 监听中` }}
              </strong>
            </div>
            <div class="info-row">
              <span>跨网段发现</span>
              <strong :class="{ 'danger-text': Boolean(status.cloudError) }">{{ cloudStatusText }}</strong>
            </div>
            <div class="muted small p2p-tip">
              5G / 2.4G 不同网段时，会通过云端发现同公网 IP 的设备并尝试直连；如无法发现，请确认防火墙允许 ToAS工具箱 访问专用网络。
            </div>
          </div>
        </section>
      </main>
    </div>

    <Teleport to="body">
      <transition name="fade">
        <div v-if="connectTarget" class="modal-mask">
          <div class="modal connect-modal">
            <div class="modal-header">
              <span>连接到 {{ connectTarget.peer.name }}</span>
            </div>
            <div class="modal-body connect-body">
              <div class="connect-target muted small mono">{{ connectTarget.peer.ip }}:{{ connectTarget.peer.port }}</div>
              <label class="form-label" for="p2p-connect-password">连接密码</label>
              <input
                id="p2p-connect-password"
                ref="connectPasswordInput"
                v-model="connectPassword"
                class="input"
                type="password"
                maxlength="64"
                autocomplete="off"
                placeholder="请输入连接密码（可选）"
                @keyup.enter="confirmConnect"
              />
              <div class="muted small connect-hint">
                <template v-if="connectTarget.peer.hasPassword">
                  对方已设置连接密码，输入正确密码可直接访问，无需对方确认；留空将向对方发起确认请求。
                </template>
                <template v-else>
                  对方未设置连接密码，发起后需要对方在弹窗中点击「允许」确认。
                </template>
              </div>
              <div v-if="connectError" class="connect-error">{{ connectError }}</div>
            </div>
            <div class="modal-footer">
              <button class="btn" type="button" @click="cancelConnect">取消</button>
              <button class="btn primary" type="button" :disabled="Boolean(connectingId)" @click="confirmConnect">
                {{ connectingId ? '连接中…' : '发起连接' }}
              </button>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>
  </div>
</template>

<style scoped>
.p2p-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: 100%;
  max-width: 100%;
}

.p2p-toast {
  position: fixed;
  top: calc(var(--titlebar-height) + 14px);
  left: 50%;
  transform: translateX(-50%);
  z-index: 1300;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: max-content;
  max-width: min(640px, calc(100vw - 32px));
  padding: 9px 10px 9px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: linear-gradient(180deg, var(--panel), var(--panel-soft));
  color: var(--text);
  box-shadow: var(--shadow-lg);
  font-size: 13px;
  line-height: 1.45;
  pointer-events: none;
}

.p2p-toast-dot {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-soft);
}

.p2p-toast.error {
  border-color: rgba(220, 38, 38, 0.28);
}

.p2p-toast.error .p2p-toast-dot {
  background: var(--danger);
  box-shadow: 0 0 0 3px var(--danger-soft);
}

.p2p-toast.success {
  border-color: rgba(22, 163, 74, 0.28);
}

.p2p-toast.success .p2p-toast-dot {
  background: var(--success);
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.12);
}

.p2p-toast-text {
  flex: 1;
  min-width: 0;
  word-break: break-word;
}

.p2p-toast-close {
  flex: none;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-2);
  cursor: pointer;
  font-size: 12px;
  padding: 3px 6px;
  transition: background var(--transition), color var(--transition);
  pointer-events: auto;
}

.p2p-toast-close:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.toast-fade-enter-active,
.toast-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}

.toast-fade-enter-from,
.toast-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px);
}

.p2p-page {
  height: 100%;
  max-height: 100%;
  min-height: 0;
  padding: 14px 24px;
  box-sizing: border-box;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.p2p-layout {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 25fr) minmax(0, 75fr);
  grid-template-rows: minmax(0, 1fr);
  gap: 14px;
  align-items: stretch;
  overflow-y: auto;
  overflow-x: hidden;
}

.p2p-sidebar {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  height: 100%;
  max-height: 100%;
  min-height: 0;
}

.p2p-device-card {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.p2p-discovered-card {
  flex: 7 1 0;
}

.p2p-authorized-card {
  flex: 3 1 0;
}

.p2p-device-card .card-header {
  flex: 0 0 auto;
}

.p2p-device-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.p2p-discovered-card .manual-box {
  flex: 0 0 auto;
}

.p2p-main {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.remote-settings-card {
  flex: 0 0 auto;
}

.remote-settings-head {
  flex-wrap: wrap;
}

.remote-settings-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.remote-settings-body {
  padding: 12px 16px;
}

.settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.settings-grid .form-row {
  margin-bottom: 0;
}

.settings-tip {
  margin-top: 9px;
  line-height: 1.55;
}

.p2p-card-body {
  padding: 12px 16px;
}

.p2p-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 110px;
  color: var(--text-3);
  font-size: 12.5px;
  text-align: center;
  line-height: 1.6;
}

.small {
  font-size: 11.5px;
}

/* ---------- 设备列表 ---------- */
.peer-filter-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 16px 0;
  flex: 0 0 auto;
}

.peer-filter-bar .input {
  flex: 1;
  min-width: 0;
  height: 30px;
  font-size: 12px;
}

.peer-list {
  display: flex;
  flex-direction: column;
}

.peer-row {
  padding: 10px 0;
  border-bottom: 1px solid var(--border);
}

.peer-row:first-child {
  padding-top: 0;
}

.peer-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.peer-row.active {
  margin: 0 -8px;
  padding: 10px 8px;
  border-radius: 8px;
  background: var(--primary-soft);
}

.peer-row.active:first-child {
  padding-top: 10px;
}

.peer-main {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.state-dot {
  flex: none;
  width: 7px;
  height: 7px;
  margin-top: 5px;
  border-radius: 50%;
  background: #cbd2dc;
}

.state-dot.on {
  background: var(--success);
}

.peer-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.peer-name-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 0;
}

.peer-name-line strong {
  font-size: 13px;
  font-weight: 600;
}

.peer-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px 8px;
  color: var(--text-3);
  font-size: 11px;
}

.peer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
  padding-left: 15px;
}

.manual-box {
  padding: 12px 16px 14px;
  border-top: 1px solid var(--border);
}

.manual-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
  margin-bottom: 7px;
}

.manual-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.manual-row .input {
  flex: 1;
  min-width: 0;
  height: 32px;
  font-size: 12px;
}

.manual-row .btn {
  flex: none;
  height: 32px;
}

.manual-hint {
  margin-top: 6px;
  line-height: 1.5;
}

/* ---------- 本机信息 ---------- */
.info-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
}

.info-row > span:first-child {
  flex: none;
  color: var(--text-2);
}

.info-row > strong {
  min-width: 0;
  text-align: right;
  font-weight: 500;
  word-break: break-all;
}

.info-row:last-of-type {
  border-bottom: none;
}

.address-list {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  min-width: 0;
}

.address-line {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.address-line .btn.sm {
  height: 22px;
  padding: 0 7px;
  font-size: 11px;
}

.p2p-tip {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--border);
  line-height: 1.6;
}

.danger-text {
  color: var(--danger) !important;
}

.authorized-empty {
  padding: 4px 0;
  line-height: 1.6;
}

.auth-list {
  display: flex;
  flex-direction: column;
}

.auth-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px 10px;
  padding: 8px 0;
  border-bottom: 1px solid var(--border);
}

.auth-row:first-child {
  padding-top: 0;
}

.auth-row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.auth-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.auth-info strong {
  font-size: 12.5px;
  font-weight: 500;
}

/* ---------- 工作区 ---------- */
.workspace-card {
  flex: 1 1 auto;
  overflow: hidden;
  min-height: 0;
  max-height: 100%;
  display: flex;
  flex-direction: column;
}

.workspace-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.workspace-title {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.workspace-tabs {
  display: flex;
  gap: 4px;
  padding: 8px 16px 0;
  border-bottom: 1px solid var(--border);
}

.tab-btn {
  height: 32px;
  padding: 0 12px;
  margin-bottom: -1px;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
  transition: color var(--transition), border-color var(--transition);
}

.tab-btn:hover {
  color: var(--text);
}

.tab-btn.active {
  color: var(--primary);
  border-bottom-color: var(--primary);
  font-weight: 600;
}

.workspace-body {
  padding: 14px 16px 16px;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.workspace-empty {
  min-height: 420px;
  gap: 8px;
}

.local-info-card .local-empty-hint {
  min-height: 0;
  padding: 6px 0 16px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--border);
  gap: 4px;
}

/* ---------- 文件面板 ---------- */
.files-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.files-panel > .p2p-empty {
  flex: 1;
  min-height: 0;
}

.files-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 0 0 auto;
}

.path-bar {
  flex: 1;
  min-width: 140px;
  height: 30px;
  line-height: 28px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--panel-soft);
  color: var(--text-2);
  font-size: 11.5px;
}

.files-toolbar .search-input {
  flex: 0 0 170px;
  height: 30px;
  width: auto;
  font-size: 12px;
}

.files-toolbar .file-sort-select {
  height: 30px;
  width: auto;
  font-size: 12px;
}

.files-toolbar .btn.sm {
  height: 30px;
}

.download-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: 0 0 auto;
  padding: 9px 11px;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  background: var(--panel-soft);
}

.download-progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11.5px;
  color: var(--text-2);
}

.progress-track {
  height: 5px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--primary);
  transition: width 160ms linear;
}

.progress-fill.indeterminate {
  width: 35%;
  animation: p2p-progress-slide 1.1s ease-in-out infinite;
}

@keyframes p2p-progress-slide {
  from {
    transform: translateX(-100%);
  }
  to {
    transform: translateX(300%);
  }
}

.download-done {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex: 0 0 auto;
  padding: 8px 10px;
  border: 1px solid rgba(22, 163, 74, 0.25);
  border-radius: var(--radius-sm);
  background: rgba(22, 163, 74, 0.06);
  color: var(--text-2);
  font-size: 12px;
}

.file-table {
  flex: 1;
  min-height: 0;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow-y: auto;
  overflow-x: hidden;
  max-height: none;
}

.file-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 92px 140px 82px;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 0 10px;
  border-bottom: 1px solid var(--border);
  font-size: 12.5px;
}

.file-row:last-child {
  border-bottom: none;
}

.file-row:not(.file-header):hover {
  background: var(--panel-soft);
}

.file-header {
  position: sticky;
  top: 0;
  z-index: 1;
  min-height: 32px;
  background: var(--panel-soft);
  color: var(--text-3);
  font-size: 11px;
  font-weight: 600;
}

.file-row .col-name {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.file-row .col-size,
.file-row .col-time {
  color: var(--text-2);
  font-size: 11.5px;
  white-space: nowrap;
}

.file-row .col-action {
  display: flex;
  justify-content: flex-end;
}

.file-row .btn.sm {
  height: 26px;
  padding: 0 8px;
}

.files-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  flex: 0 0 auto;
}

/* ---------- 远程桌面 ---------- */
.desktop-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.desktop-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  flex: 0 0 auto;
}

.desktop-info {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.inline-select {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--text-2);
}

.sm-select {
  width: auto;
  height: 28px;
  padding: 0 24px 0 8px;
  font-size: 12px;
  background-position: calc(100% - 13px) 11px, calc(100% - 8px) 11px;
}

.screen-viewer {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1;
  min-height: 0;
  max-height: none;
  padding: 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: #111827;
  overflow: hidden;
  outline: none;
  box-sizing: border-box;
}

.screen-viewer.controlling {
  cursor: default;
}

.screen-viewer.hide-local-cursor {
  cursor: none;
}

.screen-viewer.focused {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px rgba(47, 111, 237, 0.15);
}

.screen-stage {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  max-width: 100%;
  max-height: 100%;
}

.screen-stage.hidden {
  display: none;
}

.screen-canvas {
  display: block;
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
  user-select: none;
  -webkit-user-drag: none;
}

.screen-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 40px 16px;
  text-align: center;
  color: #9ca3af;
  font-size: 12.5px;
}

.screen-error {
  max-width: 480px;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  background: rgba(220, 38, 38, 0.22);
  color: #fca5a5;
  line-height: 1.5;
}

.form-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 10px;
}

.form-label {
  font-size: 12px;
  color: var(--text-2);
  font-weight: 500;
}

.form-row .input {
  height: 32px;
  font-size: 12px;
}

.auth-name-line {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

/* ---------- 连接密码弹窗 ---------- */
.connect-modal {
  width: min(420px, 100%);
}

.connect-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.connect-target {
  margin-bottom: 2px;
}

.connect-body .input {
  height: 34px;
}

.connect-hint {
  margin-top: 2px;
  line-height: 1.55;
}

.connect-error {
  margin-top: 4px;
  padding: 6px 8px;
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: 12px;
  line-height: 1.5;
}

/* ---------- 全屏远控模式 ---------- */
.p2p-page.fullscreen-mode {
  width: 100%;
  max-width: none;
  height: 100%;
  max-height: 100%;
  padding: 8px 10px;
  gap: 0;
  overflow: hidden;
}

.p2p-page.fullscreen-mode .p2p-toast {
  top: 14px;
}

.p2p-page.fullscreen-mode .p2p-hero,
.p2p-page.fullscreen-mode .p2p-sidebar,
.p2p-page.fullscreen-mode .remote-settings-card,
.p2p-page.fullscreen-mode .workspace-head,
.p2p-page.fullscreen-mode .workspace-tabs {
  display: none;
}

.p2p-page.fullscreen-mode .p2p-layout {
  display: flex;
  height: 100%;
  gap: 0;
}

.p2p-page.fullscreen-mode .p2p-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
}

.p2p-page.fullscreen-mode .workspace-card {
  flex: 1;
  height: 100%;
  max-height: none;
  min-height: 0;
}

.p2p-page.fullscreen-mode .workspace-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding: 8px;
  overflow: hidden;
}

.p2p-page.fullscreen-mode .desktop-panel {
  flex: 1;
  min-height: 0;
}

.p2p-page.fullscreen-mode .screen-viewer {
  flex: 1;
  min-height: 0;
  max-height: none;
  height: auto;
  padding: 6px;
}

.p2p-page.fullscreen-mode .screen-stage {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.p2p-page.fullscreen-mode .screen-canvas {
  max-height: 100%;
  width: auto;
  max-width: 100%;
}

.p2p-page.fullscreen-mode .screen-canvas.scale-fit {
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.p2p-page.fullscreen-mode .screen-canvas.scale-fill {
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  object-fit: fill;
}

.p2p-page.fullscreen-mode .screen-canvas.scale-actual {
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.fullscreen-scale-switch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  flex: 0 0 auto;
  cursor: default;
}

.scale-switch-btn {
  height: 24px;
  padding: 0 8px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--text-2);
  font-size: 12px;
  line-height: 24px;
  white-space: nowrap;
  cursor: pointer;
  transition: background var(--transition), color var(--transition);
}

.scale-switch-btn:hover {
  background: var(--bg-soft);
  color: var(--text);
}

.scale-switch-btn.active {
  background: var(--primary);
  color: #fff;
  font-weight: 600;
}

/* ---------- 远程桌面专注布局 ---------- */
.p2p-page.desktop-mode:not(.fullscreen-mode) {
  padding: 8px 14px;
  gap: 8px;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .p2p-layout {
  grid-template-columns: minmax(0, 22fr) minmax(0, 78fr);
  gap: 10px;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .workspace-head {
  padding: 8px 12px;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .workspace-tabs {
  padding: 4px 12px 0;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .workspace-body {
  padding: 8px 10px 10px;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .screen-viewer {
  padding: 6px;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .remote-settings-card {
  display: none;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .workspace-card {
  flex: 1 1 auto;
  height: auto;
  max-height: 100%;
  min-height: 0;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .workspace-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .desktop-panel {
  flex: 1;
  min-height: 0;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .screen-viewer {
  flex: 1;
  min-height: 0;
  max-height: none;
}

.p2p-page.desktop-mode:not(.fullscreen-mode) .screen-canvas {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
}

/* ---------- 响应式 ---------- */
@media (max-width: 900px) {
  .p2p-layout {
    grid-template-columns: minmax(0, 25fr) minmax(0, 75fr);
  }

  .p2p-page.desktop-mode:not(.fullscreen-mode) .p2p-layout {
    grid-template-columns: minmax(0, 22fr) minmax(0, 78fr);
  }
}

@media (max-width: 720px) {
  .p2p-layout {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto;
  }

  .p2p-sidebar {
    height: 560px;
  }

  .p2p-main {
    height: auto;
    overflow: visible;
  }

  .workspace-card {
    min-height: 460px;
  }

  .p2p-page.desktop-mode:not(.fullscreen-mode) .p2p-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .p2p-page.desktop-mode:not(.fullscreen-mode) .p2p-sidebar {
    height: 480px;
  }

  .p2p-page.desktop-mode:not(.fullscreen-mode) .workspace-card {
    height: auto;
  }

  .workspace-empty {
    min-height: 220px;
  }
  .settings-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .file-row {
    grid-template-columns: minmax(0, 1fr) 82px 74px;
  }

  .file-row .col-time {
    display: none;
  }

  .files-toolbar .search-input {
    flex: 1 1 100%;
  }

  .screen-viewer {
    min-height: 280px;
  }
}
</style>
