<script>
import { serverSession, setServerConnected } from '../utils/serverSession'
import { showDialog } from '../utils/dialog'
import CommandField from '../components/CommandField.vue'
import { applyCompletionLine, completionBadge, prefetchSshCompletion, requestSshCompletion } from '../utils/sshCompletion'

function emptyServer() {
  return {
    id: '',
    name: '',
    host: '',
    port: 22,
    username: 'root',
    password: '',
    authType: 'password',
    privateKey: '',
    passphrase: '',
    keepAlive: true,
    forwards: []
  }
}

function makeTabId() {
  return `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export default {
  name: 'ServerPage',
  components: { CommandField },
  data() {
    return {
      servers: [],
      defaultId: '',
      activeServerId: '',
      tabs: [],
      activeTabId: '',
      monitorList: [],
      monitorTimer: null,
      monitorRefreshing: false,
      monitorUpdatedAt: 0,
      snippets: [],
      snippetNameInput: '',
      serverFilter: '',
      snippetFilter: '',
      terminalSearchOpen: false,
      terminalSearch: '',
      historyOpen: false,
      historyList: [],
      historyFilter: '',
      historyLoading: false,
      completionOpen: false,
      completionItems: [],
      completionIndex: 0,
      completionBase: '',
      completionStart: 0,
      completionEnd: 0,
      completionPrefetchTimer: null,
      formOpen: false,
      editing: false,
      form: emptyServer(),
      formError: '',
      pendingDisconnect: false,
      copiedKey: '',
      copiedTimer: null,
      batchOpen: false,
      batchIds: [],
      batchCommand: '',
      batchRunning: false,
      batchResults: [],
      batchError: '',
      sftpOpen: false,
      sftpRequestSeq: 0,
      sftpPath: '',
      sftpEntries: [],
      sftpLoading: false,
      sftpBusy: false,
      sftpMessage: '',
      sftpIsError: false,
      sftpNewDir: '',
      sftpFilter: '',
      sftpSortBy: 'name',
      sftpSortAsc: true,
      terminalDragSelecting: false,
      terminalCopied: false,
      terminalCopiedTimer: null,
      multiOpen: false,
      multiCommand: '',
      multiDelay: 500,
      multiError: ''
    }
  },
  computed: {
    activeTab() {
      return this.tabs.find((tab) => tab.id === this.activeTabId) || null
    },
    activeServerHasTab() {
      return Boolean(this.activeServer && this.findTabForServer(this.activeServer.id))
    },
    activeServer() {
      return this.servers.find((item) => item.id === this.activeServerId) || null
    },
    defaultServer() {
      return this.servers.find((item) => item.id === this.defaultId) || null
    },
    connected() {
      return this.tabs.some((tab) => tab.connected)
    },
    monitorCards() {
      const map = {}
      for (const item of this.monitorList) map[item.id] = item
      return this.servers.map((server) => ({
        ...server,
        monitor: map[server.id] || null
      }))
    },
    filteredServers() {
      const tokens = String(this.serverFilter || '').toLowerCase().split(/\s+/).filter(Boolean)
      if (!tokens.length) return this.servers
      return this.servers.filter((server) => {
        const text = [server.name, server.host, server.username, server.port, server.authType === 'key' ? '密钥' : '密码']
          .join(' ')
          .toLowerCase()
        return tokens.every((token) => text.includes(token))
      })
    },
    filteredSnippets() {
      const tokens = String(this.snippetFilter || '').toLowerCase().split(/\s+/).filter(Boolean)
      if (!tokens.length) return this.snippets
      return this.snippets.filter((snippet) => {
        const text = `${snippet.name || ''} ${snippet.command || ''}`.toLowerCase()
        return tokens.every((token) => text.includes(token))
      })
    },
    activeForwards() {
      return this.activeTab?.forwards || []
    },
    monitorOnlineCount() {
      return this.monitorCards.filter((item) => item.monitor?.online).length
    },
    monitorUpdatedText() {
      if (!this.monitorUpdatedAt) return ''
      const date = new Date(this.monitorUpdatedAt)
      const p = (value) => String(value).padStart(2, '0')
      return `${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`
    },
    terminalSearchKeyword() {
      return String(this.terminalSearch || '').trim()
    },
    terminalSearchActive() {
      return Boolean(this.terminalSearchKeyword)
    },
    terminalSearchResult() {
      const keyword = this.terminalSearchKeyword.toLowerCase()
      if (!keyword) return { lines: [], count: 0, truncated: false }
      const text = this.activeTab?.terminalText || ''
      const matched = text.split('\n').filter((line) => line.toLowerCase().includes(keyword))
      const limited = matched.slice(-300)
      return {
        lines: limited.map((line) => this.highlightLine(line, keyword)),
        count: matched.length,
        truncated: matched.length > limited.length
      }
    },
    filteredSftpEntries() {
      const keyword = String(this.sftpFilter || '').trim().toLowerCase()
      const list = this.sftpEntries.filter((entry) => !keyword || String(entry.name || '').toLowerCase().includes(keyword))
      const direction = this.sftpSortAsc ? 1 : -1
      const key = this.sftpSortBy
      return list.slice().sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
        if (key === 'size') return ((Number(a.size) || 0) - (Number(b.size) || 0)) * direction
        if (key === 'time') return ((Number(a.mtime) || 0) - (Number(b.mtime) || 0)) * direction
        return String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN', { numeric: true }) * direction
      })
    },
    filteredHistory() {
      const keyword = String(this.historyFilter || '').trim().toLowerCase()
      const list = Array.isArray(this.historyList) ? this.historyList : []
      if (!keyword) return list
      return list.filter((line) => String(line).toLowerCase().includes(keyword))
    }
  },
  watch: {
    'activeTab.terminalText'() {
      this.scrollTerminal()
    },
    activeTabId() {
      this.closeCompletion()
      this.scrollTerminal()
    }
  },
  async mounted() {
    this.api = window.electronAPI
    this.stopSshOutput = this.api?.onSshOutput?.((payload) => {
      if (!payload || typeof payload !== 'object') return
      const tab = this.tabs.find((item) => item.id === payload.sessionId)
      if (tab) this.appendTerminal(tab, payload.data)
    })
    this.stopSshClosed = this.api?.onSshClosed?.((payload) => {
      const sessionId = payload && typeof payload === 'object' ? payload.sessionId : ''
      const tab = this.tabs.find((item) => item.id === sessionId)
      if (!tab) return
      const wasActive = tab.connected || tab.connecting
      tab.connected = false
      tab.connecting = false
      if (this.activeTabId === tab.id && this.sftpOpen) this.closeSftp()
      if (wasActive) this.appendTerminal(tab, '\n[连接已关闭]\n')
      this.syncConnected()
    })
    window.addEventListener('mouseup', this.onWindowMouseUp)

    await this.loadServers()
    await this.loadSnippets()
    await this.loadMonitor()
    this.monitorTimer = setInterval(() => this.loadMonitor(), 5000)

    const settings = await this.api?.getSettings?.()
    const target = this.defaultServer || this.servers.find((item) => item.host)
    if (target) this.activeServerId = target.id
    if (settings?.autoConnectServer !== false && target?.host) {
      await this.connectServer(target)
      // 自动连接过程中已离开页面
      if (this.pendingDisconnect) {
        for (const tab of this.tabs) {
          await this.api?.sshDisconnect?.(tab.id)
        }
        setServerConnected(false)
      }
    }
  },
  beforeUnmount() {
    this.stopSshOutput?.()
    this.stopSshClosed?.()
    window.removeEventListener('mouseup', this.onWindowMouseUp)
    clearInterval(this.monitorTimer)
    clearTimeout(this.copiedTimer)
    clearTimeout(this.terminalCopiedTimer)
    if (this.completionPrefetchTimer) {
      clearTimeout(this.completionPrefetchTimer)
      this.completionPrefetchTimer = null
    }
    // 离开服务器页面时释放所有标签会话，避免主进程残留连接占用端口转发
    for (const tab of this.tabs) {
      if (tab.connected || tab.connecting) this.api?.sshDisconnect?.(tab.id)
    }
    setServerConnected(false)
    if (this.tabs.some((tab) => tab.connecting)) this.pendingDisconnect = true
  },
  methods: {
    async loadServers() {
      const state = await this.api?.getServerConfig?.()
      this.servers = Array.isArray(state?.servers) ? state.servers : []
      this.defaultId = state?.defaultId || ''
      if (!this.servers.some((item) => item.id === this.activeServerId)) {
        this.activeServerId = this.defaultId || this.servers[0]?.id || ''
      }
    },
    async loadSnippets() {
      const list = await this.api?.getSnippets?.()
      this.snippets = Array.isArray(list) ? list : []
    },
    async loadMonitor() {
      const list = await this.api?.getServerMonitor?.()
      if (Array.isArray(list)) {
        this.monitorList = list
        this.monitorUpdatedAt = Date.now()
      }
    },
    async refreshMonitor() {
      if (this.monitorRefreshing) return
      this.monitorRefreshing = true
      try {
        const list = await this.api?.refreshServerMonitor?.()
        if (Array.isArray(list)) {
          this.monitorList = list
          this.monitorUpdatedAt = Date.now()
        }
      } finally {
        this.monitorRefreshing = false
      }
    },
    highlightLine(line, keyword) {
      const source = String(line || '')
      if (!keyword) return [{ text: source, hit: false }]
      const lower = source.toLowerCase()
      const needle = String(keyword).toLowerCase()
      const parts = []
      let start = 0
      let index = lower.indexOf(needle, start)
      while (index !== -1) {
        if (index > start) parts.push({ text: source.slice(start, index), hit: false })
        parts.push({ text: source.slice(index, index + needle.length), hit: true })
        start = index + needle.length
        index = lower.indexOf(needle, start)
      }
      if (start < source.length) parts.push({ text: source.slice(start), hit: false })
      return parts
    },
    toggleTerminalSearch() {
      this.terminalSearchOpen = !this.terminalSearchOpen
      if (this.terminalSearchOpen) {
        this.$nextTick(() => this.$refs.terminalSearchInput?.focus?.())
      }
    },
    closeTerminalSearch() {
      this.terminalSearchOpen = false
      this.terminalSearch = ''
    },
    async openHistory() {
      this.historyOpen = true
      this.historyFilter = ''
      this.historyLoading = true
      try {
        const list = await this.loadCommandHistory()
        this.historyList = list
      } finally {
        this.historyLoading = false
      }
      this.$nextTick(() => this.$refs.historySearch?.focus?.())
    },
    closeHistory() {
      this.historyOpen = false
    },
    useHistory(command, run = false) {
      const tab = this.activeTab
      if (!tab || !command) return
      this.historyOpen = false
      this.closeCompletion()
      if (!run) {
        tab.command = command
        this.focusCommand(command.length)
        return
      }
      if (!tab.connected) {
        tab.command = command
        this.appendTerminal(tab, '[尚未连接服务器]\n')
        return
      }
      this.execHistoryCommand(tab, command)
    },
    async execHistoryCommand(tab, command) {
      const result = await this.api?.sshExec?.(tab.id, command)
      if (!result?.ok) {
        this.appendTerminal(tab, `[发送失败] ${result?.error || '未知错误'}\n`)
        return
      }
      await this.api?.addCommandHistory?.(command)
    },
    syncConnected() {
      const hasConnected = this.tabs.some((tab) => tab.connected || tab.connecting)
      setServerConnected(hasConnected)
    },
    scrollTerminal() {
      this.$nextTick(() => {
        const el = this.$refs.terminal
        if (el) el.scrollTop = el.scrollHeight
      })
    },
    appendTerminal(tab, text) {
      if (!tab) return
      const value = String(text || '').replace(/\r\n/g, '\n')
      if (!value) return
      let next = tab.terminalText
      const segments = value.split('\r')
      for (let i = 0; i < segments.length; i += 1) {
        if (i > 0) {
          // 回车符回到当前行开头，进度条刷新时覆盖当前行而不是不断换行
          const lastNewLine = next.lastIndexOf('\n')
          next = lastNewLine >= 0 ? next.slice(0, lastNewLine + 1) : ''
        }
        next += segments[i]
      }
      tab.terminalText = next.length > 200000 ? next.slice(-160000) : next
    },
    async copyText(text, key) {
      if (!text) return
      try {
        await navigator.clipboard.writeText(text)
      } catch {
        const textarea = document.createElement('textarea')
        textarea.value = text
        document.body.appendChild(textarea)
        textarea.select()
        document.execCommand('copy')
        document.body.removeChild(textarea)
      }
      this.copiedKey = key
      clearTimeout(this.copiedTimer)
      this.copiedTimer = setTimeout(() => {
        this.copiedKey = ''
      }, 1200)
    },
    clearTerminal() {
      if (this.activeTab) this.activeTab.terminalText = ''
    },
    onTerminalMouseDown(event) {
      if (event.button !== 0) return
      this.terminalDragSelecting = true
    },
    onWindowMouseUp(event) {
      if (!this.terminalDragSelecting) return
      this.terminalDragSelecting = false
      if (event.button !== 0) return
      this.copyTerminalSelection()
    },
    async copyTerminalSelection() {
      const terminal = this.$refs.terminal
      if (!terminal) return
      const pre = terminal.querySelector('.terminal-text')
      if (!pre) return
      const selection = window.getSelection()
      if (!selection || selection.isCollapsed || !selection.rangeCount) return
      const range = selection.getRangeAt(0)
      if (!pre.contains(range.startContainer) || !pre.contains(range.endContainer)) return
      const text = selection.toString()
      if (!text || !text.trim()) return
      await this.copyText(text, 'selection')
      this.terminalCopied = true
      clearTimeout(this.terminalCopiedTimer)
      this.terminalCopiedTimer = setTimeout(() => {
        this.terminalCopied = false
      }, 1600)
    },
    selectServer(server) {
      this.activeServerId = server.id
      const existing = this.tabs.find((tab) => tab.serverId === server.id)
      if (existing) this.activateTab(existing)
    },
    findTabForServer(serverId) {
      return this.tabs.find((tab) => tab.serverId === serverId) || null
    },
    createTab(server) {
      if (this.sftpOpen) this.closeSftp()
      const tab = {
        id: makeTabId(),
        serverId: server.id || '',
        name: server.name || server.host,
        host: server.host,
        port: Number(server.port) || 22,
        connected: false,
        connecting: false,
        terminalText: '',
        command: '',
        historyIndex: -1,
        forwards: []
      }
      this.tabs.push(tab)
      this.activeTabId = tab.id
      // 返回数组中的响应式代理，确保后续修改 connection 状态能触发界面更新
      return this.tabs[this.tabs.length - 1]
    },
    async connectServer(server) {
      if (!server?.host) {
        const tab = this.activeTab || this.createTab({ name: '未选择服务器', host: '' })
        this.activeTabId = tab.id
        this.appendTerminal(tab, '[请先新建并选择服务器]\n')
        return
      }
      // 同一台服务器只保留一个标签，避免重复连接导致旧会话被断开
      let tab = this.findTabForServer(server.id)
      if (!tab) {
        tab = this.createTab(server)
      } else {
        this.activateTab(tab)
      }
      if (tab.connected || tab.connecting) return
      tab.connecting = true
      tab.name = server.name || server.host
      tab.host = server.host
      tab.port = Number(server.port) || 22
      this.appendTerminal(tab, `[正在连接 ${server.host}:${server.port || 22}…]\n`)
      this.syncConnected()
      const result = await this.api?.sshConnect?.({
        sessionId: tab.id,
        id: server.id,
        name: server.name,
        host: server.host,
        port: Number(server.port) || 22,
        username: server.username || 'root',
        password: server.password || '',
        authType: server.authType || 'password',
        privateKey: server.privateKey || '',
        passphrase: server.passphrase || '',
        keepAlive: server.keepAlive !== false,
        forwards: (server.forwards || []).map((item) => ({
          localPort: Number(item.localPort) || 0,
          remoteHost: String(item.remoteHost || '127.0.0.1'),
          remotePort: Number(item.remotePort) || 0
        }))
      })
      tab.connecting = false
      if (result?.ok) {
        tab.connected = true
        tab.forwards = Array.isArray(result.forwards) ? result.forwards : []
        this.appendTerminal(tab, '[连接成功]\n')
      } else {
        tab.connected = false
        this.appendTerminal(tab, `[连接失败] ${result?.error || '未知错误'}\n`)
      }
      this.syncConnected()
    },
    async disconnectTab(tab) {
      if (!tab) return
      if (this.activeTabId === tab.id && this.sftpOpen) this.closeSftp()
      await this.api?.sshDisconnect?.(tab.id)
      const wasActive = tab.connected
      tab.connected = false
      tab.connecting = false
      tab.forwards = []
      if (wasActive) this.appendTerminal(tab, '\n[已断开连接]\n')
      this.syncConnected()
    },
    async closeTab(tab) {
      if (this.activeTabId === tab.id && this.sftpOpen) this.closeSftp()
      if (tab.connected || tab.connecting) {
        await this.api?.sshDisconnect?.(tab.id)
      }
      this.tabs = this.tabs.filter((item) => item.id !== tab.id)
      if (this.activeTabId === tab.id) {
        this.activeTabId = this.tabs[this.tabs.length - 1]?.id || ''
      }
      this.syncConnected()
    },
    async sendCommand() {
      const tab = this.activeTab
      if (!tab) return
      const command = tab.command
      if (!command.trim()) return
      if (!tab.connected) {
        this.appendTerminal(tab, '[尚未连接服务器]\n')
        return
      }
      this.closeCompletion()
      const result = await this.api?.sshExec?.(tab.id, command)
      if (!result?.ok) {
        this.appendTerminal(tab, `[发送失败] ${result?.error || '未知错误'}\n`)
        return
      }
      tab.command = ''
      tab.historyIndex = -1
    },
    async sendSnippet(snippet, run = true) {
      const tab = this.activeTab
      if (!tab) return
      if (run) {
        if (!tab.connected) {
          tab.command = snippet.command
          return
        }
        const result = await this.api?.sshExec?.(tab.id, snippet.command)
        if (!result?.ok) this.appendTerminal(tab, `[发送失败] ${result?.error || '未知错误'}\n`)
      } else {
        tab.command = snippet.command
      }
    },
    async addSnippet() {
      const tab = this.activeTab
      const command = String(tab?.command || '').trim()
      if (!command) {
        this.snippetNameInput = ''
        return
      }
      const name = (this.snippetNameInput || '').trim() || command.slice(0, 24)
      const next = [
        ...this.snippets.map((item) => ({ id: item.id, name: item.name, command: item.command })),
        { id: `snip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name, command }
      ]
      const result = await this.api?.saveSnippets?.(next)
      if (result?.ok) this.snippets = result.snippets || next
      this.snippetNameInput = ''
    },
    async addSnippetFromHistory(text) {
      if (!text) return
      const next = [
        ...this.snippets.map((item) => ({ id: item.id, name: item.name, command: item.command })),
        { id: `snip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name: String(text).slice(0, 24), command: String(text) }
      ]
      const result = await this.api?.saveSnippets?.(next)
      if (result?.ok) this.snippets = result.snippets || next
    },
    async removeSnippet(snippet) {
      const next = this.snippets
        .filter((item) => item.id !== snippet.id)
        .map((item) => ({ id: item.id, name: item.name, command: item.command }))
      const result = await this.api?.saveSnippets?.(next)
      if (result?.ok) this.snippets = result.snippets || next
    },
    async loadCommandHistory() {
      const list = await this.api?.getCommandHistory?.()
      return Array.isArray(list) ? list : []
    },
    closeCompletion() {
      this.completionOpen = false
      this.completionItems = []
      this.completionIndex = 0
      this.completionBase = ''
      this.completionStart = 0
      this.completionEnd = 0
      if (this.completionPrefetchTimer) {
        clearTimeout(this.completionPrefetchTimer)
        this.completionPrefetchTimer = null
      }
    },
    focusCommand(position) {
      this.$nextTick(() => {
        this.$refs.commandInput?.focusAt?.(position)
      })
    },
    onCommandInput() {
      if (this.completionOpen) this.closeCompletion()
      this.scheduleCompletionPrefetch()
    },
    scheduleCompletionPrefetch() {
      if (this.completionPrefetchTimer) {
        clearTimeout(this.completionPrefetchTimer)
        this.completionPrefetchTimer = null
      }
      const tab = this.activeTab
      if (!tab?.connected || !String(tab.command || '').trim()) return
      this.completionPrefetchTimer = setTimeout(() => {
        this.completionPrefetchTimer = null
        const current = this.tabs.find((item) => item.id === tab.id)
        if (!current?.connected) return
        prefetchSshCompletion(this.api, tab.id, current.command || '')
      }, 60)
    },
    onCompletionMouseDown(event) {
      event.preventDefault()
    },
    applyCompletion(index, closeAfter = false) {
      const tab = this.activeTab
      const item = this.completionItems[index]
      if (!tab || !item) return
      const next = applyCompletionLine(this.completionBase, this.completionStart, this.completionEnd, item)
      if (!next) return
      tab.command = next.value
      this.completionIndex = index
      if (closeAfter) this.closeCompletion()
      this.focusCommand(next.cursor)
    },
    chooseCompletion(index) {
      this.applyCompletion(index, true)
    },
    async requestCompletion() {
      const tab = this.activeTab
      if (!tab?.connected) return
      if (this.completionOpen && this.completionItems.length) {
        this.applyCompletion((this.completionIndex + 1) % this.completionItems.length)
        return
      }
      const line = String(tab.command || '')
      const result = await requestSshCompletion(this.api, tab.id, line)
      const tabNow = this.tabs.find((item) => item.id === tab.id)
      if (!tabNow || tabNow.command !== line) return
      const candidates = Array.isArray(result?.candidates) ? result.candidates : []
      if (!result?.ok || !candidates.length) {
        this.closeCompletion()
        return
      }
      if (candidates.length === 1) {
        const applied = applyCompletionLine(line, result.start, result.end, candidates[0])
        if (applied) {
          tabNow.command = applied.value
          this.focusCommand(applied.cursor)
        }
        this.closeCompletion()
        return
      }
      let base = line
      let start = result.start
      let end = result.end
      const token = String(result.token || '')
      if (result.common && result.common.length > token.length) {
        base = `${line.slice(0, start)}${result.common}${line.slice(end)}`
        end = start + result.common.length
        tabNow.command = base
        this.focusCommand(end)
      }
      this.completionItems = candidates
      this.completionIndex = 0
      this.completionBase = base
      this.completionStart = start
      this.completionEnd = end
      this.completionOpen = true
      this.$nextTick(() => {
        const el = this.$refs.completionList?.querySelector('.completion-item.active')
        el?.scrollIntoView({ block: 'nearest' })
      })
    },
    moveCompletion(step) {
      const total = this.completionItems.length
      if (!total) return
      this.completionIndex = (this.completionIndex + step + total) % total
      this.$nextTick(() => {
        const el = this.$refs.completionList?.querySelector('.completion-item.active')
        el?.scrollIntoView({ block: 'nearest' })
      })
    },
    async onCommandKeydown(event) {
      const tab = this.activeTab
      if (!tab) return
      if (this.completionOpen) {
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          this.moveCompletion(1)
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          this.moveCompletion(-1)
          return
        }
        if (event.key === 'Escape') {
          event.preventDefault()
          this.closeCompletion()
          return
        }
        if (event.key === 'Tab') {
          event.preventDefault()
          await this.requestCompletion()
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          this.applyCompletion(this.completionIndex, true)
          return
        }
      }
      if (event.key === 'Enter') {
        event.preventDefault()
        this.closeCompletion()
        const command = tab.command
        await this.sendCommand()
        if (command.trim()) await this.api?.addCommandHistory?.(command)
        tab.historySource = await this.loadCommandHistory()
        return
      }
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault()
        if (!Array.isArray(tab.historySource)) tab.historySource = await this.loadCommandHistory()
        const list = tab.historySource
        if (!list.length) return
        if (event.key === 'ArrowUp') {
          if (tab.historyIndex === -1) tab.historyIndex = list.length
          tab.historyIndex = Math.max(0, tab.historyIndex - 1)
          tab.command = list[tab.historyIndex]
        } else {
          if (tab.historyIndex === -1) return
          tab.historyIndex += 1
          if (tab.historyIndex >= list.length) {
            tab.historyIndex = -1
            tab.command = ''
          } else {
            tab.command = list[tab.historyIndex]
          }
        }
        return
      }
      if (event.key === 'Tab') {
        event.preventDefault()
        await this.requestCompletion()
        return
      }
      if (event.ctrlKey) {
        const key = event.key.toLowerCase()
        const selection = window.getSelection()?.toString()
        if (key === 'c' && selection) return
        const controlMap = {
          a: '\x01',
          c: '\x03',
          d: '\x04',
          l: '\x0c',
          u: '\x15',
          w: '\x17',
          z: '\x1a'
        }
        if (controlMap[key]) {
          event.preventDefault()
          this.closeCompletion()
          this.api?.sshInput?.(tab.id, controlMap[key])
        }
      }
    },
    completionBadge(item) {
      return completionBadge(item)
    },
    formatMonitorUptime(seconds) {
      const value = Number(seconds)
      if (!Number.isFinite(value) || value <= 0) return '—'
      const days = Math.floor(value / 86400)
      const hours = Math.floor((value % 86400) / 3600)
      const minutes = Math.floor((value % 3600) / 60)
      if (days > 0) return `${days}天 ${hours}时`
      if (hours > 0) return `${hours}时 ${minutes}分`
      return `${minutes}分`
    },
    // ---------- 服务器表单 ----------
    startCreate() {
      this.editing = false
      this.form = emptyServer()
      this.formError = ''
      this.formOpen = true
    },
    startEdit(server) {
      this.editing = true
      this.form = { ...emptyServer(), ...server, forwards: (server.forwards || []).map((item) => ({ ...item })) }
      this.formError = ''
      this.formOpen = true
    },
    closeForm() {
      this.formOpen = false
    },
    addForwardRule() {
      if (!Array.isArray(this.form.forwards)) this.form.forwards = []
      this.form.forwards.push({ localPort: 8080, remoteHost: '127.0.0.1', remotePort: 80 })
    },
    removeForwardRule(index) {
      this.form.forwards.splice(index, 1)
    },
    async pickKeyFile() {
      const result = await this.api?.sshPickKeyFile?.()
      if (result?.ok) {
        this.form.privateKey = result.content || ''
        if (!this.form.name && result.path) {
          // 仅填充私钥内容
        }
      } else if (result?.error) {
        this.formError = result.error
      }
    },
    async saveForm() {
      if (!this.form.name.trim()) {
        this.formError = '请填写服务器名称'
        return
      }
      if (!this.form.host.trim()) {
        this.formError = '请填写服务器地址'
        return
      }
      if (this.form.authType === 'key' && !String(this.form.privateKey || '').trim()) {
        this.formError = '请填写或选择私钥内容'
        return
      }
      const forwards = (this.form.forwards || [])
        .map((item) => ({
          localPort: Number(item.localPort) || 0,
          remoteHost: String(item.remoteHost || '127.0.0.1').trim() || '127.0.0.1',
          remotePort: Number(item.remotePort) || 0
        }))
        .filter((item) => item.localPort >= 1 && item.localPort <= 65535 && item.remotePort >= 1 && item.remotePort <= 65535)
      const result = await this.api?.saveServerConfig?.({
        ...this.form,
        name: this.form.name.trim(),
        host: this.form.host.trim(),
        port: Number(this.form.port) || 22,
        forwards
      })
      if (!result?.ok) {
        this.formError = result?.error || '保存失败'
        return
      }
      this.formOpen = false
      await this.loadServers()
      if (result.savedId) {
        this.activeServerId = result.savedId
        const saved = this.servers.find((item) => item.id === result.savedId)
        const tab = this.findTabForServer(result.savedId)
        if (saved && tab) tab.name = saved.name
      }
    },
    async removeServer(server) {
      const confirmed = await showDialog({
        title: '删除服务器',
        message: `确定删除「${server.name}」吗？`,
        confirmText: '删除'
      })
      if (!confirmed) return
      const tab = this.findTabForServer(server.id)
      if (tab) await this.closeTab(tab)
      await this.api?.deleteServerConfig?.(server.id)
      await this.loadServers()
    },
    async makeDefault(server) {
      await this.api?.setDefaultServer?.(server.id)
      await this.loadServers()
    },
    // ---------- 批量执行 ----------
    openBatch() {
      this.batchError = ''
      this.batchResults = []
      this.batchCommand = this.activeTab?.command || ''
      this.batchIds = this.servers.map((server) => server.id)
      this.batchOpen = true
    },
    closeBatch() {
      this.batchOpen = false
    },
    // ---------- 执行多行命令 ----------
    openMultiCommand() {
      const tab = this.activeTab
      if (!tab?.connected) return
      this.multiError = ''
      this.multiOpen = true
      this.$nextTick(() => this.$refs.multiTextarea?.focus?.())
    },
    closeMultiCommand() {
      this.multiOpen = false
    },
    async runMultiCommands() {
      const tab = this.activeTab
      if (!tab || !tab.connected) {
        this.multiError = '当前标签尚未连接服务器'
        return
      }
      const commands = String(this.multiCommand || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
      if (!commands.length) {
        this.multiError = '请输入至少一条命令'
        return
      }
      const rawDelay = Number(this.multiDelay)
      const delay = Number.isFinite(rawDelay) ? Math.min(60000, Math.max(0, Math.round(rawDelay))) : 0
      this.multiDelay = delay
      this.multiError = ''
      this.multiOpen = false
      for (let i = 0; i < commands.length; i += 1) {
        const currentTab = this.tabs.find((item) => item.id === tab.id)
        if (!currentTab?.connected) {
          this.appendTerminal(currentTab || tab, '[多行命令已停止：连接已断开]\n')
          break
        }
        const result = await this.api?.sshExec?.(tab.id, commands[i])
        if (!result?.ok) {
          this.appendTerminal(currentTab, `[发送失败] ${result?.error || '未知错误'}\n`)
          break
        }
        if (i < commands.length - 1 && delay > 0) {
          await new Promise((resolve) => setTimeout(resolve, delay))
        }
      }
    },
    toggleBatchId(id) {
      if (this.batchIds.includes(id)) this.batchIds = this.batchIds.filter((item) => item !== id)
      else this.batchIds = [...this.batchIds, id]
    },
    async runBatch() {
      if (this.batchRunning) return
      if (!this.batchCommand.trim()) {
        this.batchError = '请输入要执行的命令'
        return
      }
      if (!this.batchIds.length) {
        this.batchError = '请选择至少一台服务器'
        return
      }
      this.batchError = ''
      this.batchRunning = true
      const result = await this.api?.sshBatchExec?.({
        serverIds: [...this.batchIds],
        command: this.batchCommand
      })
      this.batchRunning = false
      if (!result?.ok) {
        this.batchError = result?.error || '批量执行失败'
        return
      }
      this.batchResults = Array.isArray(result.results) ? result.results : []
    },
    // ---------- SFTP 文件管理 ----------
    closeSftp() {
      this.sftpRequestSeq += 1
      this.sftpOpen = false
      this.sftpLoading = false
      this.sftpBusy = false
    },
    activateTab(tab) {
      if (!tab || this.activeTabId === tab.id) return
      // 切换标签时关闭上一个会话的文件面板，避免显示另一台服务器的目录
      if (this.sftpOpen) this.closeSftp()
      this.activeTabId = tab.id
    },
    async openSftp() {
      const tab = this.activeTab
      if (!tab?.connected) return
      this.sftpOpen = true
      this.sftpPath = ''
      this.sftpEntries = []
      this.sftpMessage = ''
      this.sftpIsError = false
      this.sftpNewDir = ''
      this.sftpFilter = ''
      await this.loadSftp('')
    },
    async loadSftp(target = this.sftpPath) {
      if (!this.sftpOpen) return false
      const tab = this.activeTab
      if (!tab?.connected) {
        this.sftpMessage = '尚未连接服务器'
        this.sftpIsError = true
        return false
      }
      const requestId = ++this.sftpRequestSeq
      this.sftpLoading = true
      this.sftpMessage = ''
      const result = await this.api?.sftpList?.(tab.id, target)
      if (requestId !== this.sftpRequestSeq) return false
      this.sftpLoading = false
      if (result?.ok) {
        this.sftpIsError = false
        this.sftpPath = result.path
        this.sftpEntries = Array.isArray(result.entries) ? result.entries : []
        return true
      }
      this.sftpMessage = result?.error || '读取远端目录失败'
      this.sftpIsError = true
      return false
    },
    sftpParentPath() {
      const current = this.sftpPath || '/'
      if (current === '/' || !current) return '/'
      const index = current.lastIndexOf('/')
      return index <= 0 ? '/' : current.slice(0, index)
    },
    sftpGoParent() {
      this.loadSftp(this.sftpParentPath())
    },
    sftpToggleSort(key) {
      if (this.sftpSortBy === key) {
        this.sftpSortAsc = !this.sftpSortAsc
        return
      }
      this.sftpSortBy = key
      this.sftpSortAsc = key === 'name'
    },
    sftpEnter(entry) {
      if (entry?.isDir) this.loadSftp(entry.path)
    },
    formatSftpSize(bytes) {
      const value = Number(bytes) || 0
      if (value < 1024) return `${value} B`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
      if (value < 1024 * 1024 * 1024) return `${(value / 1024 / 1024).toFixed(2)} MB`
      return `${(value / 1024 / 1024 / 1024).toFixed(2)} GB`
    },
    formatSftpTime(stamp) {
      if (!stamp) return '—'
      const date = new Date(stamp)
      if (Number.isNaN(date.getTime())) return '—'
      const p = (value) => String(value).padStart(2, '0')
      return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`
    },
    async sftpUpload() {
      const tab = this.activeTab
      if (!tab?.connected || this.sftpBusy) return
      const dir = this.sftpPath || '.'
      this.sftpBusy = true
      const result = await this.api?.sftpUpload?.(tab.id, dir)
      this.sftpBusy = false
      if (!result || result.canceled) return
      if (this.activeTabId !== tab.id || !this.sftpOpen) return
      const message = result.ok
        ? `已上传 ${result.uploaded?.length || 0} 个文件`
        : `上传完成，失败 ${result.failed?.length || 0} 个：${result.failed?.[0]?.error || result.error || ''}`
      const loaded = await this.loadSftp(dir)
      if (!loaded || !this.sftpOpen) return
      this.sftpIsError = !result.ok
      this.sftpMessage = message
    },
    async sftpDownload(entry) {
      const tab = this.activeTab
      if (!tab?.connected || entry?.isDir || this.sftpBusy) return
      this.sftpBusy = true
      const result = await this.api?.sftpDownload?.(tab.id, entry.path)
      this.sftpBusy = false
      if (!result || result.canceled) return
      if (this.activeTabId !== tab.id || !this.sftpOpen) return
      this.sftpIsError = !result.ok
      this.sftpMessage = result.ok ? `已下载到 ${result.path}` : result.error || '下载失败'
    },
    async sftpMkdir() {
      const tab = this.activeTab
      const name = String(this.sftpNewDir || '').trim()
      if (!tab?.connected || !name) return
      if (/[\\/]/.test(name)) {
        this.sftpIsError = true
        this.sftpMessage = '目录名不能包含斜杠'
        return
      }
      const currentDir = this.sftpPath
      const base = currentDir === '/' ? '' : String(currentDir || '').replace(/\/+$/, '')
      this.sftpBusy = true
      const result = await this.api?.sftpMkdir?.(tab.id, `${base}/${name}`)
      this.sftpBusy = false
      if (this.activeTabId !== tab.id || !this.sftpOpen) return
      if (!result?.ok) {
        this.sftpIsError = true
        this.sftpMessage = result?.error || '创建目录失败'
        return
      }
      this.sftpNewDir = ''
      const loaded = await this.loadSftp(currentDir)
      if (!loaded || !this.sftpOpen) return
      this.sftpIsError = false
      this.sftpMessage = `已创建目录 ${name}`
    },
    async sftpDelete(entry) {
      const tab = this.activeTab
      if (!tab?.connected || this.sftpBusy) return
      const confirmed = await showDialog({
        title: entry.isDir ? '删除远端目录' : '删除远端文件',
        message: `确定删除「${entry.name}」吗？此操作无法恢复。`,
        confirmText: '删除'
      })
      if (!confirmed) return
      this.sftpBusy = true
      const result = await this.api?.sftpDelete?.(tab.id, entry.path, Boolean(entry.isDir))
      this.sftpBusy = false
      if (this.activeTabId !== tab.id || !this.sftpOpen) return
      if (!result?.ok) {
        this.sftpIsError = true
        this.sftpMessage = result?.error || '删除失败'
        return
      }
      const loaded = await this.loadSftp(this.sftpPath)
      if (!loaded || !this.sftpOpen) return
      this.sftpIsError = false
      this.sftpMessage = `已删除 ${entry.name}`
    }
  }
}
</script>

