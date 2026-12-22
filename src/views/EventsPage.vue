<script>
import { formatEventFrequency, formatTriggerMode, getEventActions } from '../utils/events'
import { showDialog } from '../utils/dialog'

export default {
  name: 'EventsPage',
  props: {
    diaries: { type: Array, default: () => [] }
  },
  emits: ['new-event', 'open-smtp', 'open-detail', 'edit-event', 'remove-event'],
  data() {
    return {
      busy: false,
      notice: ''
    }
  },
  computed: {
    sortedEvents() {
      return this.diaries.slice().sort((a, b) => String(a.time).localeCompare(String(b.time)))
    }
  },
  methods: {
    formatEventFrequency,
    formatTriggerMode,
    actionCount(event) {
      return getEventActions(event).length
    },
    async exportEvents() {
      if (this.busy) return
      const api = window.electronAPI
      if (!api?.exportEvents) {
        this.notice = '当前环境不支持导出事件配置'
        return
      }
      this.busy = true
      this.notice = ''
      try {
        const result = await api.exportEvents()
        if (!result || result.canceled) return
        if (!result.ok) {
          await showDialog({ title: '导出失败', message: result.error || '导出事件配置失败', confirmText: '知道了', cancelText: '关闭' })
          return
        }
        this.notice = `已导出 ${result.count} 个事件到 ${result.path}`
      } catch (error) {
        await showDialog({ title: '导出失败', message: error?.message || '导出事件配置失败', confirmText: '知道了', cancelText: '关闭' })
      } finally {
        this.busy = false
      }
    },
    async importEvents() {
      if (this.busy) return
      const api = window.electronAPI
      if (!api?.importEvents) {
        this.notice = '当前环境不支持导入事件配置'
        return
      }
      const confirmed = await showDialog({
        title: '导入事件配置',
        message: '导入将覆盖当前全部事件配置（触发日志保留），是否继续选择配置文件？',
        confirmText: '选择文件',
        cancelText: '取消'
      })
      if (!confirmed) return
      this.busy = true
      this.notice = ''
      try {
        const result = await api.importEvents()
        if (!result || result.canceled) return
        if (!result.ok) {
          await showDialog({ title: '导入失败', message: result.error || '导入事件配置失败', confirmText: '知道了', cancelText: '关闭' })
          return
        }
        this.notice = `已导入 ${result.count} 个事件`
      } catch (error) {
        await showDialog({ title: '导入失败', message: error?.message || '导入事件配置失败', confirmText: '知道了', cancelText: '关闭' })
      } finally {
        this.busy = false
      }
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div class="btn-group">
        <button class="btn" type="button" :disabled="busy" @click="exportEvents">导出配置</button>
        <button class="btn" type="button" :disabled="busy" @click="importEvents">导入配置</button>
        <button class="btn" type="button" @click="$emit('open-smtp')">邮件配置</button>
        <button class="btn primary" type="button" @click="$emit('new-event')">新增事件</button>
      </div>
    </div>

    <div v-if="notice" class="notice">{{ notice }}</div>

    <div v-if="!sortedEvents.length" class="card">
      <div class="empty">
        <span>还没有事件</span>
        <button class="btn sm primary" type="button" @click="$emit('new-event')">创建第一个事件</button>
      </div>
    </div>

    <div v-else class="event-grid">
      <article
        v-for="event in sortedEvents"
        :key="event.id"
        class="card hoverable event-card"
        :class="{ disabled: !event.enabled }"
        role="button"
        tabindex="0"
        @click="$emit('open-detail', event)"
        @keydown.enter.self.prevent="$emit('open-detail', event)"
        @keydown.space.self.prevent="$emit('open-detail', event)"
      >
        <div class="event-top">
          <div class="event-title-wrap">
            <span class="event-state-dot" :class="{ on: event.enabled }"></span>
            <div class="event-title truncate" :title="event.title">{{ event.title }}</div>
          </div>
          <span class="badge" :class="event.enabled ? 'success' : 'danger'">
            {{ event.enabled ? '已启用' : '已结束' }}
          </span>
        </div>

        <div class="event-time-row">
          <span class="event-time-label">触发时间</span>
          <span class="event-time mono">{{ event.time }}</span>
        </div>

        <div class="event-tags">
          <span class="badge">{{ formatEventFrequency(event) }}</span>
          <span class="badge">{{ formatTriggerMode(event.triggerMode) }}</span>
          <span v-if="event.email" class="badge primary">邮件</span>
          <span v-if="event.soundCount" class="badge">提示音 ×{{ event.soundCount }}</span>
        </div>

        <div class="event-foot">
          <span class="muted small event-meta">
            {{ actionCount(event) ? `${actionCount(event)} 个动作` : '无附加动作' }}
            <template v-if="event.lastTriggeredAt"> · 最近触发 {{ event.lastTriggeredAt }}</template>
          </span>
          <div class="row event-actions" @click.stop>
            <button class="btn sm" type="button" @click="$emit('edit-event', event)">编辑</button>
            <button class="btn sm danger" type="button" @click="$emit('remove-event', event.id)">删除</button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped>
.event-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
  gap: 16px;
}

.event-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  cursor: pointer;
  overflow: hidden;
}

.event-card::before {
  content: "";
  position: absolute;
  left: 0;
  top: 14px;
  bottom: 14px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--primary);
  transform: scaleY(0);
  transform-origin: top;
  transition: transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
}

.event-card:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

.event-card:hover::before {
  transform: scaleY(1);
}

.event-card.disabled {
  opacity: 0.62;
}

.event-card.disabled::before {
  background: var(--border-strong);
}

.event-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.event-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.event-state-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #c2c8d0;
  transition: background 240ms ease, box-shadow 240ms ease;
}

.event-state-dot.on {
  background: var(--success);
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.14);
}

.event-title {
  font-size: 15px;
  font-weight: 600;
  min-width: 0;
}

.event-time-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  transition: border-color 240ms ease, background 240ms ease;
}

.event-card:hover .event-time-row {
  border-color: rgba(47, 111, 237, 0.24);
  background: rgba(47, 111, 237, 0.035);
}

.event-time-label {
  font-size: 11.5px;
  color: var(--text-3);
}

.event-time {
  font-size: 26px;
  font-weight: 600;
  color: var(--primary);
  line-height: 1;
  font-variant-numeric: tabular-nums;
}

.event-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.event-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}

.event-actions {
  gap: 6px;
  flex: none;
}

.event-meta {
  color: var(--text-3);
}

.small {
  font-size: 11px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
