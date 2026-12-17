<script setup>
import { ref, watch, onUnmounted } from 'vue'

const props = defineProps({
  active: { type: Boolean, default: false }
})

const customs = [
  { t: '自由卡片布局', d: '多区域自定义布局，卡片内容与尺寸自由切换' },
  { t: '扩展监测卡片', d: '网速、进程占用、电池状态、风扇与显卡温度' },
  { t: '历史趋势回看', d: '按分钟记录最近 7 天数据，支持按小时 / 天查看曲线' },
  { t: '阈值告警与全屏', d: '持续超阈值自动提醒，一键进入全屏 IOnly 模式' }
]

// 卡片内容自动切换周期，用于同步进度条动画
const CYCLE_MS = 3200
const activeSet = ref(0)
// 每次重新计时更换 key，让进度条动画从头播放
const cycleKey = ref(0)
let cycleTimer = null

function stopCycle() {
  if (cycleTimer) {
    clearInterval(cycleTimer)
    cycleTimer = null
  }
}

function startCycle() {
  stopCycle()
  cycleKey.value += 1
  cycleTimer = setInterval(() => {
    activeSet.value = (activeSet.value + 1) % cardSets.length
    cycleKey.value += 1
  }, CYCLE_MS)
}

function onSelectChange() {
  if (props.active) startCycle()
}

watch(
  () => props.active,
  (v) => {
    if (v) {
      activeSet.value = 0
      startCycle()
    } else {
      stopCycle()
    }
  },
  { immediate: true }
)

onUnmounted(stopCycle)

