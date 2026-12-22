<script>
import { formatBytes } from '../utils/format'
import { showDialog } from '../utils/dialog'

const AUTO_REFRESH_MS = 5000

export default {
  name: 'ProcessPage',
  data() {
    return {
      list: [],
      total: 0,
      totalMemory: 0,
      freeMemory: 0,
      cpuCount: 0,
      sampledAt: '',
      sortBy: 'cpu',
      keyword: '',
      loading: false,
      loaded: false,
      error: '',
      autoRefresh: false,
      autoTimer: null,
      killingPid: 0
    }
  },
  computed: {
    filteredList() {
      const keyword = this.keyword.trim().toLowerCase()
      if (!keyword) return this.list
      return this.list.filter((item) =>
        [item.name, item.pid, item.path].some((value) => String(value ?? '').toLowerCase().includes(keyword))
      )
    },
    memoryUsed() {
      return Math.max(0, Number(this.totalMemory) - Number(this.freeMemory))
    },
    memoryPercent() {
      if (!this.totalMemory) return 0
      return Math.min(100, Math.round((this.memoryUsed / this.totalMemory) * 100))
    },
    sampledAtText() {
      if (!this.sampledAt) return ''
      const date = new Date(this.sampledAt)
      if (!Number.isFinite(date.getTime())) return ''
      const pad = (value) => String(value).padStart(2, '0')
      return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    }
  },
  mounted() {
    this.load()
  },
  beforeUnmount() {
    this.stopAutoRefresh()
  },
  methods: {
    formatBytes,
    formatCpu(value) {
      const num = Number(value) || 0
      return num >= 10 ? num.toFixed(0) : num.toFixed(1)
    },
    formatStartTime(value) {
      if (!value) return '—'
      const date = new Date(value)
      if (!Number.isFinite(date.getTime())) return '—'
      const pad = (v) => String(v).padStart(2, '0')
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    },
    async load({ silent = false } = {}) {
      if (this.loading) return
      const api = window.electronAPI
      if (!api?.getProcessList) {
        this.error = '当前环境不支持进程管理'
        return
      }
      this.loading = true
      if (!silent) this.error = ''
      try {
        const result = await api.getProcessList({ sortBy: this.sortBy })
        if (!result?.ok) {
          this.error = result?.error || '读取进程列表失败'
          return
        }
        this.list = Array.isArray(result.list) ? result.list : []
        this.total = Number(result.total) || this.list.length
        this.totalMemory = Number(result.totalMemory) || 0
        this.freeMemory = Number(result.freeMemory) || 0
        this.cpuCount = Number(result.cpuCount) || 0
        this.sampledAt = result.sampledAt || ''
        this.loaded = true
        this.error = ''
      } catch (error) {
        this.error = `读取进程列表失败：${error?.message || error || '未知错误'}`
      } finally {
        this.loading = false
      }
    },
    changeSort(sortBy) {
      if (this.sortBy === sortBy && this.loaded) return
      this.sortBy = sortBy
      this.load()
    },
    toggleAutoRefresh() {
      if (this.autoRefresh) {
        this.stopAutoRefresh()
      } else {
        this.autoRefresh = true
        this.autoTimer = setInterval(() => {
          if (!this.loading) this.load({ silent: true })
        }, AUTO_REFRESH_MS)
      }
    },
    stopAutoRefresh() {
      this.autoRefresh = false
      if (this.autoTimer) {
        clearInterval(this.autoTimer)
        this.autoTimer = null
      }
    },
    async killProcess(proc) {
      if (!proc || proc.protected || this.killingPid) return
      const confirmed = await showDialog({
        title: '结束进程',
        message: `确定结束进程「${proc.name}」(PID ${proc.pid}) 吗？未保存的数据可能丢失。`,
        confirmText: '结束进程',
        cancelText: '取消'
      })
      if (!confirmed) return
      this.killingPid = proc.pid
      try {
        const result = await window.electronAPI?.killProcess?.(proc.pid)
        if (!result?.ok) {
          await showDialog({
            title: '结束失败',
            message: result?.error || '结束进程失败，可能需要管理员权限',
            confirmText: '知道了',
            cancelText: '关闭'
          })
          return
        }
        await this.load({ silent: true })
      } catch (error) {
        await showDialog({
          title: '结束失败',
          message: error?.message || '结束进程时发生异常',
          confirmText: '知道了',
          cancelText: '关闭'
        })
      } finally {
        this.killingPid = 0
      }
    }
  }
}
</script>

