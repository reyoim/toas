<script>
import { actionTypeLabel } from '../utils/action'

export default {
  name: 'LogDetailModal',
  props: {
    open: { type: Boolean, default: false },
    log: { type: Object, default: null }
  },
  emits: ['update:open'],
  computed: {
    steps() {
      return Array.isArray(this.log?.steps) ? this.log.steps : []
    },
    hasRecord() {
      return this.steps.length > 0 || Boolean(this.log?.detail)
    },
    statusText() {
      if (!this.log) return '—'
      if (this.log.failed) return '执行异常'
      return this.hasRecord ? '执行成功' : '无运行记录'
    },
    statusClass() {
      if (!this.log) return ''
      if (this.log.failed) return 'danger'
      return this.hasRecord ? 'success' : 'warning'
    },
    sourceText() {
      if (this.log?.source === 'click') return '手动触发'
      if (this.log?.source === 'condition') return '条件触发'
      return '定时触发'
    },
    sourceClass() {
      if (this.log?.source === 'click') return 'primary'
      if (this.log?.source === 'condition') return 'warning'
      return 'success'
    }
  },
  methods: {
    typeLabel(type) {
      return actionTypeLabel(type)
    },
    stepValue(step) {
      const value = String(step?.value ?? '').trim()
      if (step?.type === 'wait') return `${value || '0'} ${step.unit === 's' ? '秒' : '毫秒'}`
      if (!value) return ''
      return value.length > 120 ? `${value.slice(0, 120)}…` : value
    },
    close() {
      this.$emit('update:open', false)
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="open && log" class="modal-mask">
        <div class="modal log-detail-modal">
          <div class="modal-header">
            <span>事件运行状态记录</span>
            <button class="icon-btn" type="button" title="关闭" @click="close">✕</button>
          </div>

          <div class="modal-body">
            <div class="log-summary">
              <div class="log-summary-title">{{ log.title || '未命名事件' }}</div>
              <div class="log-tags">
                <span class="badge" :class="statusClass">{{ statusText }}</span>
                <span class="badge" :class="sourceClass">{{ sourceText }}</span>
              </div>
            </div>

            <div class="log-meta-grid">
              <div class="log-meta-item">
                <span>触发时间</span>
                <strong class="mono">{{ log.at || '—' }}</strong>
              </div>
              <div class="log-meta-item">
                <span>触发方式</span>
                <strong>{{ sourceText }}</strong>
              </div>
              <div class="log-meta-item">
                <span>运行状态</span>
                <strong :class="{ danger: log.failed }">{{ statusText }}</strong>
              </div>
              <div class="log-meta-item">
                <span>步骤数量</span>
                <strong>{{ steps.length ? `${steps.length} 步` : '—' }}</strong>
              </div>
            </div>

            <div class="log-section-title">各步骤运行状态</div>

            <div v-if="steps.length" class="step-status-list">
              <div
                v-for="(step, index) in steps"
                :key="`${index}-${step.type}`"
                class="step-status-item"
                :class="{ failed: !step.ok }"
              >
                <div class="step-status-head">
                  <span class="step-status-no">{{ index + 1 }}</span>
                  <span class="step-status-type">{{ typeLabel(step.type) }}</span>
                  <span class="step-status-value truncate" :title="step.value">{{ stepValue(step) || '—' }}</span>
                  <span class="badge" :class="step.ok ? 'success' : 'danger'">{{ step.ok ? '成功' : '失败' }}</span>
                </div>
                <pre v-if="step.error" class="step-status-output error">{{ step.error }}</pre>
                <pre v-else-if="step.output" class="step-status-output">{{ step.output }}</pre>
                <div v-else-if="step.type === 'wait'" class="step-status-note">等待步骤已完成</div>
                <div v-else class="step-status-note">执行完成，无输出内容</div>
              </div>
            </div>

            <pre v-else-if="log.detail" class="log-detail-text">{{ log.detail }}</pre>
            <div v-else class="log-empty">暂无详细运行状态记录</div>
          </div>

          <div class="modal-footer">
            <button class="btn sm primary" type="button" @click="close">关闭</button>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.log-detail-modal {
  width: min(620px, 100%);
}

.modal-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.log-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.log-summary-title {
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.log-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.log-meta-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.log-meta-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.log-meta-item span {
  font-size: 11px;
  color: var(--text-3);
}

.log-meta-item strong {
  font-size: 12px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.log-meta-item strong.danger {
  color: var(--danger);
}

.log-section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
}

.step-status-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.step-status-item {
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.step-status-item.failed {
  border-color: rgba(239, 68, 68, 0.28);
  background: rgba(239, 68, 68, 0.035);
}

.step-status-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.step-status-no {
  flex: none;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 10px;
  font-weight: 600;
}

.step-status-type {
  flex: none;
  font-size: 12px;
  font-weight: 600;
  color: var(--text);
}

.step-status-value {
  flex: 1;
  min-width: 0;
  font-size: 11px;
  color: var(--text-2);
}

.step-status-output {
  margin: 8px 0 0;
  padding: 8px 10px;
  max-height: 150px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel);
  color: var(--text-2);
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11px;
  line-height: 1.55;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
}

.step-status-output.error {
  border-color: rgba(239, 68, 68, 0.25);
  color: var(--danger);
}

.step-status-note {
  margin-top: 7px;
  padding-left: 28px;
  font-size: 11px;
  color: var(--text-3);
}

.log-detail-text {
  margin: 0;
  padding: 10px 12px;
  max-height: 260px;
  overflow: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
  color: var(--text-2);
  font-family: "Cascadia Mono", Consolas, monospace;
  font-size: 11px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  user-select: text;
}

.log-empty {
  padding: 18px;
  text-align: center;
  font-size: 12px;
  color: var(--text-3);
  border: 1px dashed var(--border-strong);
  border-radius: 10px;
}
</style>
