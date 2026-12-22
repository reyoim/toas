<script setup>
import { ref, computed, watch, onUnmounted } from 'vue'

const props = defineProps({
  active: { type: Boolean, default: false }
})

const customs = [
  { t: '自由卡片布局', d: '多区域自定义布局，卡片内容与尺寸自由切换' },
  { t: '扩展监测卡片', d: '网速、进程占用、电池状态、风扇与显卡温度' },
  { t: '历史趋势回看', d: '按分钟记录最近 7 天数据，支持按小时 / 天查看曲线' },
  { t: '阈值告警与全屏', d: '持续超阈值自动提醒，一键进入全屏 IOnly 模式' }
]

const MODES = [
  { key: 'overview', label: '总览' },
  { key: 'thermal', label: '温度频率' },
  { key: 'extended', label: '扩展监测' },
  { key: 'system', label: '系统信息' }
]

const CYCLE_MS = 4600
const LIVE_MS = 650
const RING_CIRC = 150.8

const activeMode = ref(0)
const cycleKey = ref(0)
const tick = ref(0)
let cycleTimer = null
let liveTimer = null

function stopCycle() {
  if (cycleTimer) {
    clearInterval(cycleTimer)
    cycleTimer = null
  }
}

function stopLive() {
  if (liveTimer) {
    clearInterval(liveTimer)
    liveTimer = null
  }
}

function startLive() {
  stopLive()
  liveTimer = setInterval(() => {
    tick.value += 1
  }, LIVE_MS)
}

function startCycle() {
  stopCycle()
  cycleKey.value += 1
  cycleTimer = setInterval(() => {
    activeMode.value = (activeMode.value + 1) % MODES.length
    cycleKey.value += 1
  }, CYCLE_MS)
}

function selectMode(index) {
  if (!props.active) return
  activeMode.value = index
  startCycle()
}

watch(
  () => props.active,
  (v) => {
    if (v) {
      activeMode.value = 0
      startCycle()
      startLive()
    } else {
      stopCycle()
      stopLive()
    }
  },
  { immediate: true }
)

onUnmounted(() => {
  stopCycle()
  stopLive()
})

function clampValue(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, value))
}

// 用双正弦叠加模拟连续变化的硬件采样曲线
function waveSeries(t, base, amp, freq, phase, count = 28, spacing = 0.55, min = -Infinity, max = Infinity) {
  const values = []
  for (let i = 0; i < count; i += 1) {
    const x = t - (count - 1 - i) * spacing
    const value =
      base +
      Math.sin(x * freq + phase) * amp +
      Math.sin(x * freq * 2.17 + phase * 1.6) * amp * 0.36
    values.push(clampValue(value, min, max))
  }
  return values
}

function smoothPath(points) {
  if (points.length < 2) return ''
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1]
    const [x1, y1] = points[i]
    const cx = (x0 + x1) / 2
    d += ` C ${cx.toFixed(1)} ${y0.toFixed(1)}, ${cx.toFixed(1)} ${y1.toFixed(1)}, ${x1.toFixed(1)} ${y1.toFixed(1)}`
  }
  return d
}

function makeChart(values, width, height, min = 0, max = 100) {
  const padY = 5
  const span = max - min || 1
  const points = values.map((value, index) => [
    (index / (values.length - 1)) * width,
    height - padY - ((clampValue(value, min, max) - min) / span) * (height - padY * 2)
  ])
  const path = smoothPath(points)
  const last = points[points.length - 1] || [width, height / 2]
  return {
    path,
    area: `${path} L ${width} ${height} L 0 ${height} Z`,
    last,
    points
  }
}

