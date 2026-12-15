<script setup>
import { ref, watch, onUnmounted } from 'vue'

const props = defineProps({
  active: { type: Boolean, default: false }
})

const customs = [
  { t: '编辑卡片内容', d: '每张卡片可在多种内容模式间自由切换' },
  { t: '全屏监控', d: '一键进入全屏 IOnly 模式，专注查看状态' },
  { t: '布局导入 / 导出', d: '布局保存为 .iolyt 文件，支持导入导出' }
]

const activeSet = ref(0)
let cycleTimer = null

function stopCycle() {
  if (cycleTimer) {
    clearInterval(cycleTimer)
    cycleTimer = null
  }
}

function startCycle() {
  stopCycle()
  cycleTimer = setInterval(() => {
    activeSet.value = (activeSet.value + 1) % cardSets.length
  }, 3200)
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
      { label: 'CPU 频率', value: '3.2 GHz', width: 72, color: 'warm' },
      { label: 'CPU 温度', value: '52°C', width: 52, color: 'warm' },
      { label: 'GPU 频率', value: '1845 MHz', width: 68, color: 'purple' },
      { label: 'GPU 温度', value: '61°C', width: 61, color: 'warm' }
    ]
  },
  {
    name: '系统信息',
    cards: [
      { label: '系统运行', value: '3 天 14 小时', plain: true },
      { label: '应用运行', value: '12 小时', plain: true },
      { label: '系统版本', value: 'Windows 11', plain: true },
      { label: '局域网 IP', value: '192.168.1.10', plain: true }
    ]
  }
]
</script>

<template>
  <section class="fp-section monitor" :class="{ active }">
    <div class="fp-inner monitor-grid">
      <div class="monitor-copy">
        <span class="eyebrow reveal">IOnly 监测</span>
        <h2 class="section-title title-underline reveal">全屏监控，硬件状态尽收眼底</h2>
        <p class="section-lead reveal">CPU、GPU、内存、磁盘、网络等指标实时刷新，卡片样式自由切换。</p>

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
            <select v-model="activeSet" class="mode-select">
              <option v-for="(s, i) in cardSets" :key="s.name" :value="i">{{ s.name }}</option>
            </select>
          </label>
        </div>

        <div class="dash-body">
          <transition name="dash-switch" mode="out-in">
            <div :key="activeSet" class="dash-grid">
              <div v-for="c in cardSets[activeSet].cards" :key="c.label" class="dash-cell" :class="{ plain: c.plain }">
                <span class="cell-label">{{ c.label }}</span>
                <span class="cell-value">{{ c.value }}</span>
                <div v-if="!c.plain" class="cell-meter" :class="c.color"><i :style="{ width: c.width + '%' }"></i></div>
              </div>
            </div>
          </transition>
        </div>

        <div class="dash-cta">
          <router-link to="/download" class="btn primary">全部样式请下载工具箱</router-link>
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

.dash-body {
  height: 244px;
}

.dash-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  padding: 16px;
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
