<script>
import {
  actionTypeLabel,
  actionUnitLabel,
  normalizeAction,
  normalizeActionSteps,
  runActionSteps,
  summarizeActionResult
} from '../utils/action'

export default {
  name: 'ActionRunner',
  props: {
    type: { type: String, default: 'none' },
    value: { type: [String, Number], default: '' },
    keepRunning: { type: Boolean, default: false },
    steps: { type: Array, default: null },
    label: { type: String, default: '' },
    disabled: { type: Boolean, default: false }
  },
  emits: ['result'],
  data() {
    return {
      running: false
    }
  },
  computed: {
    stepList() {
      if (Array.isArray(this.steps) && this.steps.length) {
        return normalizeActionSteps(this.steps)
      }
      const single = normalizeAction({ type: this.type, value: this.value, keepRunning: this.keepRunning })
      return single.type !== 'none' && (single.value || single.type === 'wait') ? [single] : []
    },
    hasAction() {
      return this.stepList.length > 0
    },
    displayLabel() {
      if (this.label) return this.label
      if (this.stepList.length > 1) return `分步动作 (${this.stepList.length})`
      return actionTypeLabel(this.stepList[0]?.type)
    },
    metaLabel() {
      if (!this.hasAction) return '未设置'
      if (this.stepList.length > 1) return `分步执行 · ${this.stepList.length} 步`
      return actionTypeLabel(this.stepList[0]?.type)
    },
    titleText() {
      if (!this.hasAction) return '点击右上角「设置」配置动作'
      return this.stepList
        .map((step, index) => {
          const value = step.type === 'wait' ? `${step.value || 0} ${actionUnitLabel(step.unit)}` : step.value
          return `${index + 1}. ${actionTypeLabel(step.type)}：${value}`
        })
        .join('\n')
    }
  },
  methods: {
    async run() {
      if (this.running || this.disabled || !this.hasAction) return
      this.running = true
      const result = await runActionSteps(this.stepList)
      this.running = false
      this.$emit('result', summarizeActionResult(result, this.displayLabel))
    }
  }
}
</script>

<template>
  <button
    class="action-btn"
    :class="{ empty: !hasAction, running }"
    type="button"
    :disabled="disabled || !hasAction || running"
    :title="titleText"
    @click="run"
  >
    <span class="action-btn-label truncate">{{ displayLabel }}</span>
    <span class="action-btn-meta">
      {{ running ? '执行中…' : metaLabel }}
    </span>
  </button>
</template>

<style scoped>
.action-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 0;
  min-height: 0;
  padding: 4px 6px;
  border: 1px solid #e3eaf5;
  border-radius: 9px;
  background: linear-gradient(180deg, #ffffff, #f8faff);
  color: #1f2a3d;
  font-family: inherit;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
}

.action-btn:hover:not(:disabled) {
  border-color: rgba(47, 111, 237, 0.45);
  background: rgba(47, 111, 237, 0.06);
  box-shadow: 0 4px 12px -8px rgba(47, 111, 237, 0.7);
  transform: translateY(-1px);
}

.action-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.action-btn:disabled {
  cursor: default;
}

.action-btn.empty {
  border-style: dashed;
  background: #fafcff;
  color: var(--text-3);
}

.action-btn.running {
  border-color: var(--primary);
  background: rgba(47, 111, 237, 0.08);
}

.action-btn-label {
  max-width: 100%;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
}

.action-btn-meta {
  max-width: 100%;
  font-size: 9.5px;
  color: var(--text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.action-btn:not(.empty) .action-btn-meta {
  color: var(--primary);
}
</style>