const overview = computed(() => {
  const t = tick.value
  const cpuSeries = waveSeries(t, 36, 11, 0.31, 0.4, 28, 0.55, 4, 96)
  const gpuSeries = waveSeries(t, 48, 15, 0.24, 1.7, 28, 0.55, 4, 96)
  const cpu = Math.round(cpuSeries[cpuSeries.length - 1])
  const prevCpu = Math.round(cpuSeries[cpuSeries.length - 2])
  const gpu = Math.round(gpuSeries[gpuSeries.length - 1])
  const mem = Math.round(clampValue(62 + Math.sin(t * 0.2) * 3 + Math.sin(t * 0.55) * 1.2, 20, 96))
  const disk = Math.round(clampValue(41 + Math.sin(t * 0.12) * 1.5, 10, 90))
  const cpuDelta = cpu - prevCpu
  const cpuChart = makeChart(cpuSeries, 300, 92, 0, 100)
  const gpuChart = makeChart(gpuSeries, 300, 92, 0, 100)
  const temp = Math.round(52 + Math.sin(t * 0.26 + 0.7) * 4)
  const fan = Math.round(1422 + Math.sin(t * 0.48) * 95)
  const netDown = Math.max(0.2, 12.4 + Math.sin(t * 0.5) * 4.8 + Math.sin(t * 1.2 + 1) * 1.6).toFixed(1)
  const netUp = Math.max(0.1, 2.2 + Math.sin(t * 0.45 + 1.2) * 1).toFixed(1)
  return {
    gauges: [
      {
        label: 'CPU 使用率',
        value: cpu,
        color: 'blue',
        detail: cpuDelta === 0 ? '保持稳定' : `${cpuDelta > 0 ? '↑' : '↓'} ${Math.abs(cpuDelta)}%`
      },
      { label: '内存占用', value: mem, color: 'green', detail: '8.2 / 13.2 GB' },
      { label: 'GPU 负载', value: gpu, color: 'purple', detail: '显存 3.1 GB' }
    ],
    cpuPath: cpuChart.path,
    gpuPath: gpuChart.path,
    cpuArea: cpuChart.area,
    gpuArea: gpuChart.area,
    cpuPoint: cpuChart.last,
    gpuPoint: gpuChart.last,
    disk,
    temp,
    fan,
    netDown,
    netUp
  }
})

const thermalCards = computed(() => {
  const t = tick.value
  const defs = [
    { label: 'CPU 频率', base: 3.2, amp: 0.28, freq: 0.33, phase: 0.2, unit: 'GHz', decimals: 1, range: [2.6, 3.9], color: 'amber' },
    { label: 'CPU 温度', base: 52, amp: 4.5, freq: 0.27, phase: 0.8, unit: '°C', decimals: 0, range: [42, 64], color: 'amber' },
    { label: 'GPU 频率', base: 1845, amp: 95, freq: 0.35, phase: 1.5, unit: 'MHz', decimals: 0, range: [1680, 2010], color: 'purple' },
    { label: 'GPU 温度', base: 61, amp: 5.2, freq: 0.3, phase: 2.1, unit: '°C', decimals: 0, range: [50, 74], color: 'green' }
  ]
  return defs.map((item) => {
    const values = waveSeries(t, item.base, item.amp, item.freq, item.phase, 24, 0.55, item.range[0], item.range[1])
    const last = values[values.length - 1]
    const prev = values[values.length - 2]
    const delta = last - prev
    const flat = Math.abs(delta) < item.amp * 0.07
    const chart = makeChart(values, 140, 44, item.range[0], item.range[1])
    const value = item.decimals
      ? `${last.toFixed(item.decimals)} ${item.unit}`
      : `${Math.round(last)}${item.unit}`
    return {
      ...item,
      value,
      trend: flat ? '持平' : delta > 0 ? '上升' : '回落',
      trendDir: flat ? 'flat' : delta > 0 ? 'up' : 'down',
      path: chart.path,
      area: chart.area,
      point: chart.last
    }
  })
})

const extended = computed(() => {
  const t = tick.value
  const downRaw = waveSeries(t, 12.4, 4.8, 0.42, 0.2, 24, 0.55, 0.6, 30)
  const upRaw = waveSeries(t, 2.2, 1.05, 0.5, 1.3, 24, 0.55, 0.1, 8)
  const downChart = makeChart(downRaw, 300, 84, 0, 30)
  const upChart = makeChart(upRaw, 300, 84, 0, 30)
  const procDefs = [
    { name: 'chrome.exe', base: 23, amp: 6, color: 'blue' },
    { name: 'Code.exe', base: 14, amp: 4, color: 'green' },
    { name: 'explorer.exe', base: 7, amp: 2, color: 'slate' },
    { name: 'ToAS.exe', base: 5, amp: 2, color: 'purple' }
  ]
  const processes = procDefs.map((p, i) => ({
    ...p,
    value: Math.max(1, Math.round(p.base + Math.sin((t + i * 1.3) * 0.55) * p.amp))
  }))
  const battery = Math.round(clampValue(86 + Math.sin(t * 0.12), 80, 96))
  const fan = Math.round(1422 + Math.sin(t * 0.48) * 95)
  return {
    down: downRaw[downRaw.length - 1].toFixed(1),
    up: upRaw[upRaw.length - 1].toFixed(1),
    downPath: downChart.path,
    upPath: upChart.path,
    downArea: downChart.area,
    upArea: upChart.area,
    downPoint: downChart.last,
    upPoint: upChart.last,
    processes,
    battery,
    fan
  }
})

