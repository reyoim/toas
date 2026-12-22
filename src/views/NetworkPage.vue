<script>
import { showDialog } from '../utils/dialog'

const PING_HISTORY_KEY = 'toas-ping-history'

export default {
  name: 'NetworkPage',
  data() {
    return {
      activeTab: 'ping',
      // Ping
      pingHost: '',
      pingCount: 4,
      pingLoading: false,
      pingError: '',
      pingResult: null,
      pingHistory: [],
      // 端口
      portFilter: '',
      portsLoading: false,
      portsError: '',
      portsResult: null,
      testHost: '',
      testPort: '',
      testLoading: false,
      testError: '',
      testResult: null,
      // Hosts
      hostsLoaded: false,
      hostsLoading: false,
      hostsSaving: false,
      hostsPath: '',
      hostsContent: '',
      hostsOriginal: '',
      hostsEntries: [],
      hostsWritable: false,
      hostsError: '',
      hostsMessage: '',
      // 本机 IP
      ipLoading: false,
      ipError: '',
      ipInfo: null
    }
  },
  computed: {
    portsDisplay() {
      const list = Array.isArray(this.portsResult?.list) ? this.portsResult.list : []
      const filtered = Boolean(this.portsResult?.filtered)
      const source = filtered ? list : list.filter((item) => item.state === 'LISTENING' || item.protocol === 'UDP')
      return source.slice(0, 300)
    },
    portsTruncated() {
      const list = Array.isArray(this.portsResult?.list) ? this.portsResult.list : []
      const filtered = Boolean(this.portsResult?.filtered)
      const source = filtered ? list : list.filter((item) => item.state === 'LISTENING' || item.protocol === 'UDP')
      return source.length > 300
    },
    hostsDirty() {
      return this.hostsContent !== this.hostsOriginal
    }
  },
  watch: {
    activeTab(value) {
      if (value === 'hosts' && !this.hostsLoaded) this.loadHosts()
      if (value === 'ip' && !this.ipInfo) this.loadIp()
    }
  },
  mounted() {
    try {
      const saved = JSON.parse(localStorage.getItem(PING_HISTORY_KEY) || '[]')
      if (Array.isArray(saved)) this.pingHistory = saved.filter((item) => typeof item === 'string').slice(0, 8)
    } catch {
      this.pingHistory = []
    }
  },
  methods: {
    // ---------- Ping ----------
    async runPing(hostInput) {
      if (this.pingLoading) return
      const host = String(hostInput ?? this.pingHost).trim()
      if (!host) {
        this.pingError = '请输入要 Ping 的域名或 IP'
        return
      }
      this.pingHost = host
      this.pingLoading = true
      this.pingError = ''
      this.pingResult = null
      try {
        const result = await window.electronAPI?.pingHost?.({
          host,
          count: Number(this.pingCount) || 4,
          timeout: 2000
        })
        if (!result) {
          this.pingError = '当前环境不支持 Ping'
          return
        }
        if (!result.ok && !result.summary?.received) {
          this.pingResult = result
          this.pingError = 'Ping 失败，请检查目标地址或网络连接（详情见下方输出）'
        } else {
          this.pingResult = result
        }
        this.rememberPingHost(host)
      } catch (error) {
        this.pingError = `Ping 失败：${error?.message || error || '未知错误'}`
      } finally {
        this.pingLoading = false
      }
    },
    rememberPingHost(host) {
      const next = [host, ...this.pingHistory.filter((item) => item !== host)].slice(0, 8)
      this.pingHistory = next
      try {
        localStorage.setItem(PING_HISTORY_KEY, JSON.stringify(next))
      } catch {
        // 忽略本地存储失败
      }
    },
    pingLossText(summary, count) {
      if (!summary) return '—'
      if (summary.lossPercent !== null && summary.lossPercent !== undefined) return `${summary.lossPercent}%`
      const received = Number(summary.received) || 0
      const sent = Number(count) || 0
      if (!sent) return '—'
      return `${Math.round(((sent - received) / sent) * 100)}%`
    },
    // ---------- 端口 ----------
    async scanPorts() {
      if (this.portsLoading) return
      this.portsLoading = true
      this.portsError = ''
      try {
        const port = Number(this.portFilter) || 0
        if (this.portFilter !== '' && (!Number.isInteger(port) || port < 1 || port > 65535)) {
          this.portsError = '端口号需为 1-65535 的整数'
          return
        }
        const result = await window.electronAPI?.getPortOccupancy?.({ port })
        if (!result?.ok) {
          this.portsError = result?.error || '读取端口占用失败'
          this.portsResult = null
          return
        }
        this.portsResult = result
      } catch (error) {
        this.portsError = `读取端口占用失败：${error?.message || error || '未知错误'}`
      } finally {
        this.portsLoading = false
      }
    },
    async runPortTest() {
      if (this.testLoading) return
      const host = this.testHost.trim()
      const port = Number(this.testPort) || 0
      if (!host && !port) {
        this.testError = '请输入主机和端口，例如 127.0.0.1 80'
        return
      }
      this.testLoading = true
      this.testError = ''
      this.testResult = null
      try {
        const result = await window.electronAPI?.testPortConnectivity?.({
          host,
          port,
          timeout: 3000
        })
        if (!result) {
          this.testError = '当前环境不支持端口连通性测试'
          return
        }
        this.testResult = result
        if (result.error && !result.ok) this.testError = result.error
      } catch (error) {
        this.testError = `端口测试失败：${error?.message || error || '未知错误'}`
      } finally {
        this.testLoading = false
      }
    },
    // ---------- Hosts ----------
    async loadHosts(keepMessage = false) {
      if (this.hostsLoading || this.hostsSaving) return
      this.hostsLoading = true
      this.hostsError = ''
      if (!keepMessage) this.hostsMessage = ''
      try {
        const result = await window.electronAPI?.readHostsFile?.()
        if (!result?.ok) {
          this.hostsError = result?.error || '读取 hosts 文件失败'
          return
        }
        this.hostsPath = result.path || ''
        this.hostsContent = result.content || ''
        this.hostsOriginal = this.hostsContent
        this.hostsEntries = Array.isArray(result.entries) ? result.entries : []
        this.hostsWritable = Boolean(result.writable)
        this.hostsLoaded = true
      } catch (error) {
        this.hostsError = `读取 hosts 文件失败：${error?.message || error || '未知错误'}`
      } finally {
        this.hostsLoading = false
      }
    },
    async saveHosts() {
      if (this.hostsSaving || this.hostsLoading) return
      const confirmed = await showDialog({
        title: '保存 hosts 文件',
        message: '保存会修改系统 hosts 文件，可能需要管理员权限（UAC 提权）。是否继续？',
        confirmText: '保存',
        cancelText: '取消'
      })
      if (!confirmed) return
      this.hostsSaving = true
      this.hostsError = ''
      this.hostsMessage = ''
      try {
        const result = await window.electronAPI?.writeHostsFile?.({ content: this.hostsContent })
        if (!result?.ok) {
          this.hostsError = result?.error || '保存 hosts 失败'
          return
        }
        this.hostsMessage = result.elevated
          ? 'hosts 已通过管理员权限保存，并已重新读取文件'
          : `hosts 已保存${result.backupPath ? `，原文件已备份到 ${result.backupPath}` : ''}`
        // 先释放保存标记，loadHosts 会跳过保存中的重入调用
        this.hostsSaving = false
        await this.loadHosts(true)
      } catch (error) {
        this.hostsError = `保存 hosts 失败：${error?.message || error || '未知错误'}`
      } finally {
        this.hostsSaving = false
      }
    },
    resetHostsEdit() {
      this.hostsContent = this.hostsOriginal
      this.hostsMessage = ''
      this.hostsError = ''
    },
    // ---------- 本机 IP ----------
    async loadIp() {
      if (this.ipLoading) return
      this.ipLoading = true
      this.ipError = ''
      try {
        const result = await window.electronAPI?.getLocalIpInfo?.()
        if (!result?.ok) {
          this.ipError = result?.error || '获取本机 IP 信息失败'
          return
        }
        this.ipInfo = result
      } catch (error) {
        this.ipError = `获取本机 IP 信息失败：${error?.message || error || '未知错误'}`
      } finally {
        this.ipLoading = false
      }
    },
    adapterIpText(adapter) {
      const ips = Array.isArray(adapter.ipv4) ? adapter.ipv4 : []
      const prefixes = Array.isArray(adapter.prefixLength) ? adapter.prefixLength : []
      if (!ips.length) return '未获取到 IPv4'
      return ips.map((ip, index) => (prefixes[index] ? `${ip}/${prefixes[index]}` : ip)).join(', ')
    },
    joinList(list) {
      if (!Array.isArray(list) || !list.length) return '—'
      return list.join(', ')
    }
  }
}
</script>

