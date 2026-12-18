<script>
import { formatEventFrequency, formatTriggerMode, getEventActions, formatActionLabel } from '../utils/events'
import LogDetailModal from '../components/LogDetailModal.vue'

export default {
  name: 'EventDetailPage',
  components: { LogDetailModal },
  props: {
    event: { type: Object, default: null },
    logs: { type: Array, default: () => [] }
  },
  emits: ['back', 'trigger', 'edit', 'clear-logs'],
  data() {
    return {
      logDetailOpen: false,
      selectedLog: null
    }
  },
  computed: {
    actions() {
      return getEventActions(this.event)
    },
    sortedLogs() {
      return this.logs
        .slice()
        .sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')))
    },
    frequencyDetail() {
      const event = this.event
      if (!event) return ''
      if (event.frequency === 'date' || event.frequency === 'once') return event.date || '未指定日期'
      if (event.frequency === 'weekly') {
        const weekdays = Array.isArray(event.weekdays) ? event.weekdays : []
        return weekdays.length ? `${formatEventFrequency(event)}（${weekdays.map((d) => `周${'日一二三四五六'[Number(d) % 7]}`).join('、')}）` : formatEventFrequency(event)
      }
      return formatEventFrequency(event)
    }
  },
  methods: {
    formatEventFrequency,
    formatTriggerMode,
    formatActionLabel,
    waitUnitLabel(action) {
      return action?.unit === 's' ? '秒' : '毫秒'
    },
    openLogDetail(log) {
      if (!log) return
      this.selectedLog = log
      this.logDetailOpen = true
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div class="row">
        <button class="btn" type="button" @click="$emit('back')">返回事件列表</button>
        <h2>{{ event ? event.title : '事件不存在' }}</h2>
      </div>
      <div v-if="event" class="btn-group">
        <button class="btn" type="button" @click="$emit('edit')">编辑</button>
        <button class="btn primary" type="button" @click="$emit('trigger')">手动触发</button>
      </div>
    </div>

    <div v-if="!event" class="card">
      <div class="empty">该事件可能已被删除</div>
    </div>

    <template v-else>
      <div class="card detail-card">
        <div class="card-header">
          <span class="card-title">事件参数</span>
          <span class="badge" :class="event.enabled ? 'success' : 'danger'">
            {{ event.enabled ? '已启用' : '已结束' }}
          </span>
        </div>
        <div class="card-body detail-grid">
          <div class="detail-item"><span>标题</span><strong>{{ event.title }}</strong></div>
          <div class="detail-item"><span>提醒时间</span><strong class="mono">{{ event.time }}</strong></div>
          <div class="detail-item"><span>重复方式</span><strong>{{ frequencyDetail }}</strong></div>
          <div class="detail-item"><span>触发方式</span><strong>{{ formatTriggerMode(event.triggerMode) }}</strong></div>
          <div class="detail-item"><span>提示音</span><strong>{{ event.soundCount ? `${event.soundCount} 次` : '关闭' }}</strong></div>
          <div class="detail-item"><span>提示音文件</span><strong class="truncate">{{ event.soundFile || '系统提示音' }}</strong></div>
          <div class="detail-item"><span>邮件提醒</span><strong>{{ event.email ? '开启' : '关闭' }}</strong></div>
          <div class="detail-item"><span>最近触发</span><strong>{{ event.lastTriggeredAt || '尚未触发' }}</strong></div>
        </div>
      </div>

      <div class="card detail-card">
        <div class="card-header"><span class="card-title">触发动作</span></div>
        <div class="card-body">
          <div v-if="!actions.length" class="empty">暂无附加动作</div>
          <div v-else class="action-list">
            <div v-for="(action, index) in actions" :key="index" class="action-row">
              <span class="badge primary">{{ index + 1 }}</span>
              <span class="action-type">{{ formatActionLabel(action) }}</span>
              <span
                class="action-value mono truncate"
                :title="action.type === 'wait' ? `${action.value} ${waitUnitLabel(action)}` : action.value"
              >
                {{ action.type === 'wait' ? `${action.value} ${waitUnitLabel(action)}` : action.value }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div class="card detail-card">
        <div class="card-header">
          <span class="card-title">触发记录</span>
          <div class="log-header-actions">
            <span class="muted small">最多保留最近 50 条</span>
            <button
              v-if="sortedLogs.length"
              class="btn sm danger"
              type="button"
              @click="$emit('clear-logs')"
            >
              清空记录
            </button>
          </div>
        </div>
        <div class="card-body">
          <div v-if="!sortedLogs.length" class="empty">暂无触发记录，可点击右上角「手动触发」测试</div>
          <div v-else class="log-list">
            <div
              v-for="log in sortedLogs"
              :key="log.id"
              class="log-item clickable"
              :class="{ failed: log.failed }"
              title="查看运行状态记录"
              role="button"
              tabindex="0"
              @click="openLogDetail(log)"
              @keydown.enter.prevent="openLogDetail(log)"
              @keydown.space.prevent="openLogDetail(log)"
            >
              <div class="log-row">
                <span class="log-dot" :class="[log.source === 'click' ? 'manual' : log.source === 'condition' ? 'condition' : '', log.failed ? 'failed' : '']"></span>
                <span class="mono log-time">{{ log.at }}</span>
                <span class="log-title truncate">{{ log.title || event.title }}</span>
                <span v-if="log.failed" class="badge danger">执行异常</span>
                <span class="log-source badge" :class="log.source === 'click' ? 'primary' : log.source === 'condition' ? 'warning' : 'success'">
                  {{ log.source === 'click' ? '手动触发' : log.source === 'condition' ? '条件触发' : '定时触发' }}
                </span>
              </div>
              <pre v-if="log.detail" class="log-detail mono">{{ log.detail }}</pre>
            </div>
          </div>
        </div>
      </div>
    </template>
    <LogDetailModal v-model:open="logDetailOpen" :log="selectedLog" />
  </div>
</template>

<style scoped>
.detail-card {
  margin-bottom: 16px;
}

.log-header-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.log-item.clickable {
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
}

.log-item.clickable:hover {
  border-color: rgba(47, 111, 237, 0.35);
  box-shadow: 0 4px 14px -10px rgba(47, 111, 237, 0.6);
}

.log-item.clickable:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

.detail-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  transition: border-color 220ms ease, background 220ms ease;
}

.detail-item:hover {
  border-color: rgba(47, 111, 237, 0.24);
  background: rgba(47, 111, 237, 0.03);
}

.detail-item span {
  font-size: 11px;
  color: var(--text-3);
}

.detail-item strong {
  font-size: 13px;
  font-weight: 500;
  user-select: text;
}

.action-list,
.log-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.action-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  transition: border-color 220ms ease, background 220ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.action-row:hover {
  border-color: rgba(47, 111, 237, 0.24);
  background: rgba(47, 111, 237, 0.03);
  transform: translateX(2px);
}

.action-type {
  flex: none;
  font-size: 12px;
  color: var(--text-2);
}

.action-value {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  user-select: text;
}

.log-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.log-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  transition: border-color 220ms ease, background 220ms ease;
}

.log-item:hover {
  border-color: rgba(47, 111, 237, 0.24);
}

.log-item.failed {
  border-color: rgba(239, 68, 68, 0.25);
  background: rgba(239, 68, 68, 0.03);
}

.log-detail {
  margin: 2px 0 0 16px;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text-2);
  font-size: 11px;
  line-height: 1.6;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 150px;
  overflow: auto;
  user-select: text;
}

.log-dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.12);
}

.log-dot.manual {
  background: var(--primary);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.12);
}

.log-dot.failed {
  background: #ef4444;
  box-shadow: 0 0 0 3px rgba(239, 68, 68, 0.14);
}

.log-time {
  flex: none;
  font-size: 12px;
  color: var(--text-2);
  font-variant-numeric: tabular-nums;
}

.log-title {
  flex: 1;
  min-width: 0;
  font-size: 12px;
}

.small {
  font-size: 11px;
}
</style>