const system = computed(() => {
  const t = tick.value
  const bars = waveSeries(t, 38, 13, 0.3, 0.5, 26, 0.55, 5, 94).map((v) => Math.round(v))
  const minutes = 12 + (Math.floor(t / 2) % 48)
  return {
    info: [
      { k: '主机名', v: 'TOAS-PC' },
      { k: '操作系统', v: 'Windows 11 专业版' },
      { k: '局域网 IP', v: '192.168.1.10' },
      { k: 'CPU 型号', v: 'Intel Core Ultra 270K' }
    ],
    bars,
    cpu: bars[bars.length - 1],
    uptime: `3 天 14 小时 ${minutes} 分`
  }
})
</script>

<template>
  <section class="fp-section monitor" :class="{ active }">
    <div class="fp-inner monitor-grid">
      <div class="monitor-copy">
        <span class="eyebrow reveal">IOnly 监测</span>
        <h2 class="section-title title-underline reveal">信息监测模式，<br>可自定义监测卡片</h2>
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
        <div class="dash-top">
          <div class="win-dots" aria-hidden="true">
            <span class="red"></span>
            <span class="yellow"></span>
            <span class="green"></span>
          </div>
          <div class="dash-title-group">
            <span class="dash-title">IOnly 监测</span>
            <span class="dash-sub mono">Performance Monitor</span>
          </div>
          <span class="live"><i></i>实时采样</span>
        </div>

        <div class="dash-tabs" role="tablist" aria-label="IOnly 监测面板">
          <button
            v-for="(m, i) in MODES"
            :key="m.key"
            type="button"
            class="dash-tab"
            :class="{ active: activeMode === i }"
            role="tab"
            :aria-selected="activeMode === i"
            @click="selectMode(i)"
          >
            {{ m.label }}
          </button>
          <span class="tab-progress" aria-hidden="true">
            <i v-if="active" :key="cycleKey" :style="{ animationDuration: CYCLE_MS + 'ms' }"></i>
          </span>
        </div>

        <div class="dash-body">
          <transition name="panel-switch" mode="out-in">
            <!-- 总览 -->
            <div v-if="activeMode === 0" key="overview" class="dash-panel overview-panel">
              <div class="gauge-row">
                <div v-for="g in overview.gauges" :key="g.label" class="gauge-card">
                  <div class="gauge-ring" :class="g.color">
                    <svg viewBox="0 0 64 64" aria-hidden="true">
                      <circle class="gauge-track" cx="32" cy="32" r="24" />
                      <circle
                        class="gauge-fill"
                        cx="32"
                        cy="32"
                        r="24"
                        :stroke-dasharray="RING_CIRC"
                        :stroke-dashoffset="RING_CIRC * (1 - g.value / 100)"
                        transform="rotate(-90 32 32)"
                      />
                    </svg>
                    <span class="gauge-num">{{ g.value }}<small>%</small></span>
                  </div>
                  <div class="gauge-meta">
                    <span>{{ g.label }}</span>
                    <b>{{ g.detail }}</b>
                  </div>
                </div>
              </div>

              <div class="chart-card">
                <div class="chart-head">
                  <span class="chart-title">CPU / GPU 负载曲线</span>
                  <div class="legend">
                    <span><i class="cpu"></i>CPU</span>
                    <span><i class="gpu"></i>GPU</span>
                  </div>
                </div>
                <div class="main-chart-wrap">
                  <svg class="main-chart" viewBox="0 0 300 92" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="monitor-cpu-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#60a5fa" stop-opacity="0.34" />
                        <stop offset="100%" stop-color="#60a5fa" stop-opacity="0" />
                      </linearGradient>
                      <linearGradient id="monitor-gpu-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#a78bfa" stop-opacity="0.26" />
                        <stop offset="100%" stop-color="#a78bfa" stop-opacity="0" />
                      </linearGradient>
                    </defs>
                    <line v-for="n in 4" :key="n" x1="0" :y1="10 + (n - 1) * 24" x2="300" :y2="10 + (n - 1) * 24" class="chart-grid" />
                    <path :d="overview.gpuArea" fill="url(#monitor-gpu-fill)" />
                    <path :d="overview.cpuArea" fill="url(#monitor-cpu-fill)" />
                    <path :d="overview.gpuPath" class="chart-line gpu" />
                    <path :d="overview.cpuPath" class="chart-line cpu" />
                    <circle :cx="overview.gpuPoint[0]" :cy="overview.gpuPoint[1]" r="4.5" class="chart-dot-halo gpu" />
                    <circle :cx="overview.gpuPoint[0]" :cy="overview.gpuPoint[1]" r="2.3" class="chart-dot gpu" />
                    <circle :cx="overview.cpuPoint[0]" :cy="overview.cpuPoint[1]" r="4.5" class="chart-dot-halo cpu" />
                    <circle :cx="overview.cpuPoint[0]" :cy="overview.cpuPoint[1]" r="2.3" class="chart-dot cpu" />
                  </svg>
                  <span class="chart-scan" aria-hidden="true"></span>
                </div>
              </div>

              <div class="mini-row">
                <div class="mini-card">
                  <div class="mini-head"><span>磁盘</span><b>{{ overview.disk }}%</b></div>
                  <div class="meter"><i :style="{ width: overview.disk + '%' }"></i></div>
                </div>
                <div class="mini-card">
                  <div class="mini-head"><span>实时网速</span><b class="green">↓ {{ overview.netDown }} <small>MB/s</small></b></div>
                  <div class="mini-sub">↑ {{ overview.netUp }} MB/s</div>
                </div>
                <div class="mini-card">
                  <div class="mini-head"><span>CPU 温度</span><b class="amber">{{ overview.temp }}°C</b></div>
                  <div class="mini-sub">风扇 {{ overview.fan }} RPM</div>
                </div>
              </div>
            </div>

            <!-- 温度频率 -->
            <div v-else-if="activeMode === 1" key="thermal" class="dash-panel">
              <div class="thermal-grid">
                <div v-for="item in thermalCards" :key="item.label" class="thermal-card" :class="item.color">
                  <div class="thermal-head">
                    <span>{{ item.label }}</span>
                    <em :class="item.trendDir">{{ item.trend }}</em>
                  </div>
                  <div class="thermal-value">{{ item.value }}</div>
                  <div class="spark-wrap">
                    <svg viewBox="0 0 140 44" preserveAspectRatio="none" aria-hidden="true">
                      <path :d="item.area" fill="currentColor" opacity="0.14" />
                      <path :d="item.path" class="spark-path" fill="none" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round" />
                      <circle :cx="item.point[0]" :cy="item.point[1]" r="2.4" fill="currentColor" />
                    </svg>
                  </div>
                </div>
              </div>
            </div>

            <!-- 扩展监测 -->
            <div v-else-if="activeMode === 2" key="extended" class="dash-panel extended-panel">
              <div class="chart-card net-card">
                <div class="chart-head">
                  <span class="chart-title">实时网络吞吐</span>
                  <div class="net-totals">
                    <span class="green">↓ {{ extended.down }} MB/s</span>
                    <span class="purple">↑ {{ extended.up }} MB/s</span>
                  </div>
                </div>
                <div class="main-chart-wrap">
                  <svg class="main-chart" viewBox="0 0 300 84" preserveAspectRatio="none">
                    <line v-for="n in 3" :key="n" x1="0" :y1="12 + (n - 1) * 28" x2="300" :y2="12 + (n - 1) * 28" class="chart-grid" />
                    <path :d="extended.upArea" fill="url(#monitor-up-fill)" />
                    <path :d="extended.downArea" fill="url(#monitor-down-fill)" />
                    <path :d="extended.upPath" class="chart-line purple" />
                    <path :d="extended.downPath" class="chart-line green" />
                    <circle :cx="extended.downPoint[0]" :cy="extended.downPoint[1]" r="2.4" class="chart-dot green" />
                    <circle :cx="extended.upPoint[0]" :cy="extended.upPoint[1]" r="2.4" class="chart-dot purple" />
                    <defs>
                      <linearGradient id="monitor-down-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#34d399" stop-opacity="0.3" />
                        <stop offset="100%" stop-color="#34d399" stop-opacity="0" />
                      </linearGradient>
                      <linearGradient id="monitor-up-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#a78bfa" stop-opacity="0.22" />
                        <stop offset="100%" stop-color="#a78bfa" stop-opacity="0" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <span class="chart-scan" aria-hidden="true"></span>
                </div>
              </div>

              <div class="ext-grid">
                <div class="process-card">
                  <div class="mini-title">进程占用 Top</div>
                  <div v-for="p in extended.processes" :key="p.name" class="proc-row">
                    <span class="proc-name mono">{{ p.name }}</span>
                    <div class="meter"><i :class="p.color" :style="{ width: Math.min(100, p.value * 3) + '%' }"></i></div>
                    <b>{{ p.value }}%</b>
                  </div>
                </div>
                <div class="ext-side">
                  <div class="side-card">
                    <span>电池电量</span>
                    <b class="green">{{ extended.battery }}%</b>
                    <div class="meter"><i class="green" :style="{ width: extended.battery + '%' }"></i></div>
                  </div>
                  <div class="side-card">
                    <span>风扇转速</span>
                    <b class="amber">{{ extended.fan }} <small>RPM</small></b>
                  </div>
                </div>
              </div>
            </div>

            <!-- 系统信息 -->
            <div v-else key="system" class="dash-panel system-panel">
              <div class="sys-grid">
                <div v-for="item in system.info" :key="item.k" class="sys-card">
                  <span>{{ item.k }}</span>
                  <b>{{ item.v }}</b>
                </div>
              </div>
              <div class="load-history">
                <div class="chart-head">
                  <span class="chart-title">CPU 负载历史</span>
                  <span class="load-meta">当前 {{ system.cpu }}% · 运行 {{ system.uptime }}</span>
                </div>
                <div class="hist-bars">
                  <i v-for="(v, idx) in system.bars" :key="idx" :style="{ height: Math.max(8, v) + '%' }"></i>
                </div>
              </div>
            </div>
          </transition>
        </div>

        <div class="dash-cta">
          <router-link to="/download" class="btn primary">下载后自定义卡片样式</router-link>
          <span class="dash-hint">卡片与布局可在 IOnly 中自由调整</span>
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