<template>
  <div class="page server-page">
    <div class="server-layout">
      <div class="server-side">
        <aside class="card server-list">
          <div class="card-header">
            <span class="card-title">服务器</span>
            <div class="row">
              <button class="btn sm" type="button" :disabled="!servers.length" @click="openBatch">批量执行</button>
              <button class="btn sm primary" type="button" @click="startCreate">新建</button>
            </div>
          </div>

          <div v-if="servers.length" class="server-filter">
            <input v-model="serverFilter" class="input" placeholder="搜索名称、地址或用户" />
            <button v-if="serverFilter.trim()" class="btn sm" type="button" @click="serverFilter = ''">清除</button>
          </div>
          <div class="server-scroll scroll-area">
            <div v-if="!servers.length" class="empty">
              <span>还没有服务器</span>
              <button class="btn sm" type="button" @click="startCreate">新建服务器</button>
            </div>
            <div v-else-if="!filteredServers.length" class="empty">
              <span>没有匹配的服务器</span>
            </div>

            <div
              v-for="server in filteredServers"
              :key="server.id"
              class="server-item"
              :class="{ active: activeServerId === server.id }"
              @click="selectServer(server)"
            >
              <div class="server-item-top">
                <span class="server-name truncate">{{ server.name }}</span>
                <span v-if="defaultId === server.id" class="badge primary">默认</span>
              </div>
              <div class="server-address mono">{{ server.host }}:{{ server.port || 22 }}</div>
              <div class="server-user">
                {{ server.username }} · {{ server.authType === 'key' ? '密钥登录' : '密码登录' }}
                <span v-if="(server.forwards || []).length"> · 转发 {{ server.forwards.length }}</span>
              </div>
              <div class="server-actions" @click.stop>
                <button class="btn sm primary" type="button" @click="connectServer(server)">连接</button>
                <button class="btn sm" type="button" @click="startEdit(server)">编辑</button>
                <button class="btn sm" type="button" @click="makeDefault(server)">设为默认</button>
                <button class="btn sm danger" type="button" @click="removeServer(server)">删除</button>
              </div>
            </div>
          </div>
        </aside>

        <section class="card snippet-card">
          <div class="card-header">
            <span class="card-title">命令片段</span>
            <span class="muted tiny">{{ snippets.length }} 条</span>
          </div>
          <div class="snippet-add">
            <input v-model="snippetNameInput" class="input snippet-name" placeholder="片段名称（可选）" />
            <button class="btn sm" type="button" :disabled="!activeTab?.command?.trim()" @click="addSnippet">收藏当前命令</button>
          </div>
          <div v-if="snippets.length > 3" class="snippet-filter">
            <input v-model="snippetFilter" class="input" placeholder="筛选命令片段" />
          </div>
          <div class="snippet-list scroll-area">
            <div v-if="!snippets.length" class="snippet-empty muted tiny">执行命令后可收藏为片段，点击即可发送。</div>
            <div v-else-if="!filteredSnippets.length" class="snippet-empty muted tiny">没有匹配的命令片段</div>
            <div v-for="snippet in filteredSnippets" :key="snippet.id" class="snippet-item">
              <div class="snippet-info" :title="snippet.command" @click="sendSnippet(snippet, false)">
                <div class="snippet-name truncate">{{ snippet.name }}</div>
                <div class="snippet-command mono truncate">{{ snippet.command }}</div>
              </div>
              <button class="btn sm primary" type="button" @click="sendSnippet(snippet, true)">执行</button>
              <button class="btn sm danger" type="button" @click="removeSnippet(snippet)">删</button>
            </div>
          </div>
        </section>
      </div>

      <section class="server-main">
        <div class="monitor-strip">
          <div class="monitor-head">
            <span class="monitor-title">
              服务器监控
              <span v-if="monitorCards.length" class="monitor-summary">在线 {{ monitorOnlineCount }} / {{ monitorCards.length }}</span>
            </span>
            <div class="row">
              <span v-if="monitorUpdatedText" class="muted tiny">更新于 {{ monitorUpdatedText }}</span>
              <button class="btn sm" type="button" :disabled="monitorRefreshing" @click="refreshMonitor">
                {{ monitorRefreshing ? '刷新中…' : '立即刷新' }}
              </button>
            </div>
          </div>
          <div v-if="!monitorCards.length" class="monitor-empty muted small">新建服务器后将自动检测在线状态、延迟与负载</div>
          <div v-else class="monitor-grid">
            <div
              v-for="item in monitorCards"
              :key="item.id"
              class="monitor-card"
              :class="{ offline: item.monitor && !item.monitor.online, active: activeServerId === item.id }"
              :title="`点击选择 ${item.name}`"
              @click="selectServer(item)"
            >
              <div class="monitor-card-top">
                <span class="monitor-dot" :class="{ on: item.monitor?.online }"></span>
                <span class="monitor-name truncate">{{ item.name }}</span>
                <span class="monitor-latency mono">
                  {{ item.monitor?.online ? `${item.monitor.latency} ms` : item.monitor ? '离线' : '检测中' }}
                </span>
              </div>
              <div class="monitor-address mono truncate">{{ item.host }}:{{ item.port || 22 }}</div>
              <div class="monitor-metrics">
                <span>负载 {{ item.monitor?.load1 != null ? `${item.monitor.load1} / ${item.monitor.load5 ?? '-'} / ${item.monitor.load15 ?? '-'}` : '—' }}</span>
                <span>运行 {{ formatMonitorUptime(item.monitor?.uptimeSeconds) }}</span>
              </div>
              <div class="monitor-bars">
                <div class="monitor-bar-row">
                  <span class="monitor-bar-label">内存</span>
                  <div class="monitor-bar">
                    <div class="monitor-bar-fill mem" :style="{ width: `${Math.max(0, Math.min(100, Number(item.monitor?.memUsage) || 0))}%` }"></div>
                  </div>
                  <span class="monitor-bar-value mono">{{ item.monitor?.memUsage != null ? `${item.monitor.memUsage}%` : '—' }}</span>
                </div>
                <div class="monitor-bar-row">
                  <span class="monitor-bar-label">磁盘</span>
                  <div class="monitor-bar">
                    <div class="monitor-bar-fill disk" :style="{ width: `${Math.max(0, Math.min(100, Number(item.monitor?.diskUsage) || 0))}%` }"></div>
                  </div>
                  <span class="monitor-bar-value mono">{{ item.monitor?.diskUsage != null ? `${item.monitor.diskUsage}%` : '—' }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="card terminal-card">
          <div class="tab-bar">
            <div
              v-for="tab in tabs"
              :key="tab.id"
              class="term-tab"
              :class="{ active: activeTabId === tab.id }"
              @click="activateTab(tab)"
            >
              <span class="dot" :class="tab.connected ? 'on' : tab.connecting ? 'wait' : 'off'"></span>
              <span class="term-tab-name truncate">{{ tab.name }}</span>
              <button class="tab-close" type="button" title="关闭标签" @click.stop="closeTab(tab)">×</button>
            </div>
            <button
              class="btn sm tab-new"
              type="button"
              :disabled="!activeServer"
              :title="activeServerHasTab ? '切换到该服务器已打开的标签' : '为当前选中的服务器打开新标签'"
              @click="connectServer(activeServer)"
            >
              ＋ 新标签
            </button>
          </div>

          <template v-if="activeTab">
            <div class="terminal-head">
              <div class="terminal-title">
                <span class="card-title">{{ activeTab.name }}</span>
                <span class="dot" :class="activeTab.connected ? 'on' : activeTab.connecting ? 'wait' : 'off'"></span>
                <span class="muted small">{{ activeTab.connected ? '已连接' : activeTab.connecting ? '连接中…' : '未连接' }}</span>
              </div>
              <div class="row terminal-actions">
                <button
                  class="btn sm"
                  type="button"
                  :class="{ primary: terminalSearchOpen }"
                  :title="terminalSearchOpen ? '关闭终端输出搜索' : '在终端输出中搜索关键词'"
                  @click="toggleTerminalSearch"
                >
                  搜索
                </button>
                <button
                  class="btn sm"
                  type="button"
                  :disabled="!activeTab.terminalText"
                  @click="copyText(activeTab.terminalText, 'term')"
                >
                  {{ copiedKey === 'term' ? '已复制' : '复制输出' }}
                </button>
                <button
                  class="btn sm"
                  type="button"
                  :disabled="!activeTab.terminalText"
                  @click="clearTerminal"
                >
                  清屏
                </button>
                <button
                  class="btn sm"
                  type="button"
                  :disabled="!activeTab.connected"
                  @click="openSftp"
                >
                  文件
                </button>
                <span class="address mono">{{ activeTab.host }}:{{ activeTab.port }}</span>
                <button
                  v-if="!activeTab.connected"
                  class="btn sm primary"
                  type="button"
                  :disabled="activeTab.connecting"
                  @click="connectServer(servers.find((s) => s.id === activeTab.serverId) || { id: activeTab.serverId, host: activeTab.host, name: activeTab.name, port: activeTab.port })"
                >
                  {{ activeTab.connecting ? '连接中' : '重连' }}
                </button>
                <button v-else class="btn sm danger" type="button" @click="disconnectTab(activeTab)">断开</button>
                <button
                  class="btn sm"
                  type="button"
                  :disabled="!activeTab.serverId"
                  @click="startEdit(servers.find((s) => s.id === activeTab.serverId) || activeServer)"
                >
                  配置
                </button>
                <button
                  class="btn sm"
                  type="button"
                  :disabled="!activeTab.connected"
                  :title="activeTab.connected ? '输入多行命令并按顺序执行' : '请先连接服务器'"
                  @click="openMultiCommand"
                >
                  执行多行命令
                </button>
              </div>
            </div>

            <div v-if="activeForwards.length" class="forward-bar">
              <span class="muted small">端口转发</span>
              <span
                v-for="(rule, index) in activeForwards"
                :key="index"
                class="forward-chip mono"
                :class="{ error: rule.status === 'error' }"
                :title="rule.error || `本地 ${rule.localPort} → ${rule.remoteHost}:${rule.remotePort}`"
              >
                {{ rule.localPort }} → {{ rule.remoteHost }}:{{ rule.remotePort }}
                <template v-if="rule.status === 'error'"> · {{ rule.error }}</template>
              </span>
            </div>

            <div v-if="terminalSearchOpen" class="terminal-search-bar">
              <input
                ref="terminalSearchInput"
                v-model="terminalSearch"
                class="input mono"
                type="text"
                placeholder="搜索终端输出，实时高亮匹配行"
                @keydown.esc="closeTerminalSearch"
              />
              <span v-if="terminalSearchActive" class="muted small">
                匹配 {{ terminalSearchResult.count }} 行<template v-if="terminalSearchResult.truncated">（仅显示最近 300 行）</template>
              </span>
              <span v-else class="muted small">输入关键词开始搜索</span>
              <button v-if="terminalSearch" class="btn sm" type="button" @click="terminalSearch = ''">清空</button>
              <button class="btn sm" type="button" @click="closeTerminalSearch">关闭</button>
            </div>

            <div
              ref="terminal"
              class="terminal scroll-area"
              @mousedown="onTerminalMouseDown"
              @click="$refs.commandInput?.focus()"
            >
              <pre v-if="activeTab.terminalText && !terminalSearchActive" class="terminal-text">{{ activeTab.terminalText }}</pre>
              <div v-else-if="terminalSearchActive" class="terminal-text terminal-search-result">
                <div v-if="!terminalSearchResult.count" class="terminal-search-empty">
                  没有匹配「{{ terminalSearchKeyword }}」的输出
                </div>
                <div v-for="(line, index) in terminalSearchResult.lines" :key="index" class="terminal-line">
                  <template v-for="(part, partIndex) in line" :key="partIndex"><mark v-if="part.hit">{{ part.text }}</mark><span v-else>{{ part.text }}</span></template>
                </div>
              </div>
              <div v-else class="terminal-placeholder">
                连接服务器后，终端输出将显示在这里。支持多标签、↑↓ 切换历史命令、Ctrl+C 中断远端命令。
              </div>
            </div>

            <div class="command-row-wrap">
              <div v-if="completionOpen" ref="completionList" class="completion-popup" @mousedown="onCompletionMouseDown">
                <button
                  v-for="(item, index) in completionItems"
                  :key="`${item.value}-${index}`"
                  class="completion-item"
                  :class="{ active: index === completionIndex }"
                  type="button"
                  @mouseenter="completionIndex = index"
                  @click="chooseCompletion(index)"
                >
                  <span class="completion-badge" :class="item.kind">{{ completionBadge(item) }}</span>
                  <span class="completion-label truncate">{{ item.label }}</span>
                </button>
              </div>
              <div class="command-row">
                <span class="prompt">$</span>
                <CommandField
                  ref="commandInput"
                  v-model="activeTab.command"
                  class="command-input"
                  plain
                  :disabled="!activeTab.connected"
                  placeholder="输入命令后回车执行，Tab 补全文件/目录，↑↓ 切换历史"
                  @input="onCommandInput"
                  @keydown="onCommandKeydown"
                />
                <button class="btn sm" type="button" title="查看并搜索历史命令" @click="openHistory">历史</button>
                <button class="btn sm" type="button" :disabled="!activeTab.command?.trim()" @click="addSnippet">收藏</button>
                <button class="btn sm primary" type="button" :disabled="!activeTab.connected" @click="sendCommand">执行</button>
              </div>
            </div>
          </template>

          <div v-else class="no-tab-placeholder">
            <div class="terminal-placeholder">
              选择左侧服务器并点击「连接」，或点击「新标签」打开终端会话。
            </div>
          </div>
        </div>
      </section>
    </div>

    <Teleport to="body">
      <transition name="fade">
        <div v-if="formOpen" class="modal-mask">
          <div class="modal server-form-modal">
            <div class="modal-header">
              <span>{{ editing ? '编辑服务器' : '新建服务器' }}</span>
              <button class="icon-btn" type="button" title="关闭" @click="closeForm">✕</button>
            </div>
            <div class="modal-body">
              <div class="server-form">
                <label class="field span-2">
                  <span class="label">名称</span>
                  <input v-model="form.name" class="input" placeholder="例如：生产服务器" />
                </label>
                <label class="field span-2">
                  <span class="label">地址</span>
                  <input v-model="form.host" class="input" placeholder="127.0.0.1" />
                </label>
                <label class="field">
                  <span class="label">端口</span>
                  <input v-model.number="form.port" class="input" type="number" />
                </label>
                <label class="field">
                  <span class="label">用户名</span>
                  <input v-model="form.username" class="input" placeholder="root" />
                </label>
                <label class="field">
                  <span class="label">认证方式</span>
                  <select v-model="form.authType" class="select">
                    <option value="password">密码登录</option>
                    <option value="key">密钥登录</option>
                  </select>
                </label>
                <label class="field checkbox-field">
                  <span class="label">连接保活</span>
                  <label class="check-label">
                    <input v-model="form.keepAlive" type="checkbox" />
                    <span>每 15 秒发送保活检测</span>
                  </label>
                </label>

                <label v-if="form.authType !== 'key'" class="field span-2">
                  <span class="label">密码</span>
                  <input v-model="form.password" class="input" type="password" placeholder="登录密码" />
                </label>

                <template v-else>
                  <div class="field span-2">
                    <span class="label">私钥内容</span>
                    <div class="row key-actions">
                      <button class="btn sm" type="button" @click="pickKeyFile">选择私钥文件</button>
                      <span class="muted small">支持 PEM / OpenSSH 私钥</span>
                    </div>
                    <textarea v-model="form.privateKey" class="textarea code-area key-area" rows="5" placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"></textarea>
                  </div>
                  <label class="field span-2">
                    <span class="label">私钥口令（可选）</span>
                    <input v-model="form.passphrase" class="input" type="password" placeholder="没有口令可留空" />
                  </label>
                </template>

                <div class="field span-2">
                  <div class="row forward-head">
                    <span class="label">端口转发（本地监听 → 远端目标）</span>
                    <button class="btn sm" type="button" @click="addForwardRule">添加规则</button>
                  </div>
                  <div v-if="!(form.forwards || []).length" class="muted small">暂无转发规则</div>
                  <div v-for="(rule, index) in form.forwards" :key="index" class="forward-row">
                    <input v-model.number="rule.localPort" class="input mono" type="number" placeholder="本地端口" />
                    <span class="muted">→</span>
                    <input v-model="rule.remoteHost" class="input mono" placeholder="远端地址" />
                    <input v-model.number="rule.remotePort" class="input mono" type="number" placeholder="远端端口" />
                    <button class="btn sm danger" type="button" @click="removeForwardRule(index)">删除</button>
                  </div>
                </div>
              </div>
              <div v-if="formError" class="notice error form-error">{{ formError }}</div>
            </div>
            <div class="modal-footer">
              <button class="btn" type="button" @click="closeForm">取消</button>
              <button class="btn primary" type="button" @click="saveForm">保存</button>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>

    <Teleport to="body">
      <transition name="fade">
        <div v-if="sftpOpen" class="modal-mask">
          <div class="modal sftp-modal">
            <div class="modal-header">
              <span>SFTP 文件管理{{ activeTab ? ` · ${activeTab.name}` : '' }}</span>
              <button class="icon-btn" type="button" title="关闭" @click="sftpOpen = false">✕</button>
            </div>
            <div class="modal-body">
              <div class="sftp-toolbar">
                <button class="btn sm" type="button" :disabled="sftpLoading" @click="sftpGoParent">上级</button>
                <input
                  v-model="sftpPath"
                  class="input mono sftp-path"
                  placeholder="/"
                  @keydown.enter="loadSftp(sftpPath)"
                />
                <button class="btn sm" type="button" :disabled="sftpLoading" @click="loadSftp(sftpPath)">前往</button>
                <button class="btn sm" type="button" :disabled="sftpLoading" @click="loadSftp(sftpPath)">刷新</button>
                <button class="btn sm primary" type="button" :disabled="sftpBusy" @click="sftpUpload">上传文件</button>
              </div>
              <div class="sftp-toolbar">
                <input
                  v-model="sftpFilter"
                  class="input sftp-filter"
                  placeholder="筛选当前目录文件或文件夹"
                  :disabled="!sftpEntries.length"
                />
                <select v-model="sftpSortBy" class="select sftp-sort" title="排序方式">
                  <option value="name">按名称</option>
                  <option value="size">按大小</option>
                  <option value="time">按时间</option>
                </select>
                <button
                  class="btn sm"
                  type="button"
                  :disabled="!sftpEntries.length"
                  :title="sftpSortAsc ? '当前升序，点击切换降序' : '当前降序，点击切换升序'"
                  @click="sftpSortAsc = !sftpSortAsc"
                >
                  {{ sftpSortAsc ? '升序 ↑' : '降序 ↓' }}
                </button>
                <span v-if="sftpFilter.trim()" class="muted small">匹配 {{ filteredSftpEntries.length }} / {{ sftpEntries.length }} 项</span>
              </div>
              <div class="sftp-toolbar">
                <input v-model="sftpNewDir" class="input sftp-newdir" placeholder="新目录名称" @keydown.enter="sftpMkdir" />
                <button class="btn sm" type="button" :disabled="sftpBusy || !sftpNewDir.trim()" @click="sftpMkdir">新建目录</button>
                <span v-if="sftpMessage" class="small sftp-message" :class="{ error: sftpIsError }">{{ sftpMessage }}</span>
              </div>
              <div class="sftp-list scroll-area">
                <div v-if="sftpLoading" class="sftp-placeholder muted">正在读取目录…</div>
                <div v-else-if="!sftpEntries.length" class="sftp-placeholder muted">目录为空</div>
                <div v-else-if="!filteredSftpEntries.length" class="sftp-placeholder muted">没有匹配的文件或文件夹</div>
                <div
                  v-for="entry in filteredSftpEntries"
                  :key="entry.path"
                  class="sftp-row"
                  :class="{ dir: entry.isDir }"
                >
                  <span class="sftp-icon">{{ entry.isDir ? 'DIR' : 'FILE' }}</span>
                  <button
                    class="sftp-name truncate mono"
                    type="button"
                    :title="entry.path"
                    @click="sftpEnter(entry)"
                  >
                    {{ entry.name }}
                  </button>
                  <span class="sftp-size mono">{{ entry.isDir ? '—' : formatSftpSize(entry.size) }}</span>
                  <span class="sftp-time">{{ formatSftpTime(entry.mtime) }}</span>
                  <button
                    v-if="!entry.isDir"
                    class="btn sm"
                    type="button"
                    :disabled="sftpBusy"
                    @click="sftpDownload(entry)"
                  >
                    下载
                  </button>
                  <button
                    class="btn sm danger"
                    type="button"
                    :disabled="sftpBusy"
                    @click="sftpDelete(entry)"
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <span class="muted small">{{ sftpPath }}</span>
              <button class="btn" type="button" @click="sftpOpen = false">关闭</button>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>

    <Teleport to="body">
      <transition name="fade">
        <div v-if="multiOpen" class="modal-mask">
          <div class="modal multi-modal">
            <div class="modal-header">
              <span>执行多行命令{{ activeTab ? ` · ${activeTab.name}` : '' }}</span>
              <button class="icon-btn" type="button" title="关闭" @click="closeMultiCommand">✕</button>
            </div>
            <div class="modal-body">
              <div class="multi-hint muted small">每行一条命令，点击执行后关闭弹窗并按顺序在当前终端逐行发送，空行会自动忽略。</div>
              <textarea
                ref="multiTextarea"
                v-model="multiCommand"
                class="textarea code-area multi-textarea"
                rows="9"
                :placeholder="'例如：\ncd /opt/app\nls -la\nsystemctl status nginx'"
                @keydown.ctrl.enter.prevent="runMultiCommands"
              ></textarea>
              <div class="multi-delay-row">
                <label class="label" for="multi-delay-input">命令间隔延迟</label>
                <input
                  id="multi-delay-input"
                  v-model.number="multiDelay"
                  class="input mono multi-delay-input"
                  type="number"
                  min="0"
                  max="60000"
                  step="100"
                />
                <span class="muted small">毫秒，0 表示不等待（Ctrl + Enter 快速执行）</span>
              </div>
              <div v-if="multiError" class="notice error">{{ multiError }}</div>
            </div>
            <div class="modal-footer">
              <button class="btn" type="button" @click="closeMultiCommand">取消</button>
              <button class="btn primary" type="button" @click="runMultiCommands">执行</button>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>

    <Teleport to="body">
      <transition name="fade">
        <div v-if="batchOpen" class="modal-mask">
          <div class="modal batch-modal">
            <div class="modal-header">
              <span>多服务器批量执行</span>
              <button class="icon-btn" type="button" title="关闭" @click="closeBatch">✕</button>
            </div>
            <div class="modal-body">
              <div class="batch-servers">
                <label v-for="server in servers" :key="server.id" class="batch-check">
                  <input type="checkbox" :checked="batchIds.includes(server.id)" @change="toggleBatchId(server.id)" />
                  <span class="truncate">{{ server.name }}</span>
                  <span class="muted tiny mono">{{ server.host }}</span>
                </label>
              </div>
              <textarea v-model="batchCommand" class="textarea code-area" rows="3" placeholder="输入要在所选服务器上执行的命令"></textarea>
              <div v-if="batchError" class="notice error">{{ batchError }}</div>
              <div v-if="batchResults.length" class="batch-results scroll-area">
                <div v-for="item in batchResults" :key="item.serverId" class="batch-result">
                  <div class="batch-result-head">
                    <span class="mono">{{ item.name }}</span>
                    <span class="badge" :class="item.ok ? 'success' : 'danger'">{{ item.ok ? '成功' : '失败' }}</span>
                    <span class="muted tiny">{{ item.elapsed }} ms</span>
                  </div>
                  <pre class="batch-output mono">{{ item.ok ? (item.output || '（无输出）') : item.error }}</pre>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button class="btn" type="button" @click="closeBatch">关闭</button>
              <button class="btn primary" type="button" :disabled="batchRunning" @click="runBatch">
                {{ batchRunning ? '执行中…' : '执行' }}
              </button>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>
    <Teleport to="body">
      <transition name="fade">
        <div v-if="historyOpen" class="modal-mask">
          <div class="modal history-modal">
            <div class="modal-header">
              <span>历史命令</span>
              <button class="icon-btn" type="button" title="关闭" @click="closeHistory">✕</button>
            </div>
            <div class="modal-body">
              <div class="history-toolbar">
                <input
                  ref="historySearch"
                  v-model="historyFilter"
                  class="input"
                  placeholder="搜索历史命令"
                  @keydown.esc="closeHistory"
                />
                <span class="muted small">{{ filteredHistory.length }} 条</span>
              </div>
              <div class="history-list scroll-area">
                <div v-if="historyLoading" class="sftp-placeholder muted">正在读取历史命令…</div>
                <div v-else-if="!filteredHistory.length" class="sftp-placeholder muted">
                  {{ historyList.length ? '没有匹配的命令' : '暂无历史命令' }}
                </div>
                <div v-for="(item, index) in filteredHistory" :key="`${index}-${item}`" class="history-item">
                  <span class="history-command mono truncate" :title="item">{{ item }}</span>
                  <button class="btn sm" type="button" @click="useHistory(item, false)">填入</button>
                  <button class="btn sm primary" type="button" :disabled="!activeTab?.connected" @click="useHistory(item, true)">执行</button>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <span class="muted small">「填入」放到当前输入框，「执行」直接发送到当前会话</span>
              <button class="btn" type="button" @click="closeHistory">关闭</button>
            </div>
          </div>
        </div>
      </transition>
    </Teleport>
    <div v-if="terminalCopied" class="server-copy-toast" role="status">已复制到粘贴板</div>
  </div>
</template>

<style scoped>
.server-page {
  height: 100%;
  max-width: none;
  display: flex;
  flex-direction: column;
  overflow: auto;
}

.server-layout {
  flex: 1;
  display: grid;
  grid-template-columns: 290px minmax(0, 1fr);
  align-items: stretch;
  gap: 14px;
  min-height: 520px;
}

.server-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  min-width: 0;
}

