<script>
const METRICS = [
  { key: 'cpuUsage', label: 'CPU 使用率', color: '#2f6fed', unit: '%' },
  { key: 'memoryUsage', label: '内存使用率', color: '#16a34a', unit: '%' },
  { key: 'cpuTemperature', label: 'CPU 温度', color: '#e0663a', unit: '℃' },
  { key: 'gpuTemperature', label: 'GPU 温度', color: '#d1495b', unit: '℃' }
]

const RANGES = [
  { key: '1h', label: '1 小时', ms: 60 * 60 * 1000 },
  { key: '6h', label: '6 小时', ms: 6 * 60 * 60 * 1000 },
  { key: '24h', label: '24 小时', ms: 24 * 60 * 60 * 1000 },
  { key: '7d', label: '7 天', ms: 7 * 24 * 60 * 60 * 1000 }
]

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatTime(timestamp, withDate = false) {
  const date = new Date(Number(timestamp) || Date.now())
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  return withDate ? `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}` : time
}

export default {
  name: 'HistoryTrendModal',
  props: {
    open: { type: Boolean, default: false },
    samples: { type: Array, default: () => [] }
  },
  emits: ['update:open'],
  data() {
    return {
      metrics: METRICS,
      ranges: RANGES,
      metric: 'cpuUsage',
      range: '24h'
    }
  },
  computed: {
    currentMetric() {
      return METRICS.find((item) => item.key === this.metric) || METRICS[0]
    },
    currentRange() {
      return RANGES.find((item) => item.key === this.range) || RANGES[2]
    },
    points() {
      const now = Date.now()
      const cutoff = now - this.currentRange.ms
      return (Array.isArray(this.samples) ? this.samples : [])
        .filter((item) => item && Number(item.t) >= cutoff && Number.isFinite(Number(item[this.metric])))
        .map((item) => ({ t: Number(item.t), v: Number(item[this.metric]) }))
        .sort((a, b) => a.t - b.t)
    },
    stats() {
      if (!this.points.length) return null
      const values = this.points.map((item) => item.v)
      const min = Math.min(...values)
      const max = Math.max(...values)
      const avg = values.reduce((sum, value) => sum + value, 0) / values.length
      return {
        min: min.toFixed(this.metric.includes('Temperature') ? 1 : 0),
        max: max.toFixed(this.metric.includes('Temperature') ? 1 : 0),
        avg: avg.toFixed(this.metric.includes('Temperature') ? 1 : 0),
        count: this.points.length
      }
    },
    chart() {
      const list = this.points
      if (!list.length) return null
      const width = 600
      const height = 180
      const paddingX = 6
      const paddingY = 12
      const minT = list[0].t
      const maxT = list[list.length - 1].t
      const values = list.map((item) => item.v)
      let minV = Math.min(...values)
      let maxV = Math.max(...values)
      if (maxV - minV < 1) {
        maxV += 1
        minV -= 1
      }
      const plotW = width - paddingX * 2
      const plotH = height - paddingY * 2
      const coords = list.map((item, index) => {
        const x = list.length > 1 ? paddingX + ((item.t - minT) / (maxT - minT)) * plotW : width / 2
        const y = paddingY + (1 - (item.v - minV) / (maxV - minV)) * plotH
        return { x, y }
      })
      const line = coords.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
      const area = `${paddingX},${height - paddingY} ${line} ${width - paddingX},${height - paddingY}`
      return {
        line,
        area,
        maxLabel: this.formatValue(maxV),
        minLabel: this.formatValue(minV),
        startLabel: formatTime(minT, this.currentRange.ms > 24 * 60 * 60 * 1000),
        endLabel: formatTime(maxT, this.currentRange.ms > 24 * 60 * 60 * 1000)
      }
    }
  },
  methods: {
    formatValue(value) {
      return `${Number(value).toFixed(this.metric.includes('Temperature') ? 1 : 0)}${this.currentMetric.unit}`
    },
    close() {
      this.$emit('update:open', false)
    }
  }
}
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="open" class="modal-mask">
        <div class="modal history-modal">
          <div class="modal-header">
            <span>历史趋势</span>
            <button class="icon-btn" type="button" title="关闭" @click="close">✕</button>
          </div>

          <div class="modal-body">
            <div class="history-row">
              <div class="history-tabs">
                <button
                  v-for="item in metrics"
                  :key="item.key"
                  class="btn sm"
                  :class="{ primary: metric === item.key }"
                  type="button"
                  @click="metric = item.key"
                >{{ item.label }}</button>
              </div>
              <div class="history-tabs">
                <button
                  v-for="item in ranges"
                  :key="item.key"
                  class="btn sm"
                  :class="{ primary: range === item.key }"
                  type="button"
                  @click="range = item.key"
                >{{ item.label }}</button>
              </div>
            </div>

            <div v-if="!chart" class="history-empty">
              暂无{{ currentRange.label }}内的{{ currentMetric.label }}记录，程序运行后每分钟会自动记录一次。
            </div>
            <template v-else>
              <div class="history-chart">
                <svg viewBox="0 0 600 180" preserveAspectRatio="none">
                  <polygon :points="chart.area" :fill="currentMetric.color" opacity="0.12" />
                  <polyline
                    :points="chart.line"
                    fill="none"
                    :stroke="currentMetric.color"
                    stroke-width="2"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    vector-effect="non-scaling-stroke"
                  />
                </svg>
                <span class="chart-y max">{{ chart.maxLabel }}</span>
                <span class="chart-y min">{{ chart.minLabel }}</span>
              </div>
              <div class="chart-x mono">
                <span>{{ chart.startLabel }}</span>
                <span>{{ chart.endLabel }}</span>
              </div>

              <div class="history-stats">
                <div class="history-stat">
                  <span>最高</span>
                  <strong :style="{ color: currentMetric.color }">{{ stats.max }}{{ currentMetric.unit }}</strong>
                </div>
                <div class="history-stat">
                  <span>平均</span>
                  <strong>{{ stats.avg }}{{ currentMetric.unit }}</strong>
                </div>
                <div class="history-stat">
                  <span>最低</span>
                  <strong>{{ stats.min }}{{ currentMetric.unit }}</strong>
                </div>
                <div class="history-stat">
                  <span>采样点</span>
                  <strong>{{ stats.count }}</strong>
                </div>
              </div>
            </template>
          </div>

          <div class="modal-footer">
            <button class="btn sm primary" type="button" @click="close">关闭</button>
          </div>
        </div>
      </div>
    </transition>
  </Teleport>
</template>

<style scoped>
.history-modal {
  width: min(720px, 100%);
}

.modal-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.history-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.history-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.history-empty {
  padding: 40px 16px;
  text-align: center;
  color: var(--text-3);
  font-size: 13px;
  border: 1px dashed var(--border);
  border-radius: 10px;
}

.history-chart {
  position: relative;
  height: 200px;
  padding: 18px 16px 8px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--panel-soft);
}

.history-chart svg {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.chart-y {
  position: absolute;
  left: 16px;
  font-size: 11px;
  color: var(--text-3);
  pointer-events: none;
}

.chart-y.max {
  top: 4px;
}

.chart-y.min {
  bottom: 2px;
}

.chart-x {
  display: flex;
  justify-content: space-between;
  padding: 0 4px;
  font-size: 11px;
  color: var(--text-3);
}

.history-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.history-stat {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 8px;
}

.history-stat span {
  font-size: 11.5px;
  color: var(--text-3);
}

.history-stat strong {
  font-size: 16px;
  font-weight: 600;
}

@media (max-width: 560px) {
  .history-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