/* IOnly 深色监测面板 */
.dash {
  order: 1;
  min-width: 0;
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.22);
  border-radius: 14px;
  background: linear-gradient(160deg, #121b2f 0%, #0b1220 100%);
  box-shadow: 0 26px 60px rgba(8, 15, 30, 0.42);
  color: #e2e8f0;
}

.dash-top {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 42px;
  padding: 0 14px;
  border-bottom: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(255, 255, 255, 0.03);
}

.win-dots {
  display: inline-flex;
  gap: 6px;
}

.win-dots span {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.win-dots .red { background: #f87171; }
.win-dots .yellow { background: #fbbf24; }
.win-dots .green { background: #34d399; }

.dash-title-group {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-left: 4px;
}

.dash-title {
  font-size: 13px;
  font-weight: 600;
  color: #f8fafc;
}

.dash-sub {
  color: #64748b;
  font-size: 10.5px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.live {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: #86efac;
  font-size: 11.5px;
}

.live i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.55);
  animation: live-ping 1.8s ease-out infinite;
}

@keyframes live-ping {
  0% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0.55); }
  70% { box-shadow: 0 0 0 7px rgba(52, 211, 153, 0); }
  100% { box-shadow: 0 0 0 0 rgba(52, 211, 153, 0); }
}

.dash-tabs {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px 0;
  border-bottom: 1px solid rgba(148, 163, 184, 0.12);
}

.dash-tab {
  padding: 6px 10px 8px;
  border: none;
  border-radius: 7px 7px 0 0;
  background: transparent;
  color: #94a3b8;
  font-size: 12px;
  cursor: pointer;
  transition: color 220ms ease, background 220ms ease;
}

.dash-tab:hover {
  color: #e2e8f0;
}

.dash-tab.active {
  color: #93c5fd;
  background: rgba(96, 165, 250, 0.12);
  font-weight: 600;
}

.tab-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  overflow: hidden;
  background: rgba(148, 163, 184, 0.08);
}

