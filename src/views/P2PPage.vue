<script>
const QUALITY_PRESETS = {
  smooth: { width: 960, quality: 55, delay: 70 },
  balanced: { width: 1280, quality: 68, delay: 110 },
  sharp: { width: 1600, quality: 78, delay: 50 }
}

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
      activePeerId: '',
      activeTab: 'files',
      connectingId: '',
      actionError: '',
      actionMessage: '',
      manualAddress: '',
      manualConnecting: false,
      refreshing: false,
      copiedAddress: '',
      copiedTimer: null,
      // 文件访问
      filePath: '',
      fileParent: '',
      fileEntries: [],
      fileFilter: '',
      filesLoading: false,
      downloadingPath: '',
      downloadedPath: '',
      downloadProgress: null,
      // 远程桌面
      desktopQuality: 'balanced',
      desktopActive: false,
      frameUrl: '',
      frameWidth: 0,
      frameHeight: 0,
      frameError: '',
      frameFps: 0,
      frameCount: 0,
      pollStartedAt: 0,
      displayIndex: 0,
      displayCount: 1,
      displayInitialized: false,
      controlEnabled: false,
      viewerFocused: false,
      polling: false,
      pollTimer: null,
      fpsTimer: null,
      moveTimer: null,
      lastMoveAt: 0,
      pendingMove: null,
      lastSentPoint: null,
      pressedButton: null,
      lastRemotePoint: { x: 0, y: 0 }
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
    filteredEntries() {
      const keyword = this.fileFilter.trim().toLowerCase()
      if (!keyword) return this.fileEntries
      return this.fileEntries.filter((entry) => String(entry.name || '').toLowerCase().includes(keyword))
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
    }
  },
  mounted() {
    this.api = window.electronAPI || null
    this.refreshStatus()
    this.unsubscribeUpdated = this.api?.onP2PUpdated?.((snapshot) => {
      if (snapshot && snapshot.ok !== false) this.status = snapshot
    })
    this.unsubscribeProgress = this.api?.onP2PDownloadProgress?.((payload) => {
      if (!payload || payload.remotePath !== this.downloadingPath) return
      this.downloadProgress = payload
    })
    window.addEventListener('mouseup', this.onWindowMouseUp)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
  },
  beforeUnmount() {
    window.removeEventListener('mouseup', this.onWindowMouseUp)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    if (this.copiedTimer) {
      clearTimeout(this.copiedTimer)
      this.copiedTimer = null
    }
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
    async connectPeer(peer) {
      if (!this.api?.p2pConnect || this.connectingId) return false
      this.actionError = ''
      this.actionMessage = ''
      this.connectingId = peer.id
      try {
        const result = await this.api.p2pConnect(peer.id)
        if (result?.ok) {
          this.actionMessage = `已获得 ${peer.name} 的访问授权`
          await this.refreshStatus()
          return true
        }
        this.actionError = result?.error || '连接失败'
        return false
      } catch (error) {
        this.actionError = error?.message || '连接失败'
        return false
      } finally {
        this.connectingId = ''
      }
    },
    async openPeer(peer, tab) {
      const connected = this.isConnected(peer.id) || (await this.connectPeer(peer))
      if (!connected) return
      this.stopDesktop()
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
      if (this.pollTimer) {
        clearTimeout(this.pollTimer)
        this.pollTimer = null
      }
      if (this.fpsTimer) {
        clearInterval(this.fpsTimer)
        this.fpsTimer = null
      }
      if (this.moveTimer) {
        clearTimeout(this.moveTimer)
        this.moveTimer = null
      }
      this.polling = false
      this.pendingMove = null
    },
    clearFrame() {
      const old = this.frameUrl
      this.frameUrl = ''
      if (old) {
        setTimeout(() => {
          try {
            URL.revokeObjectURL(old)
          } catch {
            // 忽略释放失败
          }
        }, 600)
      }
    },
    renderFrame(jpeg) {
      const bytes = toBytes(jpeg)
      if (!bytes || !bytes.length) return false
      const blob = new Blob([bytes], { type: 'image/jpeg' })
      const url = URL.createObjectURL(blob)
      const old = this.frameUrl
      this.frameUrl = url
      if (old) {
        setTimeout(() => {
          try {
            URL.revokeObjectURL(old)
          } catch {
            // 忽略释放失败
          }
        }, 1500)
      }
      return true
    },
    stopDesktop() {
      this.desktopActive = false
      this.stopDesktopTimers()
      this.clearFrame()
      this.frameError = ''
      this.frameWidth = 0
      this.frameHeight = 0
      this.frameFps = 0
      this.frameCount = 0
      this.displayIndex = 0
      this.displayCount = 1
      this.displayInitialized = false
      this.controlEnabled = false
      this.pressedButton = null
      this.viewerFocused = false
      this.lastSentPoint = null
      this.lastRemotePoint = { x: 0, y: 0 }
    },
    startDesktop() {
      if (!this.activePeerId || !this.api?.p2pCaptureScreen) return
      if (!this.isConnected(this.activePeerId)) {
        this.frameError = '尚未获得对方访问授权，请重新连接'
        this.desktopActive = false
        return
      }
      this.stopDesktop()
      this.desktopActive = true
      this.frameError = ''
      this.frameCount = 0
      this.pollStartedAt = Date.now()
      this.fpsTimer = setInterval(() => {
        const elapsed = (Date.now() - this.pollStartedAt) / 1000
        if (elapsed < 0.8) return
        this.frameFps = Math.round((this.frameCount / elapsed) * 10) / 10
        this.frameCount = 0
        this.pollStartedAt = Date.now()
      }, 1000)
      this.pollScreen()
    },
    onVisibilityChange() {
      if (document.hidden || !this.desktopActive || this.polling) return
      if (this.pollTimer) {
        clearTimeout(this.pollTimer)
        this.pollTimer = null
      }
      this.pollScreen()
    },
    onDisplayChange() {
      if (!this.desktopActive) return
      this.displayInitialized = true
      this.frameError = ''
      this.clearFrame()
    },
    async pollScreen() {
      if (!this.desktopActive || !this.activePeerId || this.polling) return
      if (document.hidden) {
        this.pollTimer = setTimeout(() => this.pollScreen(), 600)
        return
      }
      this.polling = true
      let stopOnError = false
      const preset = QUALITY_PRESETS[this.desktopQuality] || QUALITY_PRESETS.balanced
      try {
        const params = { width: preset.width, quality: preset.quality }
        if (this.displayInitialized) params.display = this.displayIndex
        const result = await this.api.p2pCaptureScreen(this.activePeerId, params)
        if (!this.desktopActive) return
        if (result?.ok) {
          if (this.renderFrame(result.jpeg)) {
            this.frameWidth = Number(result.width) || 0
            this.frameHeight = Number(result.height) || 0
            this.frameError = ''
            this.frameCount += 1
            const count = Math.max(1, Number(result.displayCount) || 1)
            const index = Number(result.displayIndex) || 0
            this.displayCount = count
            if (!this.displayInitialized) {
              this.displayIndex = index
              this.displayInitialized = true
            } else if (this.displayIndex >= count) {
              this.displayIndex = Math.max(0, count - 1)
            }
          } else {
            this.frameError = '远程画面数据无效'
          }
        } else {
          const message = result?.error || '无法获取远程画面'
          this.frameError = message
          if (/授权|未授权|失效|不在线|离线|拒绝/.test(message)) stopOnError = true
        }
      } catch (error) {
        this.frameError = error?.message || '无法获取远程画面'
      } finally {
        this.polling = false
        if (!this.desktopActive) return
        if (stopOnError) {
          this.desktopActive = false
          this.stopDesktopTimers()
          this.controlEnabled = false
          this.clearFrame()
          return
        }
        this.pollTimer = setTimeout(() => this.pollScreen(), this.frameError ? 900 : preset.delay)
      }
    },
    toggleControl() {
      if (!this.desktopActive) return
      this.controlEnabled = !this.controlEnabled
      if (this.controlEnabled) {
        this.$nextTick(() => this.$refs.viewer?.focus?.())
      } else {
        this.pressedButton = null
      }
    },
    viewerPoint(event) {
      const image = this.$refs.screenImg
      if (!image) return null
      const rect = image.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      const x = (event.clientX - rect.left) / rect.width
      const y = (event.clientY - rect.top) / rect.height
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null
      return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) }
    },
    sendInput(payload) {
      if (!this.activePeerId || !this.api?.p2pRemoteInput) return
      this.api.p2pRemoteInput(this.activePeerId, { ...payload, displayIndex: this.displayIndex })
    },
    scheduleMove(point) {
      this.pendingMove = point
      this.lastRemotePoint = point
      if (this.moveTimer) return
      const wait = Math.max(0, 45 - (Date.now() - this.lastMoveAt))
      this.moveTimer = setTimeout(() => {
        this.moveTimer = null
        this.lastMoveAt = Date.now()
        if (!this.pendingMove || !this.controlEnabled || !this.desktopActive) return
        const target = this.pendingMove
        this.pendingMove = null
        if (
          this.lastSentPoint &&
          Math.abs(target.x - this.lastSentPoint.x) < 0.0012 &&
          Math.abs(target.y - this.lastSentPoint.y) < 0.0012
        ) {
          return
        }
        this.lastSentPoint = target
        this.sendInput({ type: 'mouseMove', x: target.x, y: target.y })
      }, wait)
    },
    onViewerMouseMove(event) {
      if (!this.controlEnabled || !this.desktopActive) return
      const point = this.viewerPoint(event)
      if (point) this.scheduleMove(point)
    },
    onViewerMouseDown(event) {
      if (!this.controlEnabled || !this.desktopActive) return
      const point = this.viewerPoint(event)
      if (!point) return
      event.preventDefault()
      this.$refs.viewer?.focus?.()
      this.pressedButton = event.button
      this.lastRemotePoint = point
      this.lastSentPoint = null
      this.sendInput({ type: 'mouseDown', button: event.button, x: point.x, y: point.y })
    },
    onWindowMouseUp(event) {
      if (this.pressedButton === null) return
      const button = this.pressedButton
      this.pressedButton = null
      if (!this.desktopActive || !this.controlEnabled) return
      const point = this.viewerPoint(event) || this.lastRemotePoint
      this.sendInput({ type: 'mouseUp', button, x: point.x, y: point.y })
    },
    onViewerWheel(event) {
      if (!this.controlEnabled || !this.desktopActive) return
      event.preventDefault()
      this.sendInput({ type: 'wheel', deltaY: event.deltaY })
    },
    onViewerKeyDown(event) {
      if (!this.controlEnabled || !this.desktopActive) return
      event.preventDefault()
      event.stopPropagation()
      if (['Control', 'Shift', 'Alt', 'Meta'].includes(event.key)) return
      this.sendInput({
        type: 'keydown',
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        metaKey: event.metaKey
      })
    }
  }
}
</script>

