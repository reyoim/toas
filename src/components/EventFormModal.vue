<script>
import { getEventActions } from '../utils/events'
import { showDialog } from '../utils/dialog'

const ACTION_TYPES = [
  { value: 'none', label: '无动作' },
  { value: 'url', label: '打开网址' },
  { value: 'command', label: '执行命令' },
  { value: 'app', label: '打开程序' },
  { value: 'killApp', label: '关闭程序' },
  { value: 'wait', label: '等待' },
  { value: 'stopKeep', label: '结束保持运行' }
]

export default {
  name: 'EventFormModal',
  props: {
    open: { type: Boolean, default: false },
    form: { type: Object, required: true },
    editing: { type: Boolean, default: false },
    eventId: { type: String, default: '' },
    events: { type: Array, default: () => [] },
    smtpConfigured: { type: Boolean, default: false }
  },
  emits: ['update:open', 'save', 'pick-sound'],
  data() {
    return {
      actionTypes: ACTION_TYPES,
      error: '',
      initialSnapshot: ''
    }
  },
  computed: {
    weekdays() {
      return [
        { value: 1, label: '周一' },
        { value: 2, label: '周二' },
        { value: 3, label: '周三' },
        { value: 4, label: '周四' },
        { value: 5, label: '周五' },
        { value: 6, label: '周六' },
        { value: 7, label: '周日' }
      ]
    },
    showDate() {
      return this.form.frequency === 'date' || this.form.frequency === 'once'
    },
    showWeekday() {
      return this.form.frequency === 'weekly'
    },
    // 可供「结束保持运行」选择的步骤：本事件与其他事件中勾选了保持运行的执行命令步骤
    keepRunningSteps() {
      const options = []
      const seen = new Set()
      const push = (steps, prefix) => {
        steps.forEach((step, index) => {
          if (!step || step.type !== 'command' || !step.keepRunning) return
          const value = String(step.value ?? '').trim()
          if (!value || seen.has(value)) return
          seen.add(value)
          options.push({
            key: `${prefix}-${index}`,
            value,
            label: `${prefix ? `${prefix} · ` : ''}步骤 ${index + 1}：${value}`
          })
        })
      }
      push(this.form.steps || [], '本事件')
      this.events.forEach((event) => {
        if (!event || event.id === this.eventId) return
        const title = event.title || '未命名事件'
        push(getEventActions(event), title)
      })
      return options
    }
  },
  watch: {
    open(value) {
      if (value) {
        this.error = ''
        // 打开时记录表单快照，用于判断关闭前是否有未保存修改
        this.initialSnapshot = JSON.stringify(this.form)
      }
    }
  },
  methods: {
    isDirty() {
      return this.initialSnapshot !== JSON.stringify(this.form)
    },
    async close() {
      if (this.isDirty()) {
        const confirmed = await showDialog({
          title: '未保存的表单',
          message: '表单有未保存的修改，确定放弃并关闭吗？',
          confirmText: '放弃修改',
          cancelText: '取消'
        })
        if (!confirmed) return
      }
      this.$emit('update:open', false)
    },
    addStep() {
      this.form.steps.push({ type: 'url', value: '', keepRunning: false })
    },
    async removeStep(index) {
      const step = this.form.steps[index]
      if (!step) return
      if (step.type !== 'none' || String(step.value ?? '').trim()) {
        const label = this.actionTypes.find((item) => item.value === step.type)?.label || step.type
        const confirmed = await showDialog({
          title: '删除步骤',
          message: `确定删除第 ${index + 1} 步（${label}）吗？`,
          confirmText: '删除'
        })
        if (!confirmed) return
      }
      this.form.steps.splice(index, 1)
      if (!this.form.steps.length) this.form.steps.push({ type: 'none', value: '' })
    },
    toggleEmail() {
      if (!this.smtpConfigured) {
        this.error = '请先在事件页面配置邮件提醒后再启用'
        return
      }
      this.form.email = !this.form.email
    },
    async pickExe(index) {
      const step = this.form.steps[index]
      if (!step) return
      const kind = step.type === 'app' ? 'app' : 'kill'
      const filePath = await window.electronAPI?.pickExeFile?.(kind)
      if (filePath) step.value = filePath
    },
    submit() {
      const form = this.form
      if (!form.title.trim()) {
        this.error = '请填写事件标题'
        return
      }
      if (form.triggerMode !== 'click' && !form.time) {
        this.error = '请填写提醒时间'
        return
      }
      if (this.showDate && !form.date) {
        this.error = '请选择事件日期'
        return
      }
      // 旧版「仅一次」统一按指定日期保存，避免日期被丢弃
      if (form.frequency === 'once') form.frequency = 'date'
      if (form.steps.some((step) => step.type !== 'none' && !String(step.value || '').trim())) {
        this.error = '请完善动作内容，或移除空白动作'
        return
      }
      if (form.steps.some((step) => step.type === 'wait' && !(Number.parseFloat(step.value) > 0))) {
        this.error = '等待步骤请填写大于 0 的毫秒数'
        return
      }
      if (
        form.steps.some(
          (step) =>
            step.type === 'stopKeep' &&
            !this.keepRunningSteps.some((option) => option.value === String(step.value ?? '').trim())
        )
      ) {
        this.error = '「结束保持运行」请选择要结束的保持运行步骤'
        return
      }
      this.error = ''
      this.$emit('save')
    }
  }
}
</script>

