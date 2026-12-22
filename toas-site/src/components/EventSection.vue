<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'

const props = defineProps({
  active: { type: Boolean, default: false }
})

const steps = [
  { t: '打开网址', val: 'http://…' },
  { t: 'PowerShell', val: 'Write-Output "签到成功"' },
  { t: 'HTTP 请求', val: 'POST /webhook' },
  { t: '等待', val: '1000 毫秒' },
  { t: '写文件', val: 'log.txt' }
]

const points = [
  { t: '触发方式', d: '可按每日、每周、工作日或指定日期触发，也支持手动点击和条件触发。' },
  { t: '可执行动作', d: '通知、提示音、HTTP 请求、PowerShell、Python、写文件与等待。' },
  { t: '结果传递与重试', d: '用 {{result}} 引用上一步输出，失败后可自动重试并提醒。' },
  { t: '日历规则与日志', d: '支持每月最后一天与跳过节假日，每一步的执行结果都会记录。' }
]

// 步骤执行动画：每步约 2 秒，全部完成后停留 5 秒再循环
const current = ref(0)
const running = computed(() => current.value < steps.length)
const progress = computed(() => Math.min(100, (current.value / steps.length) * 100))
// 每次重新开始执行时更换 key，强制首步行内进度条重新播放动画
const runKey = ref(0)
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
  runKey.value += 1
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
        <h2 class="section-title reveal">到点自动执行，<span class="hl">按步骤依次完成</span></h2>
        <p class="section-lead reveal">支持定时、点击与条件触发，多个动作按顺序执行，前一步的输出可以传给后一步。</p>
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
              <span v-if="active && i === current" :key="runKey" class="row-progress"></span>
            </div>
          </div>
          <div class="card-foot" :class="{ done: !running }">
            <span class="muted">09:00 · 工作日 · 定时触发 · 失败重试</span>
            <span class="foot-bar"><i :key="runKey" :style="{ width: progress + '%' }"></i></span>
          </div>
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
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  overflow: hidden;
  transition: border-color 320ms ease, background 320ms ease, box-shadow 320ms ease, transform 320ms cubic-bezier(0.22, 1, 0.36, 1);
}

.event-row.active {
  transform: translateX(2px);
}

.row-progress {
  position: absolute;
  left: 0;
  bottom: 0;
  width: 100%;
  height: 2px;
  background: var(--primary);
  transform-origin: left;
  animation: row-progress 2s linear both;
}

@keyframes row-progress {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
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
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
  font-size: 12px;
}

.foot-bar {
  flex: 1 1 auto;
  height: 4px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.foot-bar i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--primary);
  transition: width 2s linear;
}

.card-foot.done .foot-bar i {
  background: var(--accent);
  transition: none;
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
  transition: opacity 560ms cubic-bezier(0.22, 1, 0.36, 1), transform 560ms cubic-bezier(0.22, 1, 0.36, 1);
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

@media (max-width: 480px) {
  .event-layout {
    gap: 14px;
  }

  .timeline-card {
    padding: 12px;
  }

  .event-row {
    gap: 8px;
    padding: 7px 8px;
    font-size: 11.5px;
  }

  .card-head {
    margin-bottom: 10px;
  }

  .event-points {
    gap: 8px;
  }

  .event-point {
    padding: 10px;
  }

  .event-point h3 {
    font-size: 12.5px;
  }

  .event-point p {
    font-size: 11px;
    line-height: 1.5;
  }
}
</style>
