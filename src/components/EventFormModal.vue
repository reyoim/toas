<script>
import { getEventActions } from '../utils/events'
import { actionTypeLabel } from '../utils/action'
import { showDialog } from '../utils/dialog'
import ActionInput from './ActionInput.vue'

const ACTION_TYPES = [
  { value: 'none', label: '无动作' },
  { value: 'url', label: '打开网址' },
  { value: 'command', label: '执行命令' },
  { value: 'powershell', label: 'PowerShell' },
  { value: 'python', label: 'Python' },
  { value: 'app', label: '打开程序' },
  { value: 'killApp', label: '关闭程序' },
  { value: 'notify', label: '系统通知' },
  { value: 'sound', label: '播放提示音' },
  { value: 'http', label: '发送请求' },
  { value: 'writeFile', label: '写文件' },
  { value: 'wait', label: '等待' },
  { value: 'stopKeep', label: '结束保持运行' }
]

export default {
  name: 'EventFormModal',
  components: { ActionInput },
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
      initialSnapshot: '',
      stepKeys: [],
      stepKeySeed: 0,
      draggingStepIndex: null,
      dragOverStepIndex: null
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
    showSkipHolidays() {
      return ['daily', 'weekly', 'workday'].includes(this.form.frequency)
    },
    isConditionMode() {
      return this.form.triggerMode === 'condition'
    },
    conditionTargetPlaceholder() {
      const type = this.form.condition?.type
      if (type === 'processExit') return '进程名，例如：notepad.exe'
      if (type === 'processStart') return '进程名，例如：notepad.exe'
      if (type === 'portDown') return '主机:端口，例如：127.0.0.1:3389'
      if (type === 'networkDown') return '检测地址，默认 223.5.5.5:53'
      if (type === 'networkChange') return '可选，例如：223.5.5.5:53；留空监听本机网卡变化'
      if (type === 'fileChange') return '文件或目录绝对路径，例如：D:\\data\\config.json'
      if (type === 'diskLow') return '盘符，例如：C:'
      return '填写检测目标'
    },
    conditionTargetLabel() {
      const type = this.form.condition?.type
      if (type === 'diskLow') return '盘符'
      if (type === 'networkChange') return '检测地址（可选）'
      if (type === 'fileChange') return '文件或目录'
      return '检测目标'
    },
    conditionHint() {
      const type = this.form.condition?.type
      if (type === 'processExit') return '程序从运行变为退出时触发'
      if (type === 'processStart') return '程序从非运行变为启动时触发'
      if (type === 'portDown') return '目标端口从可连接变为无法连接时触发'
      if (type === 'networkDown') return '网络从连通变为断开时触发（TCP 连接探测）'
      if (type === 'networkChange') return '检测目标连通状态或本机网卡地址发生变化时触发'
      if (type === 'fileChange') return '文件内容修改/大小变化，或目录内文件增删改名时触发'
      if (type === 'diskLow') return '磁盘剩余空间低于设定值时触发，恢复正常后重新检测'
      if (type === 'systemIdle') return '系统无键鼠操作达到设定秒数时触发，操作后重新计时'
      return ''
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
        // 为步骤生成稳定 key，拖拽排序后复用组件时保持输入值与状态正确
        this.stepKeys = (this.form.steps || []).map(() => this.nextStepKey())
        this.draggingStepIndex = null
        this.dragOverStepIndex = null
        // 打开时记录表单快照，用于判断关闭前是否有未保存修改
        this.initialSnapshot = JSON.stringify(this.form)
      }
    }
  },
  methods: {
    onConditionTypeChange() {
      const condition = this.form.condition
      if (!condition) return
      if (condition.type === 'systemIdle' && !(Number(condition.threshold) >= 60)) {
        condition.threshold = 300
      } else if (condition.type === 'diskLow' && !(Number(condition.threshold) > 0)) {
        condition.threshold = 10
      }
    },
    nextStepKey() {
      this.stepKeySeed += 1
      return `event-step-${this.stepKeySeed}`
    },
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
      this.form.steps.push({ type: 'url', value: '', content: '', keepRunning: false, unit: 's' })
      this.stepKeys.push(this.nextStepKey())
    },
    onStepDragStart(index, event) {
      if (!Array.isArray(this.form.steps) || this.form.steps.length <= 1) return
      this.draggingStepIndex = index
      this.dragOverStepIndex = index
      if (event?.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move'
        try {
          event.dataTransfer.setData('text/plain', String(index))
        } catch {
          // 忽略写入失败，仍使用内部索引排序
        }
      }
    },
    onStepDragOver(index, event) {
      if (this.draggingStepIndex === null) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
      this.dragOverStepIndex = index
    },
    onStepDrop(index, event) {
      event.preventDefault()
      this.moveStep(index)
    },
    onStepDragEnd() {
      this.draggingStepIndex = null
      this.dragOverStepIndex = null
    },
    moveStep(targetIndex) {
      const fromIndex = this.draggingStepIndex
      this.draggingStepIndex = null
      this.dragOverStepIndex = null
      const steps = this.form.steps
      if (!Array.isArray(steps) || fromIndex === null || fromIndex === targetIndex) return
      if (fromIndex < 0 || fromIndex >= steps.length) return
      const [moved] = steps.splice(fromIndex, 1)
      const insertAt = Math.max(0, Math.min(steps.length, targetIndex))
      steps.splice(insertAt, 0, moved)
      if (Array.isArray(this.stepKeys) && this.stepKeys.length === steps.length) {
        const [movedKey] = this.stepKeys.splice(fromIndex, 1)
        this.stepKeys.splice(insertAt, 0, movedKey)
      }
    },
    async removeStep(index) {
      const step = this.form.steps[index]
      if (!step) return
      if (step.type !== 'none' || String(step.value ?? '').trim()) {
        const label = actionTypeLabel(step.type)
        const confirmed = await showDialog({
          title: '删除步骤',
          message: `确定删除第 ${index + 1} 步（${label}）吗？`,
          confirmText: '删除'
        })
        if (!confirmed) return
      }
      this.form.steps.splice(index, 1)
      if (Array.isArray(this.stepKeys)) this.stepKeys.splice(index, 1)
      if (!this.form.steps.length) {
        this.form.steps.push({ type: 'none', value: '', content: '', keepRunning: false, unit: 's' })
        if (Array.isArray(this.stepKeys)) this.stepKeys.push(this.nextStepKey())
      }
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
      if (form.triggerMode !== 'click' && form.triggerMode !== 'condition' && !form.time) {
        this.error = '请填写提醒时间'
        return
      }
      if (this.isConditionMode) {
        const condition = form.condition || {}
        const type = condition.type || 'processExit'
        const needTarget = ['processExit', 'processStart', 'portDown', 'fileChange'].includes(type)
        if (needTarget && !String(condition.target || '').trim()) {
          this.error = '请填写条件触发目标'
          return
        }
        if (type === 'fileChange' && !/^[A-Za-z]:[\\/]|^\\\\/.test(String(condition.target || '').trim())) {
          this.error = '文件变化检测请输入绝对路径'
          return
        }
        if (type === 'diskLow' && !(Number(condition.threshold) > 0)) {
          this.error = '磁盘剩余空间阈值需大于 0'
          return
        }
        if (type === 'systemIdle' && !(Number(condition.threshold) > 0)) {
          this.error = '系统空闲时间阈值需大于 0 秒'
          return
        }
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
        this.error = '等待步骤请填写大于 0 的等待时间'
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
  <Teleport to="body">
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
                  <option value="workday">工作日（周一至周五）</option>
                  <option value="monthEnd">每月最后一天</option>
                  <option value="date">指定日期</option>
                  <option value="once">仅一次</option>
                </select>
              </label>

              <div v-if="showSkipHolidays" class="field">
                <span class="label">跳过节假日</span>
                <div class="row">
                  <button class="switch" :class="{ on: form.skipHolidays }" type="button" @click="form.skipHolidays = !form.skipHolidays"></button>
                  <span class="muted small">{{ form.skipHolidays ? '周末与法定节假日不触发' : '按重复方式正常触发' }}</span>
                </div>
              </div>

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

              <label v-if="!isConditionMode" class="field">
                <span class="label">提醒时间</span>
                <input v-model="form.time" class="input" type="time" step="1" />
              </label>

              <label class="field">
                <span class="label">触发方式</span>
                <select v-model="form.triggerMode" class="select">
                  <option value="time">定时触发</option>
                  <option value="click">点击触发</option>
                  <option value="both">定时 + 点击</option>
                  <option value="condition">条件触发</option>
                </select>
              </label>
            </div>

            <div v-if="isConditionMode" class="condition-box">
              <div class="form-grid">
                <label class="field">
                  <span class="label">条件类型</span>
                  <select v-model="form.condition.type" class="select" @change="onConditionTypeChange">
                    <option value="processExit">进程退出</option>
                    <option value="processStart">进程启动</option>
                    <option value="fileChange">文件变化</option>
                    <option value="portDown">端口断开</option>
                    <option value="diskLow">磁盘剩余不足</option>
                    <option value="networkDown">网络断开</option>
                    <option value="networkChange">网络变化</option>
                    <option value="systemIdle">系统空闲</option>
                  </select>
                </label>
                <label v-if="form.condition.type !== 'systemIdle'" class="field">
                  <span class="label">{{ conditionTargetLabel }}</span>
                  <input v-model="form.condition.target" class="input" :placeholder="conditionTargetPlaceholder" />
                </label>
                <label v-if="form.condition.type === 'diskLow'" class="field">
                  <span class="label">剩余空间低于（GB）</span>
                  <input v-model.number="form.condition.threshold" class="input" type="number" min="1" step="1" />
                </label>
                <label v-else-if="form.condition.type === 'systemIdle'" class="field">
                  <span class="label">空闲超过（秒）</span>
                  <input v-model.number="form.condition.threshold" class="input" type="number" min="1" step="10" />
                </label>
              </div>
              <p class="condition-hint muted small">{{ conditionHint }}，每 5 秒检测一次。</p>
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
            <h4>执行与容错</h4>
            <div class="form-grid">
              <label class="field">
                <span class="label">失败重试次数</span>
                <input v-model.number="form.retryCount" class="input" type="number" min="0" max="5" step="1" />
              </label>
              <label class="field">
                <span class="label">重试间隔（秒）</span>
                <input v-model.number="form.retryDelay" class="input" type="number" min="0" max="60" step="1" />
              </label>
              <div class="field span-2">
                <span class="label">失败通知</span>
                <div class="row">
                  <button class="switch" :class="{ on: form.notifyOnFail }" type="button" @click="form.notifyOnFail = !form.notifyOnFail"></button>
                  <span class="muted small">动作步骤执行失败时发送系统通知</span>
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
              <div
                v-for="(step, index) in form.steps"
                :key="stepKeys[index] || index"
                class="step-row"
                :class="{
                  dragging: draggingStepIndex === index,
                  'drag-over': dragOverStepIndex === index && draggingStepIndex !== index
                }"
                @dragover="onStepDragOver(index, $event)"
                @drop="onStepDrop(index, $event)"
              >
                <span
                  class="step-drag"
                  :class="{ disabled: form.steps.length <= 1 }"
                  :draggable="form.steps.length > 1"
                  title="拖拽调整步骤顺序"
                  @dragstart="onStepDragStart(index, $event)"
                  @dragend="onStepDragEnd"
                >⋮⋮</span>
                <span class="step-index">{{ index + 1 }}</span>
                <ActionInput
                  v-model:type="step.type"
                  v-model:value="step.value"
                  v-model:content="step.content"
                  v-model:unit="step.unit"
                  v-model:keep-running="step.keepRunning"
                  :keep-running-options="keepRunningSteps"
                />
                <button class="icon-btn step-remove" type="button" title="删除步骤" @click="removeStep(index)">✕</button>
              </div>
            </div>
            <p class="steps-tip">
              步骤按顺序执行；「执行命令」「PowerShell」「Python」「发送请求」会捕获输出，后续步骤可用
              <code v-pre>{{result}}</code> 引用上一条结果，
              <code v-pre>{{result:2}}</code> 引用第 2 步结果；「发送请求」可写 <code>POST 地址|请求体</code>；「写文件」路径下方填写内容；「播放提示音」可选择音频文件。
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
  </Teleport>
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
  position: relative;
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

.step-row.dragging {
  opacity: 0.45;
}

.step-row.drag-over {
  border-color: rgba(47, 111, 237, 0.55);
  background: rgba(47, 111, 237, 0.05);
}

.step-row.drag-over::before {
  content: '';
  position: absolute;
  left: 8px;
  right: 8px;
  top: -5px;
  height: 2px;
  border-radius: 2px;
  background: var(--primary);
}

.step-drag {
  flex: none;
  width: 14px;
  margin-right: -2px;
  color: var(--text-3);
  font-size: 11px;
  line-height: 16px;
  letter-spacing: -2px;
  text-align: center;
  cursor: grab;
  user-select: none;
  transition: color 0.16s ease;
}

.step-drag:hover {
  color: var(--primary);
}

.step-drag:active {
  cursor: grabbing;
}

.step-drag.disabled {
  opacity: 0.3;
  cursor: default;
  pointer-events: none;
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

.condition-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.condition-hint {
  font-size: 12px;
}

.steps-tip code {
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11.5px;
}
</style>
