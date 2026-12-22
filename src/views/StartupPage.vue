<script>
import { showDialog } from '../utils/dialog'

const SERVICE_STATES = {
  Running: '运行中',
  Stopped: '已停止',
  Paused: '已暂停',
  'Start Pending': '启动中',
  'Stop Pending': '停止中',
  'Pause Pending': '暂停中',
  'Continue Pending': '恢复中'
}

const SERVICE_MODES = {
  Auto: '自动',
  Manual: '手动',
  Disabled: '已禁用',
  Boot: '引导启动',
  System: '系统启动'
}

export default {
  name: 'StartupPage',
  data() {
    return {
      activeTab: 'startup',
      startupItems: [],
      services: [],
      tasks: [],
      startupLoaded: false,
      servicesLoaded: false,
      tasksLoaded: false,
      loading: false,
      error: '',
      search: '',
      busyKey: ''
    }
  },
  computed: {
    filteredStartup() {
      const keyword = this.search.trim().toLowerCase()
      if (!keyword) return this.startupItems
      return this.startupItems.filter((item) =>
        [item.name, item.command, item.location, item.user].some((value) => String(value || '').toLowerCase().includes(keyword))
      )
    },
    filteredServices() {
      const keyword = this.search.trim().toLowerCase()
      if (!keyword) return this.services
      return this.services.filter((item) =>
        [item.name, item.displayName, item.state, item.startMode].some((value) => String(value || '').toLowerCase().includes(keyword))
      )
    },
    filteredTasks() {
      const keyword = this.search.trim().toLowerCase()
      if (!keyword) return this.tasks
      return this.tasks.filter((item) =>
        [item.name, item.path, item.state, item.author, item.description, item.actions, item.triggers].some((value) =>
          String(value || '').toLowerCase().includes(keyword)
        )
      )
    },
    searchPlaceholder() {
      if (this.activeTab === 'services') return '搜索服务名称或显示名称'
      if (this.activeTab === 'tasks') return '搜索计划任务名称、路径或命令'
      return '搜索启动项名称或命令'
    }
  },
  watch: {
    activeTab(value) {
      this.search = ''
      this.error = ''
      if (value === 'startup' && !this.startupLoaded) this.loadStartup()
      if (value === 'services' && !this.servicesLoaded) this.loadServices()
      if (value === 'tasks' && !this.tasksLoaded) this.loadTasks()
    }
  },
  mounted() {
    this.loadStartup()
  },
  methods: {
    async loadStartup() {
      this.loading = true
      this.error = ''
      try {
        const list = await window.electronAPI?.getStartupItems?.()
        if (Array.isArray(list)) {
          this.startupItems = list
          this.startupLoaded = true
        } else {
          this.startupItems = []
          this.error = list?.error || '读取启动项失败'
        }
      } catch {
        this.error = '读取启动项失败'
      } finally {
        this.loading = false
      }
    },
    async loadServices() {
      this.loading = true
      this.error = ''
      try {
        const list = await window.electronAPI?.getServices?.()
        if (Array.isArray(list)) {
          this.services = list
          this.servicesLoaded = true
        } else {
          this.services = []
          this.error = list?.error || '读取服务列表失败'
        }
      } catch {
        this.error = '读取服务列表失败'
      } finally {
        this.loading = false
      }
    },
    async loadTasks() {
      this.loading = true
      this.error = ''
      try {
        const result = await window.electronAPI?.getScheduledTasks?.()
        if (Array.isArray(result)) {
          this.tasks = result
          this.tasksLoaded = true
        } else {
          this.tasks = []
          this.error = result?.error || '读取计划任务失败'
        }
      } catch {
        this.error = '读取计划任务失败'
      } finally {
        this.loading = false
      }
    },
    refresh() {
      if (this.activeTab === 'startup') this.loadStartup()
      else if (this.activeTab === 'services') this.loadServices()
      else this.loadTasks()
    },
    serviceStateLabel(state) {
      return SERVICE_STATES[state] || state || '未知'
    },
    taskStateLabel(state) {
      const map = {
        Ready: '就绪',
        Running: '运行中',
        Disabled: '已禁用',
        Queued: '排队中',
        Unknown: '未知'
      }
      return map[state] || state || '未知'
    },
    async taskAction(task, action) {
      if (!task?.name || this.busyKey) return
      const labels = { run: '运行', enable: '启用', disable: '禁用', delete: '删除' }
      if (action === 'delete') {
        const confirmed = await showDialog({
          title: '删除计划任务',
          message: `确定删除计划任务「${task.path === '\\' ? '' : task.path}${task.name}」吗？该操作不可撤销，部分系统任务删除后可能影响系统功能。`,
          confirmText: '删除',
          cancelText: '取消'
        })
        if (!confirmed) return
      }
      this.busyKey = `task-${task.path}-${task.name}`
      try {
        const result = await window.electronAPI?.scheduledTaskAction?.({
          name: task.name,
          path: task.path,
          action
        })
        if (!result?.ok) {
          await showDialog({
            title: `${labels[action]}失败`,
            message: result?.error || '操作计划任务失败，可能需要管理员权限',
            confirmText: '知道了',
            cancelText: '关闭'
          })
          return
        }
        await this.loadTasks()
      } catch (error) {
        await showDialog({
          title: `${labels[action]}失败`,
          message: error?.message || '操作计划任务失败',
          confirmText: '知道了',
          cancelText: '关闭'
        })
      } finally {
        this.busyKey = ''
      }
    },
    serviceModeLabel(mode) {
      return SERVICE_MODES[mode] || mode || '未知'
    },
    async removeStartup(item) {
      if (!item?.canRemove || this.busyKey) return
      const confirmed = await showDialog({
        title: '移除启动项',
        message: `确定从系统中移除启动项「${item.name}」吗？该操作不可撤销。`,
        confirmText: '移除',
        cancelText: '取消'
      })
      if (!confirmed) return
      this.busyKey = `startup-${item.name}`
      try {
        // 传给 IPC 的必须是普通对象，直接传 Vue 响应式 Proxy 会导致结构化克隆失败
        const payload = {
          name: item.name,
          command: item.command,
          location: item.location,
          user: item.user
        }
        const result = await window.electronAPI?.removeStartupItem?.(payload)
        if (!result?.ok) {
          await showDialog({
            title: '移除失败',
            message: result?.error || '无法移除该启动项',
            confirmText: '知道了',
            cancelText: '关闭'
          })
          return
        }
        await this.loadStartup()
      } catch (error) {
        console.error('[Startup] 移除启动项异常:', error)
        await showDialog({
          title: '移除失败',
          message: `移除启动项时发生异常：${error?.message || error || '未知错误'}`,
          confirmText: '知道了',
          cancelText: '关闭'
        })
      } finally {
        this.busyKey = ''
      }
    },
    async serviceAction(service, action) {
      if (!service?.name || this.busyKey) return
      const labels = {
        start: '启动',
        stop: '停止',
        restart: '重启',
        auto: '设为自动启动',
        disabled: '设为禁用'
      }
      if (['stop', 'restart', 'disabled'].includes(action)) {
        const confirmed = await showDialog({
          title: `${labels[action]}服务`,
          message: `确定要${labels[action]}服务「${service.displayName || service.name}」吗？部分系统服务停止后可能影响系统功能。`,
          confirmText: labels[action],
          cancelText: '取消'
        })
        if (!confirmed) return
      }
      this.busyKey = `service-${service.name}`
      try {
        const result = await window.electronAPI?.serviceAction?.(service.name, action)
        if (!result?.ok) {
          await showDialog({
            title: `${labels[action]}失败`,
            message: result?.error || '操作失败，部分服务需要管理员权限',
            confirmText: '知道了',
            cancelText: '取消'
          })
          return
        }
        await this.loadServices()
      } finally {
        this.busyKey = ''
      }
    }
  }
}
</script>

