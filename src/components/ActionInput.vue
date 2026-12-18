<script>
import { ACTION_TYPES } from '../utils/action'

export default {
  name: 'ActionInput',
  props: {
    type: { type: String, default: 'none' },
    value: { type: [String, Number], default: '' },
    content: { type: String, default: '' },
    unit: { type: String, default: 's' },
    keepRunning: { type: Boolean, default: false },
    keepRunningOptions: { type: Array, default: () => [] },
    allowStopKeep: { type: Boolean, default: true },
    stacked: { type: Boolean, default: false }
  },
  emits: ['update:type', 'update:value', 'update:content', 'update:unit', 'update:keepRunning'],
  computed: {
    actionTypes() {
      return this.allowStopKeep
        ? ACTION_TYPES
        : ACTION_TYPES.filter((item) => item.value !== 'stopKeep')
    },
    isWait() {
      return this.type === 'wait'
    },
    waitUnit() {
      return this.unit === 'ms' ? 'ms' : 's'
    },
    placeholder() {
      if (this.type === 'url') return 'https://example.com'
      if (this.type === 'command') return '例如：ipconfig，输出可用 {{result}} 传给下一步'
      if (this.type === 'powershell') return 'PowerShell 脚本内容或命令'
      if (this.type === 'python') return '脚本路径，或 code:print("hello")'
      if (this.type === 'notify') return '系统通知内容'
      if (this.type === 'sound') return '音频文件路径，例如：C:\\Windows\\Media\\notify.wav'
      if (this.type === 'http') return 'https://example.com 或 POST https://example.com|{"a":1}'
      if (this.type === 'writeFile') return '文件路径，例如：C:\\logs\\out.txt'
      if (this.type === 'wait') return this.waitUnit === 'ms' ? '等待毫秒数，例如：500' : '等待秒数，例如：2'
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
    onContentInput(event) {
      this.$emit('update:content', event.target.value)
    },
    async pickSound() {
      const filePath = await window.electronAPI?.pickSoundFile?.()
      if (filePath) this.$emit('update:value', filePath)
    },
    onUnitChange(event) {
      const nextUnit = event.target.value === 'ms' ? 'ms' : 's'
      if (nextUnit === this.waitUnit) return
      const raw = String(this.value ?? '').trim()
      const num = Number.parseFloat(raw)
      // 切换单位时同步换算数值，避免 2 秒切到毫秒后变成 2 毫秒
      if (raw !== '' && Number.isFinite(num)) {
        const converted = nextUnit === 'ms' ? num * 1000 : num / 1000
        this.$emit('update:value', String(Number(converted.toFixed(6))))
      }
      this.$emit('update:unit', nextUnit)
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
  <div class="action-input" :class="{ stacked, 'multi-field': type === 'writeFile' }">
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
      <template v-else-if="type === 'sound'">
        <input class="input" :value="value" :placeholder="placeholder" @input="onValueInput" />
        <button class="btn sm action-pick" type="button" @click="pickSound">选择</button>
      </template>
      <template v-else>
        <input
          class="input"
          :value="value"
          :type="isWait ? 'number' : 'text'"
          :min="isWait ? 0 : undefined"
          :step="isWait ? 'any' : undefined"
          :disabled="type === 'none'"
          :placeholder="placeholder"
          @input="onValueInput"
        />
        <select
          v-if="isWait"
          class="select action-unit-select"
          :value="waitUnit"
          title="等待时间单位"
          @change="onUnitChange"
        >
          <option value="s">秒</option>
          <option value="ms">毫秒</option>
        </select>
      </template>
    </div>

    <div v-if="type === 'writeFile'" class="action-extra">
      <input class="input" :value="content" placeholder="写入内容，可用 {{result}} 引用上一步输出" @input="onContentInput" />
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
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr) auto;
  align-items: center;
  gap: 6px 8px;
}

.action-input.stacked .action-type-wrap {
  grid-column: 1;
  min-width: 0;
}

.action-input.stacked .action-type {
  flex: 1;
  width: 100%;
  min-width: 0;
}

.action-input.stacked .action-value {
  grid-column: 2;
}

.action-input.stacked .action-keep {
  grid-column: 3;
  justify-self: end;
}

.action-input.stacked .action-extra {
  grid-column: 1 / -1;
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

.action-dot.powershell {
  background: #0f6cbd;
}

.action-dot.python {
  background: #3776ab;
}

.action-dot.notify {
  background: #d97706;
}

.action-dot.sound {
  background: #db2777;
}

.action-dot.http {
  background: #0891b2;
}

.action-dot.writeFile {
  background: #059669;
}

.action-input.multi-field {
  flex-wrap: wrap;
  row-gap: 6px;
}

.action-extra {
  flex: 1 1 100%;
  display: flex;
  min-width: 0;
}

.action-extra .input {
  flex: 1;
  min-width: 0;
  height: 32px;
  font-size: 12.5px;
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

.action-input.stacked .action-value {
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

.action-unit-select {
  flex: none;
  width: 68px;
  height: 32px;
  padding: 0 22px 0 8px;
  font-size: 12px;
  background-position: calc(100% - 13px) 13px, calc(100% - 8px) 13px;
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