.server-list {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.server-filter {
  display: flex;
  gap: 6px;
  padding: 8px 10px 0;
  flex: none;
}

.server-filter .input {
  flex: 1;
  min-width: 0;
  height: 30px;
  font-size: 12px;
}

.server-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.server-item {
  padding: 10px;
  border: 1px solid var(--border);
  border-radius: 9px;
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition), transform var(--transition);
}

.server-item:hover {
  border-color: rgba(47, 111, 237, 0.35);
  background: var(--panel-soft);
}

.server-item.active {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.server-item-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.server-name {
  font-size: 13px;
  font-weight: 600;
  min-width: 0;
}

.server-address {
  margin-top: 4px;
  font-size: 12px;
  color: var(--text-2);
}

.server-user {
  font-size: 11px;
  color: var(--text-3);
  margin-top: 2px;
}

.server-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}

.snippet-card {
  flex: 0 0 auto;
  max-height: 230px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.snippet-add {
  display: flex;
  gap: 6px;
  padding: 8px 10px 0;
}

.snippet-name {
  height: 30px;
  min-width: 0;
  flex: 1;
  font-size: 12px;
}

.snippet-filter {
  padding: 6px 10px 0;
  flex: none;
}

.snippet-filter .input {
  width: 100%;
  height: 28px;
  font-size: 12px;
}

.snippet-list {
  min-height: 0;
  overflow: auto;
  padding: 8px 10px 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.snippet-empty {
  line-height: 1.6;
}

.snippet-item {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 6px 7px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.snippet-info {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.snippet-name {
  font-size: 12px;
  font-weight: 600;
}

.snippet-command {
  font-size: 11px;
  color: var(--text-2);
  margin-top: 2px;
}

.server-main {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
}

.monitor-strip {
  flex: none;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel, #fff);
  padding: 9px 12px;
}

.monitor-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.monitor-title {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-2);
}

.monitor-summary {
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 500;
}

.monitor-bars {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 6px;
}

.monitor-bar-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: var(--text-3);
}

.monitor-bar-label {
  flex: none;
  width: 24px;
}

.monitor-bar {
  flex: 1;
  min-width: 0;
  height: 4px;
  border-radius: 999px;
  background: var(--bg-soft, #eef2f8);
  overflow: hidden;
}

.monitor-bar-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #6ba1ff, #2f6fed);
  transition: width 0.3s ease;
}

.monitor-bar-fill.disk {
  background: linear-gradient(90deg, #7bd3b0, #22b573);
}

.monitor-bar-value {
  flex: none;
  width: 34px;
  text-align: right;
  font-size: 10.5px;
  color: var(--text-2);
}

.monitor-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
  gap: 8px;
}

.monitor-card {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 9px;
  background: var(--panel-soft);
  cursor: pointer;
  transition: border-color var(--transition), background var(--transition), box-shadow var(--transition);
}

.monitor-card:hover {
  border-color: rgba(47, 111, 237, 0.35);
  background: #fff;
}

.monitor-card.active {
  border-color: var(--primary);
  background: var(--primary-soft);
}

.monitor-card.offline {
  opacity: 0.72;
}

.monitor-address {
  margin-top: 3px;
  font-size: 10.5px;
  color: var(--text-3);
}

.monitor-card-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.monitor-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #b6c0cc;
  flex: none;
}

.monitor-dot.on {
  background: #22b573;
  box-shadow: 0 0 0 3px rgba(34, 181, 115, 0.15);
}

.monitor-name {
  flex: 1;
  font-size: 12px;
  font-weight: 600;
  min-width: 0;
}

.monitor-latency {
  font-size: 11px;
  color: var(--text-2);
}

.monitor-metrics {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px 8px;
  margin-top: 6px;
  font-size: 11px;
  color: var(--text-3);
}

.monitor-metrics span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.terminal-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.tab-bar {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 8px 0;
  border-bottom: 1px solid var(--border);
  overflow-x: auto;
  flex: none;
}

.term-tab {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 6px 0 10px;
  border: 1px solid transparent;
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  font-size: 12px;
  color: var(--text-2);
  cursor: pointer;
  max-width: 190px;
  flex: none;
  transition: background var(--transition), color var(--transition);
}

.term-tab:hover {
  background: var(--bg-soft);
}

.term-tab.active {
  background: var(--panel-soft);
  border-color: var(--border);
  color: var(--text);
  font-weight: 600;
}

.term-tab-name {
  min-width: 0;
}

.tab-close {
  border: none;
  background: transparent;
  color: var(--text-3);
  cursor: pointer;
  font-size: 14px;
  line-height: 1;
  padding: 2px 4px;
  border-radius: 5px;
}

.tab-close:hover {
  background: rgba(224, 70, 70, 0.12);
  color: #d1495b;
}

.tab-new {
  margin: 0 0 5px 4px;
  flex: none;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex: none;
  background: #b6c0cc;
}

.dot.on {
  background: #22b573;
}

.dot.wait {
  background: #e8a33d;
}

.terminal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}