<template>
  <div class="page">

    <div class="startup-toolbar">
      <input v-model="search" class="input startup-search" :placeholder="searchPlaceholder" />

      <div class="startup-tabs">
        <button
          class="btn sm"
          :class="{ primary: activeTab === 'startup' }"
          type="button"
          @click="activeTab = 'startup'"
        >开机启动项</button>
        <button
          class="btn sm"
          :class="{ primary: activeTab === 'services' }"
          type="button"
          @click="activeTab = 'services'"
        >系统服务</button>
        <button
          class="btn sm"
          :class="{ primary: activeTab === 'tasks' }"
          type="button"
          @click="activeTab = 'tasks'"
        >计划任务</button>
      <button class="btn sm" type="button" :disabled="loading || Boolean(busyKey)" @click="refresh">{{ loading ? '读取中…' : busyKey ? '处理中…' : '刷新' }}</button>

      </div>

    </div>

    <div v-if="error" class="notice error">{{ error }}</div>

    <section v-if="activeTab === 'startup'" class="card startup-card">
      <div class="startup-head">
        <span class="startup-name">名称</span>
        <span class="startup-command">启动命令</span>
        <span class="startup-location">来源</span>
        <span class="startup-action"></span>
      </div>
      <div v-if="loading && !startupLoaded" class="startup-empty muted">正在读取启动项…</div>
      <div v-else-if="!filteredStartup.length" class="startup-empty muted">没有找到启动项</div>
      <div v-for="item in filteredStartup" :key="`${item.name}-${item.location}`" class="startup-row">
        <div class="startup-name">
          <strong class="truncate" :title="item.name">{{ item.name }}</strong>
          <span class="muted small truncate" :title="item.user">{{ item.user || '当前用户' }}</span>
        </div>
        <span class="startup-command mono truncate" :title="item.command">{{ item.command || '—' }}</span>
        <span class="startup-location mono truncate" :title="item.location">{{ item.location || '—' }}</span>
        <span class="startup-action">
          <button
            class="btn sm danger"
            type="button"
            :disabled="!item.canRemove || Boolean(busyKey)"
            :title="!item.canRemove ? '该位置暂不支持移除' : busyKey ? '正在处理其他操作，请稍候' : '从系统中移除该启动项'"
            @click="removeStartup(item)"
          >移除</button>
        </span>
      </div>
    </section>

    <section v-else-if="activeTab === 'services'" class="card startup-card">
      <div class="service-head">
        <span class="service-name">服务</span>
        <span class="service-state">状态</span>
        <span class="service-mode">启动方式</span>
        <span class="service-actions">操作</span>
      </div>
      <div v-if="loading && !servicesLoaded" class="startup-empty muted">正在读取系统服务…</div>
      <div v-else-if="!filteredServices.length" class="startup-empty muted">没有找到服务</div>
      <div v-for="service in filteredServices" :key="service.name" class="service-row">
        <div class="service-name">
          <strong class="truncate" :title="service.displayName">{{ service.displayName || service.name }}</strong>
          <span class="muted small mono truncate" :title="service.name">{{ service.name }}<template v-if="service.pid"> · PID {{ service.pid }}</template></span>
        </div>
        <span class="service-state">
          <span class="badge" :class="service.state === 'Running' ? 'success' : service.state === 'Stopped' ? '' : 'warning'">
            {{ serviceStateLabel(service.state) }}
          </span>
        </span>
        <span class="service-mode">{{ serviceModeLabel(service.startMode) }}</span>
        <span class="service-actions">
          <button
            class="btn sm"
            type="button"
            :disabled="Boolean(busyKey) || service.state === 'Running'"
            @click="serviceAction(service, 'start')"
          >启动</button>
          <button
            class="btn sm"
            type="button"
            :disabled="Boolean(busyKey) || service.state === 'Stopped'"
            @click="serviceAction(service, 'stop')"
          >停止</button>
          <button
            class="btn sm"
            type="button"
            :disabled="Boolean(busyKey)"
            @click="serviceAction(service, 'restart')"
          >重启</button>
          <button
            class="btn sm"
            type="button"
            :disabled="Boolean(busyKey) || service.startMode === 'Auto'"
            @click="serviceAction(service, 'auto')"
          >自动</button>
          <button
            class="btn sm danger"
            type="button"
            :disabled="Boolean(busyKey) || service.startMode === 'Disabled'"
            @click="serviceAction(service, 'disabled')"
          >禁用</button>
        </span>
      </div>
    </section>

    <section v-else class="card startup-card">
      <div class="task-head">
        <span>任务</span>
        <span>状态</span>
        <span>触发器</span>
        <span class="task-actions-head">操作</span>
      </div>
      <div v-if="loading && !tasksLoaded" class="startup-empty muted">正在读取计划任务…</div>
      <div v-else-if="!filteredTasks.length" class="startup-empty muted">没有找到计划任务</div>
      <div v-for="task in filteredTasks" :key="`${task.path}${task.name}`" class="task-row">
        <div class="task-name">
          <strong class="truncate" :title="task.name">{{ task.name }}</strong>
          <span class="muted small mono truncate" :title="`${task.path}${task.name}`">
            {{ task.path }}<template v-if="task.actions"> · {{ task.actions }}</template>
          </span>
        </div>
        <span class="task-state">
          <span
            class="badge"
            :class="task.state === 'Running' ? 'success' : task.state === 'Disabled' ? 'danger' : task.state === 'Queued' ? 'warning' : ''"
          >{{ taskStateLabel(task.state) }}</span>
        </span>
        <span class="task-triggers mono truncate" :title="task.triggers">{{ task.triggers || '—' }}</span>
        <span class="task-actions">
          <button
            class="btn sm"
            type="button"
            :disabled="Boolean(busyKey) || task.state === 'Running' || task.state === 'Disabled'"
            title="立即运行一次"
            @click="taskAction(task, 'run')"
          >运行</button>
          <button
            v-if="task.state === 'Disabled'"
            class="btn sm"
            type="button"
            :disabled="Boolean(busyKey)"
            @click="taskAction(task, 'enable')"
          >启用</button>
          <button
            v-else
            class="btn sm"
            type="button"
            :disabled="Boolean(busyKey)"
            @click="taskAction(task, 'disable')"
          >禁用</button>
          <button
            class="btn sm danger"
            type="button"
            :disabled="Boolean(busyKey)"
            @click="taskAction(task, 'delete')"
          >删除</button>
        </span>
      </div>
    </section>
  </div>
