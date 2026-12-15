<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'

const props = defineProps({
  active: { type: Boolean, default: false }
})

const steps = [
  { t: '打开网址', val: 'http://…' },
  { t: '执行命令', val: 'taskkill /F /IM msedge.exe' },
  { t: '打开程序', val: 'notepad.exe' },
  { t: '等待', val: '5 秒' }
]

const points = [
  { t: '灵活触发', d: '每日 / 每周 / 指定日期，支持定时与点击。' },
  { t: '结果传递', d: '上一步命令输出可被 {{result}} 引用。' },
  { t: '邮件提醒', d: '配置 SMTP 后，触发时自动发送邮件。' },
  { t: '触发日志', d: '每一步执行结果独立记录，异常可追溯。' }
]

// 步骤执行动画：每步约 2 秒，全部完成后停留 5 秒再循环
const current = ref(0)
const running = computed(() => current.value < steps.length)
let timer = null

function schedule() {
  stop()
  if (current.value >= steps.length) {
    timer = setTimeout(() => {
      current.value = 0
      schedule()
    }, 5000)
  } else {
    timer = setTimeout(() => {
      current.value += 1
      schedule()
    }, 2000)
  }
}

function start() {
  stop()
  current.value = 0
  schedule()
}

function stop() {
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
}

watch(() => props.active, (v) => (v ? start() : stop()), { immediate: true })
onUnmounted(stop)
</script>

<template>
  <section class="fp-section event" :class="{ active }">
    <div class="fp-inner">
      <div class="fp-head">
        <span class="eyebrow reveal">事件提醒</span>
        <h2 class="section-title reveal">到点自动执行，<span class="hl">多步骤串行编排</span></h2>
        <p class="section-lead reveal">动作按顺序执行，命令输出可传递到后续步骤。</p>
      </div>

      <div class="event-layout">
        <div class="timeline-card card reveal">
          <div class="card-head">
            <span class="card-title">学校签到</span>
            <span class="badge" :class="running ? 'blue' : 'green'">{{ running ? '执行中…' : '已完成' }}</span>
          </div>
          <div class="event-rows">
            <div
              v-for="(s, i) in steps"
              :key="s.t"
              class="event-row"
              :class="{ done: i < current, active: i === current }"
            >
              <span class="step-num">
                <template v-if="i < current">✓</template>
                <template v-else>{{ i + 1 }}</template>
              </span>
              <span class="step-tag">{{ s.t }}</span>
              <span class="step-val mono">{{ s.val }}</span>
              <span class="step-status">
                <template v-if="i < current">完成</template>
                <template v-else-if="i === current">执行中</template>
                <template v-else>待执行</template>
              </span>
            </div>
          </div>
          <div class="card-foot muted">09:00 · 每日 · 定时触发</div>
        </div>

        <div class="event-points">
          <div v-for="(p, i) in points" :key="p.t" class="event-point reveal" :style="{ '--d': i * 60 + 'ms' }">
            <h3>{{ p.t }}</h3>
            <p>{{ p.d }}</p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.event {
  background: var(--bg-soft);
}

.hl {
  color: var(--primary);
}

.event-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
  gap: 48px;
  align-items: center;
}

.timeline-card {
  padding: 20px;
}

.card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
}

.badge.green {
  color: #16a34a;
  background: rgba(22, 163, 74, 0.12);
}

.badge.blue {
  color: var(--primary);
  background: rgba(47, 111, 237, 0.12);
}

.event-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.event-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  transition: border-color 220ms ease, background 220ms ease;
}

.event-row.done {
  border-color: rgba(22, 163, 74, 0.35);
  background: rgba(22, 163, 74, 0.05);
}

.event-row.active {
  border-color: var(--primary);
  background: rgba(47, 111, 237, 0.06);
  box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.08);
}

.step-num {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  background: #cbd5e1;
  color: #fff;
  font-size: 12px;
  font-weight: 600;
  transition: background 220ms ease;
}

.event-row.active .step-num {
  background: var(--primary);
  animation: step-pulse 900ms ease-in-out infinite;
}

.event-row.done .step-num {
  background: #16a34a;
}

@keyframes step-pulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(47, 111, 237, 0.4); }
  50% { box-shadow: 0 0 0 5px rgba(47, 111, 237, 0); }
}

.step-tag {
  flex: none;
  min-width: 68px;
  color: var(--text-2);
  font-size: 12.5px;
  font-weight: 500;
}

.step-val {
  flex: 1;
  min-width: 0;
  color: var(--text-3);
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.step-status {
  flex: none;
  font-size: 12px;
  color: var(--text-3);
}

.event-row.active .step-status {
  color: var(--primary);
  font-weight: 600;
}

.event-row.done .step-status {
  color: #16a34a;
}

.card-foot {
  margin-top: 14px;
  font-size: 12px;
}

.event-points {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.event-point {
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--bg);
}

.event-point h3 {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 4px;
}

.event-point p {
  color: var(--text-3);
  font-size: 12.5px;
  line-height: 1.6;
}

.reveal {
  opacity: 0;
  transform: translateY(14px);
  transition: opacity 480ms ease, transform 480ms ease;
  transition-delay: var(--d, 0ms);
}

.active .reveal {
  opacity: 1;
  transform: none;
}

@media (max-width: 860px) {
  .event-layout {
    grid-template-columns: 1fr;
    gap: 24px;
  }
}
</style>