<template>
  <div class="page process-page">
    <div class="page-title">
      
      <div class="row wrap">
        <button class="btn sm" :class="{ primary: sortBy === 'cpu' }" type="button" @click="changeSort('cpu')">CPU 排序</button>
        <button class="btn sm" :class="{ primary: sortBy === 'memory' }" type="button" @click="changeSort('memory')">内存排序</button>
        <button class="btn sm" :class="{ primary: autoRefresh }" type="button" @click="toggleAutoRefresh">
          {{ autoRefresh ? '自动刷新：开' : '自动刷新：关' }}
        </button>
        <button class="btn sm primary" type="button" :disabled="loading" @click="load()">
          {{ loading ? '刷新中…' : '刷新' }}
        </button>
      </div>
          <div class="proc-summary card">
      <div class="summary-item">
        <span class="summary-label">进程总数</span>
        <strong class="mono">{{ total }}</strong>
      </div>
      <div class="summary-item">
        <span class="summary-label">CPU 核心</span>
        <strong class="mono">{{ cpuCount || '—' }}</strong>
      </div>
      <div class="summary-item wide">
        <div class="summary-memory-head">
          <span class="summary-label">内存占用</span>
          <strong class="mono">{{ formatBytes(memoryUsed) }} / {{ formatBytes(totalMemory) }}（{{ memoryPercent }}%）</strong>
        </div>
        <div class="summary-bar"><i :style="{ width: memoryPercent + '%' }"></i></div>
      </div>
    </div>
    </div>



    <div v-if="error" class="notice error">{{ error }}</div>

    <div class="proc-toolbar">
      <input v-model="keyword" class="input proc-search" type="search" placeholder="搜索进程名、PID 或路径" />
      <span class="muted small">
        显示 {{ filteredList.length }} / {{ total }} 个进程<template v-if="sampledAtText"> · 采样于 {{ sampledAtText }}</template>
      </span>
    </div>

    <section class="card proc-card">
      <div class="proc-head">
        <span>进程</span>
        <span>PID</span>
        <span>CPU</span>
        <span>内存</span>
        <span>线程 / 句柄</span>
        <span>启动时间</span>
        <span class="proc-action-head">操作</span>
      </div>
      <div v-if="loading && !loaded" class="proc-empty muted">正在读取进程列表…</div>
      <div v-else-if="!filteredList.length" class="proc-empty muted">{{ keyword ? '没有找到匹配的进程' : '暂无进程数据' }}</div>
      <div v-else class="proc-body scroll-area">
        <div v-for="proc in filteredList" :key="proc.pid" class="proc-row">
          <div class="proc-name">
            <strong class="truncate" :title="proc.name">{{ proc.name }}</strong>
            <span class="muted small mono truncate" :title="proc.path">{{ proc.path || '—' }}</span>
          </div>
          <span class="mono proc-pid">{{ proc.pid }}</span>
          <div class="proc-cpu">
            <span class="mono">{{ formatCpu(proc.cpuPercent) }}%</span>
            <i><b :style="{ width: Math.min(100, Number(proc.cpuPercent) || 0) + '%' }"></b></i>
          </div>
          <span class="mono proc-memory">{{ formatBytes(proc.memory) }}</span>
          <span class="mono proc-small">{{ proc.threads }} / {{ proc.handles }}</span>
          <span class="mono proc-small">{{ formatStartTime(proc.startTime) }}</span>
          <span class="proc-action">
            <button
              class="btn sm danger"
              type="button"
              :disabled="proc.protected || Boolean(killingPid)"
              :title="proc.protected ? '系统核心进程或工具箱自身进程，无法结束' : '结束该进程'"
              @click="killProcess(proc)"
            >{{ killingPid === proc.pid ? '结束中…' : '结束' }}</button>
          </span>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.process-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.proc-summary {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 14px 18px;
  flex-wrap: wrap;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 96px;
}

.summary-item.wide {
  flex: 1;
  min-width: 240px;
}

.summary-label {
  font-size: 11.5px;
  color: var(--text-3);
}

.summary-item strong {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}

.summary-memory-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.summary-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.summary-bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #6ba1ff, var(--primary));
  transition: width 240ms ease;
}

.proc-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.proc-search {
  width: min(340px, 100%);
  height: 36px;
}

.proc-card {
  overflow: hidden;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.proc-head,
.proc-row {
  display: grid;
  grid-template-columns: minmax(200px, 1.8fr) 78px 130px 98px 100px 104px 76px;
  align-items: center;
  gap: 12px;
  padding: 10px 16px;
}

.proc-head {
  flex: none;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-2);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(248, 250, 252, 0.4));
  border-bottom: 1px solid var(--border);
}

.proc-body {
  overflow-y: auto;
  max-height: calc(100vh - 320px);
}

.proc-row {
  border-bottom: 1px dashed var(--border);
  transition: background 200ms ease;
}

.proc-row:hover {
  background: rgba(47, 111, 237, 0.035);
}

.proc-row:last-child {
  border-bottom: none;
}

.proc-name {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.proc-name strong {
  font-size: 13px;
  font-weight: 500;
}

.proc-name small {
  font-size: 11px;
  color: var(--text-3);
}

.proc-pid {
  font-size: 12px;
  color: var(--text-2);
}

.proc-cpu {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 12px;
}

.proc-cpu i {
  display: block;
  height: 4px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.proc-cpu b {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #6ba1ff, var(--primary));
}

.proc-memory {
  font-size: 12px;
  color: var(--text);
}

.proc-small {
  font-size: 11.5px;
  color: var(--text-2);
}

.proc-action-head {
  text-align: right;
}

.proc-action {
  display: flex;
  justify-content: flex-end;
}

.proc-empty {
  padding: 32px 16px;
  text-align: center;
  font-size: 12.5px;
}

@media (max-width: 1000px) {
  .proc-head {
    display: none;
  }

  .proc-row {
    grid-template-columns: 1fr auto;
    gap: 6px 12px;
  }

  .proc-name {
    grid-column: 1 / -1;
  }

  .proc-action {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}
</style>