</template>

<style scoped>
.startup-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.startup-tabs {
  display: flex;
  gap: 6px;
}

.startup-search {
  width: min(320px, 100%);
}

.startup-card {
  overflow: hidden;
}

.startup-head,
.startup-row {
  display: grid;
  grid-template-columns: 190px minmax(220px, 1.4fr) minmax(160px, 1fr) 80px;
  align-items: center;
  gap: 12px;
  padding: 11px 16px;
}

.startup-head,
.service-head {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-2);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(248, 250, 252, 0.4));
  border-bottom: 1px solid var(--border);
}

.startup-row,
.service-row {
  border-bottom: 1px dashed var(--border);
  transition: background 220ms ease;
}

.startup-row:hover,
.service-row:hover {
  background: rgba(47, 111, 237, 0.035);
}

.startup-row:last-child,
.service-row:last-child {
  border-bottom: none;
}

.startup-name,
.service-name {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.startup-name strong,
.service-name strong {
  font-size: 13px;
  font-weight: 500;
}

.startup-command,
.startup-location {
  font-size: 11.5px;
  color: var(--text-2);
}

.startup-action {
  display: flex;
  justify-content: flex-end;
}

.startup-empty {
  padding: 28px 16px;
  text-align: center;
  font-size: 12.5px;
}

.service-head,
.service-row {
  display: grid;
  grid-template-columns: minmax(200px, 1.6fr) 96px 92px minmax(260px, auto);
  align-items: center;
  gap: 12px;
  padding: 11px 16px;
}

.service-state {
  font-size: 12px;
}

.service-mode {
  font-size: 12px;
  color: var(--text-2);
}

.service-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: wrap;
}