// 将数值序列映射为 0-100 x 0-32 的折线坐标
function buildLine(values) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  return values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 100
      const y = 29 - ((value - min) / span) * 24
      return `${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
}

function chartCard(label, value, color, values) {
  const line = buildLine(values)
  return { label, value, color, line, area: `0,32 ${line} 100,32` }
}

const cardSets = [
  {
    name: '基础指标',
    cards: [
      { label: 'CPU 使用率', value: '34%', width: 34 },
      { label: '内存', value: '62%', width: 62 },
      { label: '磁盘', value: '41%', width: 41, color: 'green' },
      { label: '网络状态', value: '正常', plain: true }
    ]
  },
  {
    name: '温度频率',
    cards: [
      chartCard('CPU 频率', '3.2 GHz', 'warm', [52, 58, 55, 63, 60, 68, 65, 72, 69, 76, 73, 78]),
      chartCard('CPU 温度', '52°C', 'warm', [44, 47, 45, 50, 48, 53, 50, 55, 52, 56, 53, 52]),
      chartCard('GPU 频率', '1845 MHz', 'purple', [38, 46, 44, 56, 53, 62, 58, 68, 64, 72, 66, 70]),
      chartCard('GPU 温度', '61°C', 'warm', [48, 52, 50, 56, 53, 60, 57, 63, 59, 65, 62, 61])
    ]
  },
  {
    name: '扩展监测',
    cards: [
      chartCard('实时网速', '12.4 MB/s', 'green', [22, 30, 26, 38, 34, 46, 40, 52, 45, 56, 48, 60]),
      { label: '电池电量', value: '86%', width: 86, color: 'green' },
      { label: 'CPU 进程', value: '128 个', plain: true },
      { label: '风扇转速', value: '1420 RPM', plain: true }
    ]
  },
  {
    name: '系统信息',
    bars: [
      { k: '主机名', v: 'TOAS-PC' },
      { k: '操作系统', v: 'Windows 11 专业版' },
      { k: '局域网 IP', v: '192.168.1.10' },
      { k: '系统运行', v: '3 天 14 小时' },
      { k: '应用运行', v: '12 小时' },
      { k: 'CPU 型号', v: 'Intel Core Ultra 270K' }
    ]
  }
]
</script>

<template>
  <section class="fp-section monitor" :class="{ active }">
    <div class="fp-inner monitor-grid">
      <div class="monitor-copy">
        <span class="eyebrow reveal">IOnly 监测</span>
        <h2 class="section-title title-underline reveal">把硬件状态放在一屏里</h2>
        <p class="section-lead reveal">CPU、GPU、内存、磁盘、网速、进程与温度实时刷新，可查看最近 7 天的历史曲线，也能设置超阈值提醒。</p>

        <ul class="custom-list">
          <li v-for="(c, i) in customs" :key="c.t" class="reveal" :style="{ '--d': i * 60 + 'ms' }">
            <span class="c-dot"></span>
            <div>
              <h3>{{ c.t }}</h3>
              <p>{{ c.d }}</p>
            </div>
          </li>
        </ul>
      </div>

      <div class="dash reveal">
        <div class="dash-bar">
          <span class="dash-title">IOnly 模式</span>
          <span class="live"><i></i>实时</span>
          <label class="mode-switch">
            <span class="mode-label">卡片内容</span>
            <select v-model="activeSet" class="mode-select" @change="onSelectChange">
              <option v-for="(s, i) in cardSets" :key="s.name" :value="i">{{ s.name }}</option>
            </select>
          </label>
        </div>

        <div class="cycle-bar" aria-hidden="true">
          <i v-if="active" :key="cycleKey" :style="{ animationDuration: CYCLE_MS + 'ms' }"></i>
        </div>

        <div class="dash-body">
          <transition name="dash-switch" mode="out-in">
            <div :key="activeSet" class="dash-grid" :class="{ bars: cardSets[activeSet].bars }">
              <template v-if="cardSets[activeSet].bars">
                <div v-for="b in cardSets[activeSet].bars" :key="b.k" class="dash-bar-item">
                  <span class="bar-k">{{ b.k }}</span>
                  <span class="bar-v truncate" :title="b.v">{{ b.v }}</span>
                </div>
              </template>
              <template v-else>
                <div v-for="c in cardSets[activeSet].cards" :key="c.label" class="dash-cell" :class="{ plain: c.plain, chart: c.line }">
                  <span class="cell-label">{{ c.label }}</span>
                  <span class="cell-value">{{ c.value }}</span>
                  <div v-if="c.line" class="cell-spark" :class="c.color">
                    <svg viewBox="0 0 100 32" preserveAspectRatio="none">
                      <polygon :points="c.area" fill="currentColor" opacity="0.12" />
                      <polyline
                        :points="c.line"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.5"
                        stroke-linejoin="round"
                        stroke-linecap="round"
                        vector-effect="non-scaling-stroke"
                        pathLength="100"
                      />
                    </svg>
                  </div>
                  <div v-else-if="!c.plain" class="cell-meter" :class="c.color"><i :style="{ width: c.width + '%' }"></i></div>
                </div>
              </template>
            </div>
          </transition>
        </div>

        <div class="dash-cta">
          <router-link to="/download" class="btn primary">下载后自定义卡片样式</router-link>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.monitor {
  background: var(--bg-soft);
}

.monitor-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 56px;
  align-items: center;
}

.monitor-copy {
  order: 2;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.monitor-copy .section-lead {
  max-width: 420px;
}

.title-underline {
  display: inline-block;
  position: relative;
  padding-bottom: 16px;
}

.title-underline::after {
  content: "";
  position: absolute;
  left: 0;
  bottom: 0;
  width: 44px;
  height: 3px;
  border-radius: 2px;
  background: var(--primary);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 560ms cubic-bezier(0.22, 1, 0.36, 1) 180ms;
}

.monitor.active .title-underline::after {
  transform: scaleX(1);
}

.custom-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 6px;
}

.custom-list li {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.c-dot {
  flex: none;
  width: 8px;
  height: 8px;
  margin-top: 7px;
  border-radius: 2px;
  background: var(--primary);
}

.custom-list h3 {
  font-size: 14px;
  font-weight: 600;
}

.custom-list p {
  color: var(--text-3);
  font-size: 13px;
}

/* IOnly 仪表盘 */
.dash {
  order: 1;
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: #fff;
  box-shadow: var(--shadow-lg);
  overflow: hidden;
}

.dash-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 44px;
  padding: 0 14px;
  border-bottom: 1px solid var(--border);
  background: var(--panel-soft);
}

.dash-title {
  font-size: 13px;
  font-weight: 600;
}

.live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--accent);
  font-size: 12px;
  margin-right: auto;
}

.live i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--accent);
  animation: pulse 1.6s ease-in-out infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}

.mode-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.mode-label {
  color: var(--text-3);
  font-size: 12px;
}

.mode-select {
  appearance: none;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: #fff url("data:image/svg+xml;charset=utf-8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%232f6fed' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") no-repeat right 9px center;
  padding: 5px 28px 5px 10px;
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.mode-select:focus {
  outline: none;
  border-color: var(--primary);
}

.cycle-bar {
  height: 2px;
  background: var(--bg-soft);
  overflow: hidden;
}

.cycle-bar i {
  display: block;
  height: 100%;
  background: var(--primary);
  transform-origin: left;
  animation-name: cycle-progress;
  animation-timing-function: linear;
  animation-fill-mode: both;
}

@keyframes cycle-progress {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.dash-body {
  height: 244px;
}

.dash-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  padding: 16px;
}

.dash-grid.bars {
  grid-template-columns: 1fr;
  grid-template-rows: repeat(6, minmax(0, 1fr));
  gap: 6px;
  padding: 14px 16px;
}

.dash-bar-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 0;
  padding: 0 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-soft);
  font-size: 12.5px;
}

.monitor.active .dash-bar-item {
  animation: cell-in 440ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.monitor.active .dash-bar-item:nth-child(1) { animation-delay: 30ms; }
.monitor.active .dash-bar-item:nth-child(2) { animation-delay: 70ms; }
.monitor.active .dash-bar-item:nth-child(3) { animation-delay: 110ms; }
.monitor.active .dash-bar-item:nth-child(4) { animation-delay: 150ms; }
.monitor.active .dash-bar-item:nth-child(5) { animation-delay: 190ms; }
.monitor.active .dash-bar-item:nth-child(6) { animation-delay: 230ms; }

.bar-k {
  flex: none;
  color: var(--text-3);
}

.bar-v {
  min-width: 0;
  color: var(--text);
  font-weight: 500;
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dash-cell {
  box-sizing: border-box;
  height: 100px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
  transition: border-color 260ms ease, box-shadow 260ms ease;
}

.monitor.active .dash-cell {
  animation: cell-in 440ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.monitor.active .dash-cell:nth-child(1) { animation-delay: 40ms; }
.monitor.active .dash-cell:nth-child(2) { animation-delay: 100ms; }
.monitor.active .dash-cell:nth-child(3) { animation-delay: 160ms; }
.monitor.active .dash-cell:nth-child(4) { animation-delay: 220ms; }

@keyframes cell-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}

.dash-cell.plain {
  justify-content: center;
  gap: 6px;
}

.dash-cell.chart {
  gap: 4px;
  padding: 12px 14px;
}

.dash-cell.chart .cell-label {
  line-height: 1.3;
}

.dash-cell.chart .cell-value {
  line-height: 1.2;
}

.cell-spark {
  flex: 1;
  min-height: 0;
  color: var(--primary);
}

.cell-spark.warm { color: #f59e0b; }
.cell-spark.purple { color: #7c5cf0; }
.cell-spark.green { color: var(--accent); }

.cell-spark svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.monitor.active .cell-spark polyline {
  stroke-dasharray: 100;
  stroke-dashoffset: 100;
  animation: draw-line 900ms cubic-bezier(0.22, 1, 0.36, 1) 120ms both;
}

@keyframes draw-line {
  to { stroke-dashoffset: 0; }
}

.cell-label {
  color: var(--text-3);
  font-size: 12px;
}

.cell-value {
  font-size: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.dash-cell.plain .cell-value {
  font-size: 16px;
  color: var(--text);
}

.cell-meter {
  height: 5px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.cell-meter i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--primary);
  transform-origin: left;
}

.monitor.active .cell-meter i {
  animation: grow 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
  animation-delay: 220ms;
}

.cell-meter.warm i { background: #f59e0b; }
.cell-meter.purple i { background: #7c5cf0; }
.cell-meter.green i { background: var(--accent); }

@keyframes grow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.dash-cta {
  padding: 14px 16px;
  border-top: 1px solid var(--border);
  background: var(--panel-soft);
  text-align: center;
}

.dash-switch-enter-active,
.dash-switch-leave-active {
  transition: opacity 240ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.dash-switch-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.dash-switch-leave-to {
  opacity: 0;
  transform: translateY(-6px);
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
  .monitor-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .dash {
    display: none;
  }
}
</style>