.terminal-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.terminal-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
}

.forward-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 6px 14px;
  border-bottom: 1px dashed var(--border);
}

.forward-chip {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
}

.forward-chip.error {
  background: rgba(209, 73, 91, 0.12);
  color: #c0392b;
}

.address {
  font-size: 12px;
  color: var(--text-2);
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.terminal {
  flex: 1;
  min-height: 200px;
  margin: 10px 12px;
  padding: 10px 12px;
  border-radius: 9px;
  background: #101820;
  color: #d5e0ea;
  overflow: auto;
  cursor: text;
}

.terminal-text {
  margin: 0;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-all;
  user-select: text;
}

.terminal-placeholder {
  font-size: 12px;
  color: #61758a;
  line-height: 1.7;
}

.terminal-search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 12px 0;
  flex: none;
}

.terminal-search-bar .input {
  flex: 1;
  min-width: 180px;
  max-width: 360px;
  height: 30px;
  font-size: 12px;
}

.terminal-search-result {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.terminal-line {
  white-space: pre-wrap;
  word-break: break-all;
}

.terminal-line mark {
  padding: 0 1px;
  border-radius: 2px;
  background: #f5c542;
  color: #101820;
}

.terminal-search-empty {
  color: #8a9bb0;
  font-size: 12px;
  font-family: inherit;
}

.no-tab-placeholder {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 30px;
  min-height: 220px;
}

.command-row-wrap {
  position: relative;
  flex: none;
  margin: 0 12px 12px;
}

.command-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  padding: 0 10px;
  height: 36px;
  border: 1px solid var(--border-strong);
  border-radius: 9px;
  background: #fff;
  transition: border-color var(--transition), box-shadow var(--transition);
}