.task-head,
.task-row {
  display: grid;
  grid-template-columns: minmax(220px, 1.6fr) 88px minmax(160px, 1fr) minmax(200px, auto);
  align-items: center;
  gap: 12px;
  padding: 11px 16px;
}

.task-head {
  font-size: 12px;
  font-weight: 500;
  color: var(--text-2);
  background: linear-gradient(180deg, rgba(248, 250, 252, 0.95), rgba(248, 250, 252, 0.4));
  border-bottom: 1px solid var(--border);
}

.task-row {
  border-bottom: 1px dashed var(--border);
  transition: background 220ms ease;
}

.task-row:hover {
  background: rgba(47, 111, 237, 0.035);
}

.task-row:last-child {
  border-bottom: none;
}

.task-name {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.task-name strong {
  font-size: 13px;
  font-weight: 500;
}

.task-state {
  font-size: 12px;
}

.task-triggers {
  font-size: 11.5px;
  color: var(--text-2);
}

.task-actions-head {
  text-align: right;
}

.task-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: wrap;
}

@media (max-width: 900px) {
  .startup-head {
    display: none;
  }

  .startup-row {
    grid-template-columns: 1fr;
    gap: 6px;
  }

  .service-head {
    display: none;
  }

  .service-row {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .service-actions {
    justify-content: flex-start;
  }

  .task-head {
    display: none;
  }

  .task-row {
    grid-template-columns: 1fr;
    gap: 8px;
  }

  .task-actions {
    justify-content: flex-start;
  }
}
</style>