<template>
  <div class="page network-page">

    <div class="net-tabs">
      <button class="btn sm" :class="{ primary: activeTab === 'ping' }" type="button" @click="activeTab = 'ping'">Ping 测试</button>
      <button class="btn sm" :class="{ primary: activeTab === 'ports' }" type="button" @click="activeTab = 'ports'">端口检测</button>
      <button class="btn sm" :class="{ primary: activeTab === 'hosts' }" type="button" @click="activeTab = 'hosts'">Hosts 编辑</button>
      <button class="btn sm" :class="{ primary: activeTab === 'ip' }" type="button" @click="activeTab = 'ip'">本机 IP</button>
    </div>

    <!-- Ping -->
    <template v-if="activeTab === 'ping'">
      <section class="card net-card">
        <div class="net-card-head">
          <div>
            <h3>Ping 测试</h3>
            <p class="muted small">检测目标主机是否可达并统计延迟与丢包率</p>
          </div>
          <div class="row wrap">
            <label class="inline-number">
              <span class="muted small">次数</span>
              <input v-model.number="pingCount" class="input" type="number" min="1" max="20" />
            </label>
            <button class="btn primary" type="button" :disabled="pingLoading" @click="runPing()">
              {{ pingLoading ? '检测中…' : '开始 Ping' }}
            </button>
          </div>
        </div>
        <div class="tool-row">
          <input
            v-model="pingHost"
            class="input mono"
            placeholder="域名或 IP，例如：223.5.5.5 或 www.baidu.com"
            @keydown.enter.prevent="runPing()"
          />
        </div>
        <div v-if="pingHistory.length" class="chip-row">
          <span class="muted small">最近：</span>
          <button v-for="item in pingHistory" :key="item" class="chip" type="button" :disabled="pingLoading" @click="runPing(item)">{{ item }}</button>
        </div>
        <div v-if="pingError" class="notice error">{{ pingError }}</div>
        <template v-if="pingResult">
          <div class="stat-grid">
            <div class="stat-item">
              <span class="muted small">目标</span>
              <strong class="mono truncate" :title="pingResult.host">{{ pingResult.host }}</strong>
            </div>
            <div class="stat-item">
              <span class="muted small">接收</span>
              <strong class="mono">{{ pingResult.summary?.received ?? 0 }} / {{ pingResult.count }}</strong>
            </div>
            <div class="stat-item">
              <span class="muted small">丢包率</span>
              <strong class="mono">{{ pingLossText(pingResult.summary, pingResult.count) }}</strong>
            </div>
            <div class="stat-item">
              <span class="muted small">最小 / 平均 / 最大</span>
              <strong class="mono">
                {{ pingResult.summary?.minMs ?? '—' }} / {{ pingResult.summary?.avgMs ?? '—' }} / {{ pingResult.summary?.maxMs ?? '—' }} ms
              </strong>
            </div>
            <div class="stat-item">
              <span class="muted small">TTL</span>
              <strong class="mono">{{ pingResult.summary?.ttl ?? '—' }}</strong>
            </div>
          </div>
          <pre v-if="pingResult.output" class="net-output mono">{{ pingResult.output }}</pre>
        </template>
      </section>
    </template>

    <!-- 端口 -->
    <template v-else-if="activeTab === 'ports'">
      <section class="card net-card">
        <div class="net-card-head">
          <div>
            <h3>端口占用检测</h3>
            <p class="muted small">按端口号筛选本机 TCP/UDP 连接与监听记录；留空时显示全部监听端口</p>
          </div>
          <div class="row wrap">
            <input
              v-model="portFilter"
              class="input mono port-input"
              type="number"
              min="1"
              max="65535"
              placeholder="端口号，例如 8080"
              @keydown.enter.prevent="scanPorts"
            />
            <button class="btn primary" type="button" :disabled="portsLoading" @click="scanPorts">
              {{ portsLoading ? '读取中…' : '检测占用' }}
            </button>
          </div>
        </div>
        <div v-if="portsError" class="notice error">{{ portsError }}</div>
        <template v-if="portsResult">
          <div class="muted small">
            匹配 {{ portsResult.filtered ? portsResult.list.length : portsDisplay.length }} 条<template v-if="portsTruncated">（仅显示前 300 条）</template>，本机共 {{ portsResult.total }} 条连接记录
          </div>
          <div v-if="!portsDisplay.length" class="net-empty muted">没有找到对应的端口占用记录</div>
          <div v-else class="port-table scroll-area">
            <div class="port-head">
              <span>协议</span>
              <span>本地地址</span>
              <span>远程地址</span>
              <span>状态</span>
              <span>PID</span>
              <span>进程</span>
            </div>
            <div v-for="(row, index) in portsDisplay" :key="index" class="port-row">
              <span class="badge">{{ row.protocol }}</span>
              <span class="mono truncate" :title="row.local">{{ row.local }}</span>
              <span class="mono truncate" :title="row.foreign">{{ row.foreign || '—' }}</span>
              <span class="mono">{{ row.state || '—' }}</span>
              <span class="mono">{{ row.pid || '—' }}</span>
              <span class="mono truncate" :title="row.process">{{ row.process || '—' }}</span>
            </div>
          </div>
        </template>
      </section>

      <section class="card net-card">
        <div class="net-card-head">
          <div>
            <h3>端口连通性测试</h3>
            <p class="muted small">通过 TCP 连接测试目标主机端口是否可连通</p>
          </div>
        </div>
        <div class="tool-row">
          <input v-model="testHost" class="input mono" placeholder="主机，例如 127.0.0.1 或 8.8.8.8" @keydown.enter.prevent="runPortTest" />
          <input v-model="testPort" class="input mono port-input" type="number" min="1" max="65535" placeholder="端口，例如 443" @keydown.enter.prevent="runPortTest" />
          <button class="btn primary" type="button" :disabled="testLoading" @click="runPortTest">
            {{ testLoading ? '测试中…' : '测试连通性' }}
          </button>
        </div>
        <div v-if="testError" class="notice error">{{ testError }}</div>
        <div v-if="testResult" class="notice" :class="{ error: !testResult.ok }">
          <template v-if="testResult.ok">
            连通成功：{{ testResult.host }}:{{ testResult.port }}，耗时 {{ testResult.elapsedMs }} ms
          </template>
          <template v-else>
            无法连通：{{ testResult.host }}:{{ testResult.port }}，耗时 {{ testResult.elapsedMs }} ms（{{ testResult.error || '连接失败' }}）
          </template>
        </div>
      </section>
    </template>

    <!-- Hosts -->
    <template v-else-if="activeTab === 'hosts'">
      <section class="card net-card">
        <div class="net-card-head">
          <div>
            <h3>Hosts 编辑</h3>
            <p class="muted small" :title="hostsPath">{{ hostsPath || '读取系统 hosts 文件' }}</p>
          </div>
          <div class="row wrap">
            <span v-if="hostsLoaded" class="badge" :class="hostsWritable ? 'success' : 'warning'">
              {{ hostsWritable ? '可直接写入' : '保存需管理员权限' }}
            </span>
            <button class="btn" type="button" :disabled="hostsLoading || hostsSaving" @click="loadHosts()">
              {{ hostsLoading ? '读取中…' : '重新读取' }}
            </button>
            <button class="btn" type="button" :disabled="!hostsDirty || hostsSaving" @click="resetHostsEdit">撤销修改</button>
            <button class="btn primary" type="button" :disabled="!hostsLoaded || hostsSaving || !hostsDirty" @click="saveHosts">
              {{ hostsSaving ? '保存中…' : '保存 hosts' }}
            </button>
          </div>
        </div>
        <div v-if="hostsError" class="notice error">{{ hostsError }}</div>
        <div v-if="hostsMessage" class="notice">{{ hostsMessage }}</div>
        <div v-if="!hostsLoaded && hostsLoading" class="net-empty muted">正在读取 hosts 文件…</div>
        <template v-else>
          <textarea
            v-model="hostsContent"
            class="textarea hosts-editor mono"
            rows="18"
            spellcheck="false"
            placeholder="# hosts 文件内容"
          ></textarea>
          <div class="hosts-meta">
            <span class="muted small">已解析 {{ hostsEntries.length }} 条有效映射</span>
            <span class="muted small">保存前会自动备份原文件；修改 hosts 后可能需要刷新 DNS 缓存</span>
          </div>
          <div v-if="hostsEntries.length" class="hosts-entries scroll-area">
            <div v-for="entry in hostsEntries" :key="entry.line" class="hosts-entry">
              <span class="mono host-ip">{{ entry.ip }}</span>
              <span class="mono truncate">{{ entry.hosts.join('  ') }}</span>
              <span class="muted small">第 {{ entry.line }} 行</span>
            </div>
          </div>
        </template>
      </section>
    </template>

    <!-- 本机 IP -->
    <template v-else>
      <section class="card net-card">
        <div class="net-card-head">
          <div>
            <h3>本机 IP 信息</h3>
            <p class="muted small">查看主机名、网卡地址、网关与 DNS 配置</p>
          </div>
          <button class="btn" type="button" :disabled="ipLoading" @click="loadIp">
            {{ ipLoading ? '读取中…' : '刷新' }}
          </button>
        </div>
        <div v-if="ipError" class="notice error">{{ ipError }}</div>
        <div v-if="!ipInfo && ipLoading" class="net-empty muted">正在读取本机 IP 信息…</div>
        <template v-else-if="ipInfo">
          <div class="stat-grid">
            <div class="stat-item">
              <span class="muted small">主机名</span>
              <strong class="mono truncate">{{ ipInfo.hostname || '—' }}</strong>
            </div>
            <div class="stat-item">
              <span class="muted small">主要 IPv4</span>
              <strong class="mono">{{ ipInfo.primaryIp || '未获取到' }}</strong>
            </div>
          </div>
          <div class="adapters">
            <div v-for="(adapter, index) in ipInfo.adapters || []" :key="index" class="adapter-card">
              <div class="adapter-head">
                <strong class="truncate" :title="adapter.name">{{ adapter.name || '未命名网卡' }}</strong>
                <span class="badge" :class="adapter.status === 'Up' || adapter.status === '已连接' ? 'success' : ''">{{ adapter.status || '未知' }}</span>
              </div>
              <div class="adapter-desc muted small truncate" :title="adapter.description">{{ adapter.description || '—' }}</div>
              <div class="adapter-grid">
                <span class="muted small">IPv4</span>
                <span class="mono">{{ adapterIpText(adapter) }}</span>
                <span class="muted small">网关</span>
                <span class="mono">{{ joinList(adapter.gateway) }}</span>
                <span class="muted small">DNS</span>
                <span class="mono">{{ joinList(adapter.dns) }}</span>
                <span class="muted small">MAC</span>
                <span class="mono">{{ adapter.mac || '—' }}</span>
              </div>
            </div>
          </div>
          <div v-if="!ipInfo.adapters || !ipInfo.adapters.length" class="net-empty muted">没有检测到可用网络适配器</div>
        </template>
      </section>
    </template>
  </div>