.completion-popup {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(100% + 6px);
  z-index: 30;
  max-height: 210px;
  overflow: auto;
  padding: 4px;
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 14px 36px rgba(15, 23, 42, 0.18);
}

.completion-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}

.completion-item.active,
.completion-item:hover {
  background: var(--primary-soft);
}

.completion-badge {
  flex: none;
  min-width: 34px;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--panel-soft);
  color: var(--text-3);
  font-size: 10px;
  text-align: center;
}

.completion-badge.dir {
  color: #b7791f;
  background: rgba(180, 121, 31, 0.1);
}

.completion-badge.command {
  color: var(--primary);
  background: rgba(47, 111, 237, 0.1);
}

.completion-label {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  font-family: "Cascadia Mono", Consolas, monospace;
}

.command-row:focus-within {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.14);
}

.prompt {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 13px;
  color: var(--primary);
}

.command-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 13px;
}

.small {
  font-size: 12px;
}

.tiny {
  font-size: 11px;
}

.server-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.span-2 {
  grid-column: span 2;
}

.form-error {
  margin-top: 12px;
}

.server-form-modal {
  width: min(640px, 92vw);
}

.server-form-modal .modal-body {
  max-height: 70vh;
  overflow: auto;
}

.code-area {
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
}

.key-area {
  margin-top: 6px;
}