<template>
  <div class="page p2p-page">
    <div class="page-title">
      <div>
        <h2>P2P 远程</h2>
        <div class="desc">局域网设备发现、文件访问与远程桌面控制</div>
      </div>
      <div class="btn-group">
        <span class="badge" :class="status.httpPort ? 'success' : 'danger'">
          {{ status.httpPort ? '本机服务运行中' : '本机服务未启动' }}
        </span>
        <button class="btn" type="button" :disabled="refreshing" @click="refreshStatus">
          {{ refreshing ? '刷新中…' : '刷新状态' }}
        </button>
      </div>
    </div>

    <div v-if="actionError" class="notice error p2p-notice">
      <span class="p2p-notice-text">{{ actionError }}</span>
      <button class="p2p-notice-close" type="button" @click="actionError = ''">关闭</button>
    </div>
    <div v-if="actionMessage" class="notice p2p-notice">
      <span class="p2p-notice-text">{{ actionMessage }}</span>
      <button class="p2p-notice-close" type="button" @click="actionMessage = ''">关闭</button>
    </div>

    <div class="p2p-layout">
      <aside class="p2p-sidebar">
        <section class="card">
          <div class="card-header">
            <span class="card-title">发现的设备</span>
            <span class="badge">{{ (status.peers || []).length }}</span>
          </div>
          <div class="card-body p2p-card-body">
            <div v-if="!(status.peers || []).length" class="p2p-empty">
              <span>暂未发现其他 ToAS 设备</span>
              <span class="muted small">确认对方已打开 ToAS工具箱 并在同一网络，或使用下方手动连接</span>
            </div>
            <div v-else class="peer-list">
              <div
                v-for="peer in status.peers"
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

        <section class="card">
          <div class="card-header">
            <span class="card-title">本机信息</span>
            <span class="badge" :class="status.httpPort ? 'success' : 'danger'">{{ status.httpPort ? '运行中' : '未启动' }}</span>
          </div>
          <div class="card-body p2p-card-body">
            <div class="info-row">
              <span>设备名称</span>
              <strong class="truncate" :title="status.deviceName">{{ status.deviceName || '—' }}</strong>
            </div>
            <div class="info-row">
              <span>设备 ID</span>
              <strong class="mono">{{ shortId }}</strong>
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

        <section class="card">
          <div class="card-header">
            <span class="card-title">已授权访问本机的设备</span>
            <span class="badge">{{ (status.authorized || []).length }}</span>
          </div>
          <div class="card-body p2p-card-body">
            <div v-if="!(status.authorized || []).length" class="muted small authorized-empty">
              暂无设备获得本机授权，对方发起连接时需要在本机弹窗确认
            </div>
            <div v-else class="auth-list">
              <div v-for="item in status.authorized" :key="item.token" class="auth-row">
                <div class="auth-info">
                  <strong class="truncate">{{ item.peerName }}</strong>
                  <span class="muted small">{{ formatTime(item.grantedAt) }} 授权</span>
                </div>
                <button class="btn sm danger" type="button" @click="revokeIncoming(item)">解除授权</button>
              </div>
            </div>
          </div>
        </section>
      </aside>

      <main class="p2p-main">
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
                  <span v-if="frameWidth && frameHeight" class="badge">{{ frameWidth }} × {{ frameHeight }}</span>
                  <span v-if="desktopActive" class="badge success">{{ frameFps || 0 }} FPS</span>
                  <span v-if="frameError && frameUrl" class="badge danger">{{ frameError }}</span>
                  <span class="muted small">{{ controlEnabled ? '控制模式' : '仅查看' }}</span>
                </div>
                <div class="btn-group">
                  <label class="inline-select">
                    <span>画质</span>
                    <select v-model="desktopQuality" class="select sm-select">
                      <option value="smooth">流畅</option>
                      <option value="balanced">均衡</option>
                      <option value="sharp">高清</option>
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
                    :disabled="!desktopActive"
                    @click="toggleControl"
                  >
                    {{ controlEnabled ? '关闭控制' : '开启控制' }}
                  </button>
                </div>
              </div>

              <div
                ref="viewer"
                class="screen-viewer"
                :class="{ controlling: controlEnabled, focused: viewerFocused }"
                tabindex="0"
                @focus="viewerFocused = true"
                @blur="viewerFocused = false"
                @mousemove="onViewerMouseMove"
                @mousedown="onViewerMouseDown"
                @wheel="onViewerWheel"
                @keydown="onViewerKeyDown"
                @contextmenu.prevent
              >
                <template v-if="frameUrl">
                  <span class="viewer-badge" :class="{ live: controlEnabled }">{{ controlEnabled ? '控制中' : '仅查看' }}</span>
                  <img
                    ref="screenImg"
                    class="screen-image"
                    :src="frameUrl"
                    alt="远程桌面画面"
                    draggable="false"
                  />
                </template>
                <div v-else class="screen-placeholder">
                  <span v-if="frameError" class="screen-error">{{ frameError }}</span>
                  <span v-else-if="desktopActive" class="muted">正在获取远程桌面画面…</span>
                  <span v-else class="muted">远程桌面未连接</span>
                  <button v-if="!desktopActive" class="btn primary sm" type="button" @click="startDesktop">开始远程桌面</button>
                </div>
              </div>
              <div class="muted small desktop-tip">
                开启控制后点击画面即可操作远程鼠标与键盘；仅查看模式下不会发送任何输入。
              </div>
            </div>
          </div>
        </section>

        <section v-else class="card">
          <div class="empty workspace-empty">
            <span>请选择设备开始远程协助</span>
            <span class="muted small">在左侧选择设备并点击「文件访问」或「远程桌面」，对方确认授权后即可使用</span>
          </div>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
