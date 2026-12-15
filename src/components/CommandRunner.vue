<script>
import { cleanCommandText, runCommand, summarizeCommandResult } from '../utils/command'

export default {
  name: 'CommandRunner',
  props: {
    command: { type: String, default: '' },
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
    hasCommand() {
      return Boolean(cleanCommandText(this.command))
    },
    displayLabel() {
      return this.label || '命令'
    }
  },
  methods: {
    async run() {
      if (this.running || this.disabled || !this.hasCommand) return
      this.running = true
      const result = await runCommand(this.command)
      this.running = false
      this.$emit('result', summarizeCommandResult(result, this.displayLabel))
    }
  }
}
</script>

<template>
  <button
    class="cmd-btn"
    :class="{ empty: !hasCommand, running }"
    type="button"
    :disabled="disabled || !hasCommand || running"
    :title="hasCommand ? cleanCommandText(command) : '点击右上角「设置」配置命令'"
    @click="run"
  >
    <span class="cmd-btn-label truncate">{{ displayLabel }}</span>
    <span class="cmd-btn-meta">
      {{ running ? '执行中…' : hasCommand ? '执行' : '未设置' }}
    </span>
  </button>
</template>

<style scoped>
.cmd-btn {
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

.cmd-btn:hover:not(:disabled) {
  border-color: rgba(47, 111, 237, 0.45);
  background: rgba(47, 111, 237, 0.06);
  box-shadow: 0 4px 12px -8px rgba(47, 111, 237, 0.7);
  transform: translateY(-1px);
}

.cmd-btn:active:not(:disabled) {
  transform: scale(0.97);
}

.cmd-btn:disabled {
  cursor: default;
}

.cmd-btn.empty {
  border-style: dashed;
  background: #fafcff;
  color: var(--text-3);
}

.cmd-btn.running {
  border-color: var(--primary);
  background: rgba(47, 111, 237, 0.08);
}

.cmd-btn-label {
  max-width: 100%;
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.2;
}

.cmd-btn-meta {
  font-size: 9.5px;
  color: var(--text-3);
}

.cmd-btn:not(.empty) .cmd-btn-meta {
  color: var(--primary);
}
</style>