.key-actions {
  margin-bottom: 2px;
}

.checkbox-field .check-label {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  font-size: 12px;
  color: var(--text-2);
}

.forward-head {
  justify-content: space-between;
  margin-bottom: 6px;
}

.forward-row {
  display: grid;
  grid-template-columns: 1fr auto 1.3fr 1fr auto;
  gap: 6px;
  align-items: center;
  margin-top: 6px;
}

.batch-modal {
  width: min(620px, 92vw);
}

.multi-modal {
  width: min(620px, 92vw);
}

.multi-hint {
  margin-bottom: 8px;
  line-height: 1.5;
}

.multi-textarea {
  width: 100%;
  min-height: 180px;
  resize: vertical;
  line-height: 1.6;
}

.multi-delay-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: 10px;
}

.multi-delay-input {
  width: 110px;
  height: 30px;
  font-size: 12px;
}

.sftp-modal {
  width: min(780px, 94vw);
}

.sftp-modal .modal-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sftp-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sftp-path {
  flex: 1;
  min-width: 180px;
  font-size: 12px;
}

.sftp-newdir {
  width: 180px;
  height: 30px;
  font-size: 12px;
}

.sftp-filter {
  flex: 1;
  min-width: 160px;
  height: 30px;
  font-size: 12px;
}

