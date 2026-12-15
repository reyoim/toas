<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const customs = [
  { t: '编辑卡片内容', d: '每张卡片可在多种内容模式间自由切换' },
  { t: '全屏监控', d: '一键进入全屏 IOnly 模式，专注查看状态' },
  { t: '布局导入 / 导出', d: '布局保存为 .iolyt 文件，支持导入导出' }
]
</script>

<template>
  <section class="fp-section monitor" :class="{ active }">
    <div class="fp-inner monitor-grid">
      <div class="monitor-copy">
        <span class="eyebrow reveal">IOnly 监测</span>
        <h2 class="section-title title-underline reveal">全屏监控，硬件状态尽收眼底</h2>
        <p class="section-lead reveal">CPU、GPU、内存、磁盘、网络等指标实时刷新，布局随心自定义。</p>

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
        </div>
        <div class="dash-grid">
          <div class="dash-cell">
            <span class="cell-label">CPU 使用率</span>
            <span class="cell-value">34%</span>
            <div class="cell-meter"><i style="width: 34%"></i></div>
          </div>
          <div class="dash-cell">
            <span class="cell-label">内存</span>
            <span class="cell-value">62%</span>
            <div class="cell-meter"><i style="width: 62%"></i></div>
          </div>
          <div class="dash-cell">
            <span class="cell-label">CPU 温度</span>
            <span class="cell-value">52°C</span>
            <div class="cell-meter warm"><i style="width: 52%"></i></div>
          </div>
          <div class="dash-cell">
            <span class="cell-label">GPU 频率</span>
            <span class="cell-value">1845MHz</span>
            <div class="cell-meter purple"><i style="width: 68%"></i></div>
          </div>
        </div>
        <div class="dash-chart">
          <svg viewBox="0 0 200 40" preserveAspectRatio="none">
            <path class="chart-line" d="M0 30 L20 26 L40 30 L60 20 L80 24 L100 14 L120 18 L140 10 L160 14 L180 8 L200 12" />
          </svg>
        </div>
        <div class="dash-edit">
          <div class="edit-mock">
            <span class="edit-mock-label">卡片内容</span>
            <span class="edit-mock-select mono">CPU 频率 ▾</span>
          </div>
          <span class="edit-hint">每张卡片可切换内容模式</span>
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
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: 56px;
  align-items: center;
}

.monitor-copy {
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
  justify-content: space-between;
  height: 40px;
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

.dash-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
  padding: 16px;
}

.dash-cell {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--panel-soft);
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
  animation: grow 1.1s ease;
}

.cell-meter.warm i { background: #f59e0b; }
.cell-meter.purple i { background: #7c5cf0; }

@keyframes grow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.dash-chart {
  padding: 0 16px 12px;
}

.dash-chart svg {
  width: 100%;
  height: 44px;
  display: block;
}

.chart-line {
  fill: none;
  stroke: var(--primary);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-dasharray: 260;
  stroke-dashoffset: 260;
  animation: draw 1.4s ease forwards;
}

@keyframes draw {
  to { stroke-dashoffset: 0; }
}

.dash-edit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin: 0 16px 16px;
  padding: 12px;
  border: 1.5px dashed var(--border-strong);
  border-radius: 8px;
}

.edit-mock {
  display: flex;
  align-items: center;
  gap: 8px;
}

.edit-mock-label {
  color: var(--text-3);
  font-size: 12.5px;
}

.edit-mock-select {
  padding: 4px 10px;
  border: 1px solid var(--border);
  border-radius: 6px;
  background: var(--panel-soft);
  color: var(--primary);
  font-size: 12px;
}

.edit-hint {
  color: var(--text-3);
  font-size: 12px;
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
  .monitor-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .dash {
    display: none;
  }
}
</style>
