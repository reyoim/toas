<script>
import { serverSession, setServerConnected } from '../utils/serverSession'
import { showDialog } from '../utils/dialog'

function emptyServer() {
  return { id: '', name: '', host: '', port: 22, username: 'root', password: '' }
}

export default {
  name: 'ServerPage',
  data() {
    return {
      servers: [],
      defaultId: '',
      activeId: '',
      connecting: false,
      terminalText: '',
      command: '',
      commandHistory: [],
      historyIndex: -1,
      formOpen: false,
      editing: false,
      form: emptyServer(),
      formError: '',
      pendingDisconnect: false
    }
  },
  computed: {
    connected() {
      return serverSession.connected
    },
    activeServer() {
      return this.servers.find((item) => item.id === this.activeId) || null
    },
    defaultServer() {
      return this.servers.find((item) => item.id === this.defaultId) || null
    }
  },
  watch: {
    terminalText() {
      this.$nextTick(() => {
        const el = this.$refs.terminal
        if (el) el.scrollTop = el.scrollHeight
      })
    }
  },
  async mounted() {
    this.api = window.electronAPI
    this.stopSshOutput = this.api?.onSshOutput?.((text) => this.appendTerminal(text))
    this.stopSshClosed = this.api?.onSshClosed?.(() => {
      setServerConnected(false)
      this.appendTerminal('\n[连接已关闭]\n')
    })

    await this.loadServers()
    await this.loadHistory()

    const settings = await this.api?.getSettings?.()
    const target = this.defaultServer || this.servers.find((item) => item.host)
    if (settings?.autoConnectServer !== false && target?.host) {
      this.activeId = target.id
      await this.connect()
      // 自动连接过程中已离开页面
      if (this.pendingDisconnect) {
        await this.api?.sshDisconnect?.()
        setServerConnected(false)
      }
    } else if (target) {
      this.activeId = target.id
    }
  },
  beforeUnmount() {
    this.stopSshOutput?.()
    this.stopSshClosed?.()
    if (this.connecting) this.pendingDisconnect = true
  },
  methods: {
    async loadServers() {
      const state = await this.api?.getServerConfig?.()
      this.servers = Array.isArray(state?.servers) ? state.servers : []
      this.defaultId = state?.defaultId || ''
      if (!this.servers.some((item) => item.id === this.activeId)) {
        this.activeId = this.defaultId || this.servers[0]?.id || ''
      }
    },
    async loadHistory() {
      const list = await this.api?.getCommandHistory?.()
      this.commandHistory = Array.isArray(list) ? list : []
    },
    appendTerminal(text) {
      const value = String(text || '')
      if (!value) return
      this.terminalText += value
      if (this.terminalText.length > 200000) this.terminalText = this.terminalText.slice(-160000)
    },
    startCreate() {
      this.editing = false
      this.form = emptyServer()
      this.formError = ''
      this.formOpen = true
    },
    startEdit(server) {
      this.editing = true
      this.form = { ...server }
      this.formError = ''
      this.formOpen = true
    },
    closeForm() {
      this.formOpen = false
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
      const result = await this.api?.saveServerConfig?.({
        ...this.form,
        name: this.form.name.trim(),
        host: this.form.host.trim(),
        port: Number(this.form.port) || 22
      })
      if (!result?.ok) {
        this.formError = result?.error || '保存失败'
        return
      }
      this.formOpen = false
      await this.loadServers()
      if (result.savedId) this.activeId = result.savedId
    },
    async removeServer(server) {
      const confirmed = await showDialog({
        title: '删除服务器',
        message: `确定删除「${server.name}」吗？`,
        confirmText: '删除'
      })
      if (!confirmed) return
      if (this.activeId === server.id && this.connected) await this.disconnect()
      await this.api?.deleteServerConfig?.(server.id)
      await this.loadServers()
    },
    async makeDefault(server) {
      await this.api?.setDefaultServer?.(server.id)
      await this.loadServers()
    },
    selectServer(server) {
      if (this.connected) return
      this.activeId = server.id
    },
    async connect() {
      if (this.connected || this.connecting) return
      const server = this.activeServer
      if (!server?.host) {
        this.appendTerminal('[请先新建并选择服务器]\n')
        return
      }
      this.connecting = true
      this.appendTerminal(`[正在连接 ${server.host}:${server.port || 22}…]\n`)
      const result = await this.api?.sshConnect?.({
        id: server.id,
        name: server.name,
        host: server.host,
        port: Number(server.port) || 22,
        username: server.username || 'root',
        password: server.password || ''
      })
      this.connecting = false
      if (result?.ok) {
        setServerConnected(true)
        this.appendTerminal('[连接成功]\n')
      } else {
        setServerConnected(false)
        this.appendTerminal(`[连接失败] ${result?.error || '未知错误'}\n`)
      }
    },
    async disconnect() {
      await this.api?.sshDisconnect?.()
      setServerConnected(false)
      this.appendTerminal('\n[已断开连接]\n')
    },
    async sendCommand() {
      const command = this.command
      if (!command.trim()) return
      if (!this.connected) {
        this.appendTerminal('[尚未连接服务器]\n')
        return
      }
      const result = await this.api?.sshExec?.(command)
      if (!result?.ok) {
        this.appendTerminal(`[发送失败] ${result?.error || '未知错误'}\n`)
        return
      }
      this.command = ''
      this.historyIndex = -1
      this.commandHistory.push(command)
      await this.api?.addCommandHistory?.(command)
    },
    onCommandKeydown(event) {
      if (event.key === 'Enter') {
        event.preventDefault()
        this.sendCommand()
        return
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault()
        if (!this.commandHistory.length) return
        if (this.historyIndex === -1) this.historyIndex = this.commandHistory.length
        this.historyIndex = Math.max(0, this.historyIndex - 1)
        this.command = this.commandHistory[this.historyIndex]
        return
      }
      if (event.key === 'ArrowDown') {
        event.preventDefault()
        if (this.historyIndex === -1) return
        this.historyIndex += 1
        if (this.historyIndex >= this.commandHistory.length) {
          this.historyIndex = -1
          this.command = ''
        } else {
          this.command = this.commandHistory[this.historyIndex]
        }
        return
      }
      if (event.key === 'Tab') {
        event.preventDefault()
        this.api?.sshInput?.('\t')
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
          this.api?.sshInput?.(controlMap[key])
        }
      }
    }
  }
}
</script>

