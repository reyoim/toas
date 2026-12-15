<script>
import { ACTION_TYPES } from '../utils/action'

export default {
  name: 'ActionInput',
  props: {
    type: { type: String, default: 'none' },
    value: { type: [String, Number], default: '' },
    keepRunning: { type: Boolean, default: false },
    keepRunningOptions: { type: Array, default: () => [] },
    allowStopKeep: { type: Boolean, default: true },
    stacked: { type: Boolean, default: false }
  },
  emits: ['update:type', 'update:value', 'update:keepRunning'],
  computed: {
    actionTypes() {
      return this.allowStopKeep
        ? ACTION_TYPES
        : ACTION_TYPES.filter((item) => item.value !== 'stopKeep')
    },
    isWait() {
      return this.type === 'wait'
    },
    placeholder() {
      if (this.type === 'url') return 'https://example.com'
      if (this.type === 'command') return '例如：ipconfig，输出可用 {{result}} 传给下一步'
      if (this.type === 'wait') return '等待毫秒数，例如：500'
      if (this.type === 'killApp') return '选择或填写要关闭的程序，例如：notepad.exe'
      if (this.type === 'app') return '例如：C:\\Windows\\notepad.exe，也可手动填写'
      return '选择动作类型后填写内容'
    }
  },
  methods: {
    onTypeChange(event) {
      this.$emit('update:type', event.target.value)
    },
    onValueInput(event) {
      this.$emit('update:value', event.target.value)
    },
    async pickExe() {
      const kind = this.type === 'app' ? 'app' : 'kill'
      const filePath = await window.electronAPI?.pickExeFile?.(kind)
      if (filePath) this.$emit('update:value', filePath)
    }
  }
}
</script>

<template>
  <div class="action-input" :class="{ stacked }">
    <div class="action-type-wrap">
      <span class="action-dot" :class="type"></span>
      <select class="select action-type" :value="type" @change="onTypeChange">
        <option v-for="item in actionTypes" :key="item.value" :value="item.value">{{ item.label }}</option>
      </select>
    </div>

    <div class="action-value" :class="{ 'wait-mode': isWait }">
      <select
        v-if="type === 'stopKeep'"
        class="select action-select"
        :value="String(value ?? '')"
        :disabled="!keepRunningOptions.length"
        @change="onValueInput"
      >
        <option value="" disabled>
          {{ keepRunningOptions.length ? '选择要结束的保持运行步骤' : '暂无保持运行的执行命令步骤' }}
        </option>
        <option v-for="option in keepRunningOptions" :key="option.key || option.value" :value="option.value">
          {{ option.label }}
        </option>
      </select>
      <template v-else-if="type === 'app' || type === 'killApp'">
        <input class="input" :value="value" :placeholder="placeholder" @input="onValueInput" />
        <button class="btn sm action-pick" type="button" @click="pickExe">选择</button>
      </template>
      <template v-else>
        <input
          class="input"
          :value="value"
          :type="isWait ? 'number' : 'text'"
          :min="isWait ? 1 : undefined"
          :step="isWait ? 1 : undefined"
          :disabled="type === 'none'"
          :placeholder="placeholder"
          @input="onValueInput"
        />
        <span v-if="isWait" class="action-unit">毫秒</span>
      </template>
    </div>

    <label
      v-if="type === 'command'"
      class="action-keep"
      title="开启后新开可见的命令行窗口执行并保持运行，不等待执行完成，也不会因超时退出"
    >
      <button
        class="switch"
        :class="{ on: keepRunning }"
        type="button"
        @click="$emit('update:keepRunning', !keepRunning)"
      ></button>
      <span>保持运行</span>
    </label>
  </div>
</template>

<style scoped>
.action-input {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
}

.action-input.stacked {
  flex-wrap: nowrap;
  gap: 6px;
}

.action-type-wrap {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
}

.action-dot {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  background: #b6bfce;
}

.action-dot.url {
  background: #2f6fed;
}

.action-dot.command {
  background: #7c5cf0;
}

.action-dot.app {
  background: #0f9d67;
}

.action-dot.killApp {
  background: #dc2626;
}

.action-dot.wait {
  background: #e08b1a;
}

.action-dot.stopKeep {
  background: #c2410c;
}

.action-type {
  width: 132px;
  height: 32px;
  font-size: 12.5px;
}

.action-value {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
}

.action-input.stacked .action-type {
  width: 96px;
}

.action-input.stacked .action-value {
  flex: 1;
  min-width: 60px;
}

.action-input.stacked .action-keep {
  gap: 4px;
  font-size: 11px;
}

.action-input.stacked .action-keep .switch {
  width: 30px;
  height: 18px;
}

.action-input.stacked .action-keep .switch::after {
  top: 3px;
  left: 3px;
  width: 12px;
  height: 12px;
}

.action-input.stacked .action-keep .switch.on::after {
  transform: translateX(12px);
}

.action-value .input,
.action-value .action-select {
  flex: 1;
  min-width: 0;
  height: 32px;
  font-size: 12.5px;
}

.action-unit {
  flex: none;
  font-size: 12px;
  color: var(--text-3);
}

.action-keep {
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
  white-space: nowrap;
}
</style>