</template>

<style scoped>
.network-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.net-tabs {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.net-card {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
}

.net-card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.net-card-head h3 {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 3px;
}

.net-card-head p {
  max-width: 720px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tool-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tool-row .input {
  flex: 1;
  min-width: 220px;
}

.inline-number {
  display: flex;
  align-items: center;
  gap: 6px;
}

.inline-number .input {
  width: 82px;
  flex: none;
  min-width: 0;
  text-align: center;
}

.port-input {
  width: 180px;
  flex: none;
  min-width: 0;
}

.chip-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.chip {
  padding: 3px 10px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--panel);
  color: var(--text-2);
  font-size: 11.5px;
  cursor: pointer;
  transition: border-color var(--transition), color var(--transition), background var(--transition);
}

.chip:hover:not(:disabled) {
  border-color: rgba(47, 111, 237, 0.35);
  background: var(--primary-soft);
  color: var(--primary);
}

.stat-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

.stat-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 128px;
  max-width: 100%;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.stat-item strong {
  font-size: 13px;
  font-weight: 600;
}

.net-output {
  max-height: 300px;
  margin: 0;
  padding: 12px 14px;
  overflow: auto;
  border-radius: 10px;
  background: #111827;
  color: #e5e7eb;
  font-size: 12px;
  line-height: 1.65;
  white-space: pre-wrap;
  word-break: break-all;
}

.net-empty {
  padding: 26px 12px;
  text-align: center;
  font-size: 12.5px;
}

.port-table {
  max-height: 420px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.port-head,
.port-row {
  display: grid;
  grid-template-columns: 64px minmax(150px, 1.2fr) minmax(150px, 1.2fr) 92px 68px minmax(100px, 140px);
  align-items: center;
  gap: 10px;
  padding: 8px 12px;
}

.port-head {
  position: sticky;
  top: 0;
  z-index: 1;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--text-2);
  background: var(--bg-soft);
  border-bottom: 1px solid var(--border);
}

.port-row {
  font-size: 12px;
  border-bottom: 1px dashed var(--border);
}

.port-row:last-child {
  border-bottom: none;
}

.port-row:hover {
  background: rgba(47, 111, 237, 0.035);
}

.hosts-editor {
  min-height: 320px;
  resize: vertical;
  font-size: 12.5px;
  line-height: 1.65;
}

.hosts-meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.hosts-entries {
  display: flex;
  flex-direction: column;
  max-height: 200px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
}

.hosts-entry {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 7px 12px;
  border-bottom: 1px dashed var(--border);
  font-size: 12px;
}

.hosts-entry:last-child {
  border-bottom: none;
}

.host-ip {
  width: 110px;
  flex: none;
  color: var(--primary);
}

.hosts-entry .muted {
  flex: none;
  color: var(--text-3);
}

.adapters {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
}

.adapter-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel);
  min-width: 0;
}

.adapter-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.adapter-head strong {
  font-size: 13px;
  font-weight: 600;
}

.adapter-desc {
  color: var(--text-3);
}

.adapter-grid {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 4px 8px;
  font-size: 12px;
  word-break: break-all;
}

@media (max-width: 860px) {
  .port-head {
    display: none;
  }

  .port-row {
    grid-template-columns: 1fr 1fr;
  }
}
</style>