.tab-progress i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #60a5fa, #a78bfa);
  transform-origin: left;
  animation-name: tab-progress;
  animation-timing-function: linear;
  animation-fill-mode: both;
}

@keyframes tab-progress {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}

.dash-body {
  height: 292px;
  position: relative;
}

.dash-panel {
  height: 100%;
  box-sizing: border-box;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.panel-switch-enter-active,
.panel-switch-leave-active {
  transition: opacity 220ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}

.panel-switch-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.panel-switch-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

/* 总览 */
.gauge-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.gauge-card {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.035);
}

.gauge-ring {
  position: relative;
  flex: none;
  width: 48px;
  height: 48px;
}

.gauge-ring svg {
  display: block;
  width: 100%;
  height: 100%;
}

.gauge-track {
  fill: none;
  stroke: rgba(148, 163, 184, 0.16);
  stroke-width: 5;
}

.gauge-fill {
  fill: none;
  stroke: #60a5fa;
  stroke-width: 5;
  stroke-linecap: round;
  transition: stroke-dashoffset 620ms cubic-bezier(0.22, 1, 0.36, 1);
}

.gauge-ring.green .gauge-fill { stroke: #34d399; }
.gauge-ring.purple .gauge-fill { stroke: #a78bfa; }

.gauge-num {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: baseline;
  justify-content: center;
  color: #f1f5f9;
  font-size: 13px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  padding-top: 16px;
}

.gauge-num small {
  font-size: 8px;
  font-weight: 500;
  color: #94a3b8;
  margin-left: 1px;
}

.gauge-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.gauge-meta span {
  color: #94a3b8;
  font-size: 10.5px;
  white-space: nowrap;
}

.gauge-meta b {
  color: #cbd5e1;
  font-size: 10.5px;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.chart-card {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.03);
}

.chart-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.chart-title {
  color: #cbd5e1;
  font-size: 11.5px;
  font-weight: 600;
}

.legend {
  display: inline-flex;
  gap: 12px;
  color: #94a3b8;
  font-size: 10.5px;
}

.legend span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend i {
  width: 8px;
  height: 2px;
  border-radius: 2px;
}

.legend i.cpu { background: #60a5fa; }
.legend i.gpu { background: #a78bfa; }

.main-chart-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.main-chart {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.chart-grid {
  stroke: rgba(148, 163, 184, 0.12);
  stroke-width: 1;
  stroke-dasharray: 3 4;
  vector-effect: non-scaling-stroke;
}

.chart-line {
  fill: none;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
  transition: d 600ms linear;
}

.chart-line.cpu { stroke: #60a5fa; }
.chart-line.gpu { stroke: #a78bfa; }
.chart-line.green { stroke: #34d399; }
.chart-line.purple { stroke: #a78bfa; }

.chart-dot {
  transition: cx 600ms linear, cy 600ms linear;
}

.chart-dot.cpu { fill: #93c5fd; }
.chart-dot.gpu { fill: #c4b5fd; }
.chart-dot.green { fill: #6ee7b7; }
.chart-dot.purple { fill: #c4b5fd; }

.chart-dot-halo {
  fill: none;
  stroke: #93c5fd;
  stroke-width: 1;
  opacity: 0.5;
  animation: dot-halo 1.6s ease-out infinite;
}

.chart-dot-halo.gpu {
  stroke: #c4b5fd;
}

@keyframes dot-halo {
  0% { r: 2.5; opacity: 0.65; }
  100% { r: 9; opacity: 0; }
}

.chart-scan {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 38px;
  background: linear-gradient(90deg, transparent, rgba(96, 165, 250, 0.12));
  border-right: 1px solid rgba(147, 197, 253, 0.28);
  animation: chart-scan 4.8s linear infinite;
  pointer-events: none;
}

@keyframes chart-scan {
  from { transform: translateX(-40px); }
  to { transform: translateX(420px); }
}

.mini-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.mini-card {
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.03);
}

.mini-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.mini-head span {
  color: #94a3b8;
  font-size: 10.5px;
}

.mini-head b {
  color: #e2e8f0;
  font-size: 11.5px;
  font-weight: 600;
  white-space: nowrap;
}

.mini-sub {
  margin-top: 3px;
  color: #64748b;
  font-size: 10px;
  white-space: nowrap;
}

.green { color: #34d399; }
.amber { color: #fbbf24; }
.purple { color: #c4b5fd; }

.meter {
  flex: 1;
  min-width: 0;
  height: 4px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.16);
  overflow: hidden;
}

.meter i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: #60a5fa;
  transition: width 620ms cubic-bezier(0.22, 1, 0.36, 1);
}

.meter i.green { background: #34d399; }
.meter i.purple { background: #a78bfa; }
.meter i.slate { background: #94a3b8; }

.mini-card .meter {
  margin-top: 8px;
}

/* 温度频率 */
.thermal-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-rows: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.thermal-card {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 10px 12px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.03);
  color: #fbbf24;
}

.thermal-card.purple { color: #a78bfa; }
.thermal-card.green { color: #34d399; }

.thermal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.thermal-head span {
  color: #94a3b8;
  font-size: 11px;
}

.thermal-head em {
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 9.5px;
  font-style: normal;
  background: rgba(148, 163, 184, 0.12);
  color: #94a3b8;
}

.thermal-head em.up { background: rgba(251, 191, 36, 0.14); color: #fbbf24; }
.thermal-head em.down { background: rgba(52, 211, 153, 0.14); color: #34d399; }

.thermal-value {
  margin-top: 3px;
  color: currentColor;
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.25;
}

.spark-wrap {
  flex: 1;
  min-height: 0;
  margin-top: 2px;
}

.spark-wrap svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.spark-path {
  transition: d 600ms linear;
}

.spark-wrap circle {
  transition: cx 600ms linear, cy 600ms linear;
}

/* 扩展监测 */
.net-card {
  flex: none;
  height: 118px;
}

.net-totals {
  display: inline-flex;
  gap: 12px;
  font-size: 11px;
  font-weight: 600;
}

.ext-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.85fr);
  gap: 10px;
}

.process-card,
.side-card {
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.03);
}

.process-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 0;
  padding: 10px 12px;
}

.mini-title {
  color: #cbd5e1;
  font-size: 11.5px;
  font-weight: 600;
}

.proc-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 10.5px;
}

.proc-name {
  flex: none;
  width: 82px;
  color: #94a3b8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.proc-row b {
  flex: none;
  width: 28px;
  text-align: right;
  color: #cbd5e1;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.ext-side {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 0;
}

.side-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 4px;
  padding: 8px 12px;
}

.side-card span {
  color: #94a3b8;
  font-size: 10.5px;
}

.side-card b {
  font-size: 17px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.2;
}

.side-card b small {
  font-size: 9.5px;
  font-weight: 500;
  color: #94a3b8;
}

/* 系统信息 */
.system-panel {
  gap: 10px;
}

.sys-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  flex: none;
}

.sys-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 8px 11px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.03);
}

.sys-card span {
  color: #94a3b8;
  font-size: 10px;
}

.sys-card b {
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.load-history {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.03);
}

.load-meta {
  color: #94a3b8;
  font-size: 10px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.hist-bars {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: flex-end;
  gap: 4px;
}

.hist-bars i {
  flex: 1;
  min-width: 2px;
  border-radius: 2px 2px 1px 1px;
  background: linear-gradient(180deg, #60a5fa, rgba(96, 165, 250, 0.28));
  transition: height 620ms cubic-bezier(0.22, 1, 0.36, 1);
}

.dash-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-top: 1px solid rgba(148, 163, 184, 0.14);
  background: rgba(255, 255, 255, 0.03);
}

.dash-hint {
  color: #64748b;
  font-size: 11px;
  text-align: right;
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

@media (max-width: 480px) {
  .monitor-copy {
    gap: 10px;
  }

  .monitor-copy .section-lead {
    max-width: none;
  }

  .title-underline {
    padding-bottom: 10px;
  }

  .custom-list li {
    padding: 8px 0;
  }
}
</style>