.sftp-sort {
  width: 96px;
  height: 30px;
  font-size: 12px;
}

.history-modal {
  width: min(680px, 94vw);
}

.history-modal .modal-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.history-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.history-toolbar .input {
  flex: 1;
  min-width: 0;
  height: 32px;
  font-size: 12px;
}

.history-list {
  max-height: 48vh;
  min-height: 140px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.history-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.history-item:hover {
  border-color: rgba(47, 111, 237, 0.35);
  background: var(--panel-soft);
}

.history-command {
  flex: 1;
  min-width: 0;
  font-size: 12px;
}

.sftp-message {
  color: #176f47;
}

.sftp-message.error {
  color: #c0392b;
}

.sftp-list {
  height: 48vh;
  min-height: 180px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel-soft);
  padding: 4px 6px;
}

.sftp-placeholder {
  padding: 26px;
  text-align: center;
  font-size: 12px;
}

.sftp-row {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr) 86px 120px auto auto;
  align-items: center;
  gap: 8px;
  padding: 6px 6px;
  border-bottom: 1px dashed var(--border);
  font-size: 12px;
}

.sftp-row:last-child {
  border-bottom: none;
}

.sftp-icon {
  font-size: 10px;
  font-weight: 700;
  color: var(--text-3);
  text-align: center;
  letter-spacing: 0.3px;
}