<template>
  <transition name="fade">
    <div v-if="open" class="modal-mask">
      <div class="modal wide event-form">
        <div class="modal-header">
          <span>{{ editing ? '编辑事件' : '新增事件' }}</span>
          <button class="icon-btn" type="button" title="关闭" @click="close">✕</button>
        </div>

        <div class="modal-body">
          <section class="section">
            <h4>基本信息</h4>
            <div class="form-grid">
              <label class="field span-2">
                <span class="label">事件标题</span>
                <input v-model="form.title" class="input" placeholder="例如：每日备份提醒" maxlength="60" />
              </label>

              <label class="field">
                <span class="label">重复方式</span>
                <select v-model="form.frequency" class="select">
                  <option value="daily">每日</option>
                  <option value="weekly">每周</option>
                  <option value="date">指定日期</option>
                  <option value="once">仅一次</option>
                </select>
              </label>

              <label v-if="showWeekday" class="field">
                <span class="label">星期</span>
                <select v-model.number="form.weekday" class="select">
                  <option v-for="day in weekdays" :key="day.value" :value="day.value">{{ day.label }}</option>
                </select>
              </label>

              <label v-if="showDate" class="field">
                <span class="label">日期</span>
                <input v-model="form.date" class="input" type="date" />
              </label>

              <label class="field">
                <span class="label">提醒时间</span>
                <input v-model="form.time" class="input" type="time" step="1" />
              </label>

              <label class="field">
                <span class="label">触发方式</span>
                <select v-model="form.triggerMode" class="select">
                  <option value="time">定时触发</option>
                  <option value="click">点击触发</option>
                  <option value="both">定时 + 点击</option>
                </select>
              </label>
            </div>
          </section>

          <section class="section">
            <h4>提醒设置</h4>
            <div class="form-grid">
              <label class="field">
                <span class="label">提示音次数</span>
                <input v-model.number="form.soundCount" class="input" type="number" min="0" max="20" />
              </label>

              <div class="field">
                <span class="label">自定义提示音</span>
                <div class="row">
                  <input
                    :value="form.soundFile"
                    class="input"
                    readonly
                    placeholder="未选择时使用系统提示音"
                  />
                  <button class="btn sm" type="button" @click="$emit('pick-sound')">选择</button>
                </div>
              </div>

              <div class="field span-2">
                <span class="label">邮件提醒</span>
                <div class="row">
                  <button class="switch" :class="{ on: form.email }" type="button" @click="toggleEmail"></button>
                  <span class="muted">
                    {{ smtpConfigured ? '触发时发送邮件到已配置的收件人' : '尚未配置 SMTP，保存后可在事件页配置' }}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section class="section">
            <div class="row between">
              <h4>触发动作</h4>
              <button class="btn sm add-step" type="button" @click="addStep">添加步骤</button>
            </div>

            <div class="steps">
              <div v-for="(step, index) in form.steps" :key="index" class="step-row">
                <span class="step-index">{{ index + 1 }}</span>
                <div class="step-type-wrap">
                  <span class="step-dot" :class="step.type"></span>
                  <select v-model="step.type" class="select step-type">
                    <option v-for="type in actionTypes" :key="type.value" :value="type.value">{{ type.label }}</option>
                  </select>
                </div>
                <div class="step-value" :class="{ 'wait-mode': step.type === 'wait' }">
                  <select
                    v-if="step.type === 'stopKeep'"
                    v-model="step.value"
                    class="select step-select"
                    :disabled="!keepRunningSteps.length"
                  >
                    <option value="" disabled>
                      {{ keepRunningSteps.length ? '选择要结束的保持运行步骤' : '暂无保持运行的执行命令步骤' }}
                    </option>
                    <option v-for="option in keepRunningSteps" :key="option.key" :value="option.value">
                      {{ option.label }}
                    </option>
                  </select>
                  <template v-else-if="step.type === 'app' || step.type === 'killApp'">
                    <input
                      v-model="step.value"
                      class="input"
                      :placeholder="
                        step.type === 'killApp'
                          ? '选择或填写要关闭的程序，例如：notepad.exe'
                          : '例如：C:\\Windows\\notepad.exe，也可手动填写'
                      "
                    />
                    <button class="btn sm step-pick" type="button" @click="pickExe(index)">选择</button>
                  </template>
                  <template v-else>
                    <input
                      v-model="step.value"
                      class="input"
                      :type="step.type === 'wait' ? 'number' : 'text'"
                      :min="step.type === 'wait' ? 1 : undefined"
                      :step="step.type === 'wait' ? 1 : undefined"
                      :disabled="step.type === 'none'"
                      :placeholder="
                        step.type === 'url'
                          ? 'https://example.com'
                          : step.type === 'command'
                            ? '例如：ipconfig，输出可用 {{result}} 传给下一步'
                            : step.type === 'wait'
                              ? '等待毫秒数，例如：500'
                              : '选择动作类型后填写内容'
                      "
                    />
                    <span v-if="step.type === 'wait'" class="step-unit">毫秒</span>
                  </template>
                </div>
                <label
                  v-if="step.type === 'command'"
                  class="step-keep"
                  title="开启后新开可见的命令行窗口执行并保持运行，不等待执行完成，也不会因超时退出"
                >
                  <button
                    class="switch"
                    :class="{ on: step.keepRunning }"
                    type="button"
                    @click="step.keepRunning = !step.keepRunning"
                  ></button>
                  <span>保持运行</span>
                </label>
                <button class="icon-btn step-remove" type="button" title="删除步骤" @click="removeStep(index)">✕</button>
              </div>
            </div>
            <p class="steps-tip">
              步骤按顺序执行；「执行命令」会捕获输出，后续步骤可用
              <code v-pre>{{result}}</code> 引用上一条命令结果，
              <code v-pre>{{result:2}}</code> 引用第 2 步结果；「结束保持运行」用于结束之前勾选「保持运行」的执行命令窗口及其子进程，「关闭程序」按 exe 结束对应进程树。
            </p>
          </section>

          <div v-if="error" class="notice error">{{ error }}</div>
        </div>

        <div class="modal-footer">
          <button class="btn" type="button" @click="close">取消</button>
          <button class="btn primary" type="button" @click="submit">保存事件</button>
        </div>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.event-form .modal-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.section h4 {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.span-2 {
  grid-column: span 2;
}

.steps {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.step-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 1px solid #e8edf6;
  border-radius: 10px;
  background: linear-gradient(180deg, #fcfdff, #f8faff);
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

.step-row:hover,
.step-row:focus-within {
  border-color: rgba(47, 111, 237, 0.32);
  background: #fff;
  box-shadow: 0 4px 12px -8px rgba(47, 111, 237, 0.55);
}

.step-index {
  width: 22px;
  height: 22px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  background: linear-gradient(135deg, #6ba1ff, #2f6fed);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  box-shadow: 0 3px 8px -4px rgba(47, 111, 237, 0.7);
}

.step-type-wrap {
  position: relative;
  display: flex;
  align-items: center;
  flex: none;
}

.step-dot {
  position: absolute;
  left: 9px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #c3cbd8;
  pointer-events: none;
  transition: background 0.16s ease;
}

.step-dot.url {
  background: #2f6fed;
}

.step-dot.command {
  background: #10b981;
}

.step-dot.app {
  background: #7c5cf0;
}

.step-dot.wait {
  background: #f59e0b;
}

.step-dot.stopKeep {
  background: #ef4444;
}

.step-dot.killApp {
  background: #b91c1c;
}

.step-select {
  height: 30px;
  padding: 0 28px 0 10px;
  background-position: calc(100% - 16px) 12px, calc(100% - 11px) 12px;
  font-size: 12px;
}

.step-pick {
  flex: none;
  margin-left: 6px;
  height: 30px;
}

.step-type {
  width: 134px;
  height: 30px;
  flex: none;
  padding: 0 24px 0 22px;
  border: 1px solid #dbe3f0;
  border-radius: 8px;
  background-color: #fff;
  background-image: linear-gradient(45deg, transparent 50%, #8b95a5 50%),
    linear-gradient(135deg, #8b95a5 50%, transparent 50%);
  background-position: calc(100% - 13px) 13px, calc(100% - 9px) 13px;
  background-size: 4px 4px;
  background-repeat: no-repeat;
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  color: #344054;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}

.step-type:hover {
  border-color: rgba(47, 111, 237, 0.45);
  background-color: #f7f9fd;
}

.step-type:focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.14);
  outline: none;
}

.step-value {
  position: relative;
  display: flex;
  align-items: center;
  flex: 1;
  min-width: 0;
}

.step-value.wait-mode .input {
  padding-right: 42px;
}

.step-unit {
  position: absolute;
  right: 10px;
  font-size: 11px;
  color: var(--text-3);
  pointer-events: none;
}

.step-keep {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
  font-size: 11px;
  color: var(--text-2);
  cursor: pointer;
  user-select: none;
}

.step-keep .switch {
  width: 34px;
  height: 20px;
}

.step-keep .switch::after {
  top: 3px;
  left: 3px;
  width: 14px;
  height: 14px;
}

.step-keep .switch.on::after {
  transform: translateX(14px);
}

.step-remove {
  flex: none;
  width: 26px;
  height: 26px;
  font-size: 12px;
}

.step-remove:hover {
  background: rgba(220, 38, 38, 0.08);
  color: #dc2626;
}

.btn.add-step {
  border-style: dashed;
  border-color: rgba(47, 111, 237, 0.4);
  background: rgba(47, 111, 237, 0.04);
  color: var(--primary);
}

.btn.add-step:hover {
  border-style: dashed;
  border-color: var(--primary);
  background: var(--primary-soft);
  color: var(--primary);
}

.steps-tip {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-3);
}

.steps-tip code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11.5px;
}
</style>