<template>
  <div class="page server-page">
    <div class="server-layout">
      <aside class="card server-list">
        <div class="card-header">
          <span class="card-title">服务器</span>
          <button class="btn sm primary" type="button" @click="startCreate">新建</button>
        </div>

        <div class="server-scroll scroll-area">
          <div v-if="!servers.length" class="empty">
            <span>还没有服务器</span>
            <button class="btn sm" type="button" @click="startCreate">新建服务器</button>
          </div>

          <div
            v-for="server in servers"
            :key="server.id"
            class="server-item"
            :class="{ active: activeId === server.id }"
            @click="selectServer(server)"
          >
            <div class="server-item-top">
              <span class="server-name truncate">{{ server.name }}</span>
              <span v-if="defaultId === server.id" class="badge primary">默认</span>
            </div>
            <div class="server-address mono">{{ server.host }}:{{ server.port || 22 }}</div>
            <div class="server-user">{{ server.username }}</div>
            <div class="server-actions" @click.stop>
              <button class="btn sm" type="button" @click="startEdit(server)">编辑</button>
              <button class="btn sm" type="button" @click="makeDefault(server)">设为默认</button>
              <button class="btn sm danger" type="button" @click="removeServer(server)">删除</button>
            </div>
          </div>
        </div>
      </aside>

      <section class="card terminal-card">
        <div class="terminal-head">
          <div class="terminal-title">
            <span class="card-title">{{ activeServer ? activeServer.name : '未选择服务器' }}</span>
            <span class="dot" :class="connected ? 'on' : 'off'"></span>
            <span class="muted small">{{ connected ? '已连接' : connecting ? '连接中…' : '未连接' }}</span>
          </div>
          <div class="row">
            <span v-if="activeServer" class="address mono">{{ activeServer.host }}:{{ activeServer.port || 22 }}</span>
            <button
              v-if="!connected"
              class="btn sm primary"
              type="button"
              :disabled="connecting || !activeServer"
              @click="connect"
            >
              {{ connecting ? '连接中' : '连接' }}
            </button>
            <button v-else class="btn sm danger" type="button" @click="disconnect">断开</button>
            <button class="btn sm" type="button" :disabled="!activeServer" @click="startEdit(activeServer)">配置</button>
          </div>
        </div>

        <div ref="terminal" class="terminal scroll-area" @click="$refs.commandInput?.focus()">
          <pre v-if="terminalText" class="terminal-text">{{ terminalText }}</pre>
          <div v-else class="terminal-placeholder">
            连接服务器后，终端输出将显示在这里。支持 ↑↓ 切换历史命令，Ctrl+C 中断远端命令。
          </div>
        </div>

        <div class="command-row">
          <span class="prompt">$</span>
          <input
            ref="commandInput"
            v-model="command"
            class="command-input"
            :disabled="!connected"
            placeholder="输入命令后回车执行"
            spellcheck="false"
            @keydown="onCommandKeydown"
          />
          <button class="btn sm primary" type="button" :disabled="!connected" @click="sendCommand">执行</button>
        </div>
      </section>
    </div>

    <transition name="fade">
      <div v-if="formOpen" class="modal-mask">
        <div class="modal">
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
              <label class="field span-2">
                <span class="label">密码</span>
                <input v-model="form.password" class="input" type="password" placeholder="登录密码" />
              </label>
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
  min-height: 480px;
}

.server-list {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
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
}

.server-actions {
  display: flex;
  gap: 4px;
  margin-top: 8px;
  opacity: 0;
  transition: opacity var(--transition);
}

.server-item:hover .server-actions {
  opacity: 1;
}

.terminal-card {
  display: flex;
  flex-direction: column;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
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
  min-height: 220px;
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

.command-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  margin: 0 12px 12px;
  padding: 0 10px;
  height: 36px;
  border: 1px solid var(--border-strong);
  border-radius: 9px;
  background: #fff;
  transition: border-color var(--transition), box-shadow var(--transition);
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

.fade-enter-active,
.fade-leave-active {
  transition: opacity 180ms ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 920px) {
  .server-layout {
    grid-template-columns: 240px minmax(0, 1fr);
  }
}
</style>