.sftp-row.dir .sftp-icon {
  color: var(--primary);
}

.sftp-name {
  border: none;
  background: transparent;
  padding: 0;
  text-align: left;
  font-size: 12px;
  color: var(--text);
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sftp-row.dir .sftp-name {
  color: var(--primary);
  font-weight: 600;
}

.sftp-size,
.sftp-time {
  font-size: 11px;
  color: var(--text-3);
  white-space: nowrap;
}

.sftp-time {
  overflow: hidden;
  text-overflow: ellipsis;
}

.batch-servers {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 6px;
  max-height: 150px;
  overflow: auto;
  margin-bottom: 10px;
}

.batch-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
}

.batch-results {
  margin-top: 10px;
  max-height: 260px;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.batch-result {
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 8px 10px;
}

.batch-result-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.batch-output {
  margin: 0;
  padding: 8px;
  border-radius: 6px;
  background: #101820;
  color: #d5e0ea;
  font-size: 11.5px;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 160px;
  overflow: auto;
}

.server-copy-toast {
  position: fixed;
  left: 50%;
  bottom: 42px;
  transform: translateX(-50%);
  z-index: 1200;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 9px 16px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(22, 163, 74, 0.28);
  background: linear-gradient(180deg, var(--panel), var(--panel-soft));
  color: var(--text);
  font-size: 13px;
  box-shadow: var(--shadow-lg);
  pointer-events: none;
  animation: server-copy-toast-in 180ms ease-out;
}

.server-copy-toast::before {
  content: '';
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--success);
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.12);
}

@keyframes server-copy-toast-in {
  from {
    opacity: 0;
    transform: translate(-50%, 8px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0);
  }
}

@media (max-width: 920px) {
  .server-layout {
    grid-template-columns: 240px minmax(0, 1fr);
  }
}
</style>