.p2p-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.p2p-notice {
  justify-content: space-between;
  gap: 10px;
}

.p2p-notice-text {
  flex: 1;
  min-width: 0;
  line-height: 1.5;
}

.p2p-notice-close {
  flex: none;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font-size: 12px;
  padding: 2px 4px;
  opacity: 0.75;
}

.p2p-notice-close:hover {
  opacity: 1;
}

.p2p-layout {
  display: grid;
  grid-template-columns: minmax(310px, 360px) minmax(0, 1fr);
  gap: 14px;
  align-items: start;
}

.p2p-sidebar {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.p2p-main {
  min-width: 0;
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
  gap: 10px;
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
  overflow: hidden;
  min-height: 540px;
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
}

.workspace-empty {
  min-height: 420px;
  gap: 8px;
}

/* ---------- 文件面板 ---------- */
.files-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.files-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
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

.files-toolbar .btn.sm {
  height: 30px;
}

.download-progress {
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  padding: 8px 10px;
  border: 1px solid rgba(22, 163, 74, 0.25);
  border-radius: var(--radius-sm);
  background: rgba(22, 163, 74, 0.06);
  color: var(--text-2);
  font-size: 12px;
}

.file-table {
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow: auto;
  max-height: 460px;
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
}

/* ---------- 远程桌面 ---------- */
.desktop-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.desktop-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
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
  min-height: 420px;
  max-height: 68vh;
  padding: 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: #111827;
  overflow: auto;
  outline: none;
}

.screen-viewer.controlling {
  cursor: crosshair;
}

.screen-viewer.focused {
  border-color: var(--primary);
  box-shadow: 0 0 0 2px rgba(47, 111, 237, 0.15);
}

.viewer-badge {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 2;
  padding: 2px 7px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.55);
  color: #d1d5db;
  font-size: 11px;
  pointer-events: none;
}

.viewer-badge.live {
  color: #86efac;
}

.screen-image {
  display: block;
  max-width: 100%;
  height: auto;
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

.desktop-tip {
  line-height: 1.5;
}

/* ---------- 响应式 ---------- */
@media (max-width: 1040px) {
  .p2p-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .workspace-card {
    min-height: 460px;
  }

  .workspace-empty {
    min-height: 220px;
  }
}

@media (max-width: 720px) {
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
