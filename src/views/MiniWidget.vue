<script>
import { formatTemperature, pad } from '../utils/format'

export default {
  name: 'MiniWidget',
  data() {
    return {
      status: null,
      now: Date.now(),
      timer: null,
      clockTimer: null
    }
  },
  computed: {
    timeText() {
      const d = new Date(this.now)
      return `${pad(d.getHours())}:${pad(d.getMinutes())}`
    },
    cpuUsage() {
      const value = this.status?.cpuUsage
      return Number.isFinite(Number(value)) ? Math.round(Number(value)) : null
    },
    memoryUsage() {
      const value = this.status?.memory?.usage
      return Number.isFinite(Number(value)) ? Math.round(Number(value)) : null
    },
    temperature() {
      return formatTemperature(this.status?.cpuTemperature)
    },
    netDown() {
      return this.formatSpeed(this.status?.networkSpeed?.down)
    },
    netUp() {
      return this.formatSpeed(this.status?.networkSpeed?.up)
    }
  },
  async mounted() {
    this.api = window.electronAPI
    await this.refresh()
    this.timer = setInterval(this.refresh, 2500)
    this.clockTimer = setInterval(() => {
      this.now = Date.now()
    }, 1000)
  },
  beforeUnmount() {
    clearInterval(this.timer)
    clearInterval(this.clockTimer)
  },
  methods: {
    async refresh() {
      if (!this.api?.getStatus) return
      try {
        this.status = await this.api.getStatus()
      } catch {
        // 忽略获取失败
      }
    },
    formatSpeed(bytes) {
      const value = Math.max(0, Number(bytes) || 0)
      if (value < 1024) return `${Math.round(value)} B/s`
      if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB/s`
      return `${(value / 1024 / 1024).toFixed(2)} MB/s`
    },
    openMain() {
      this.api?.miniOpenMain?.('')
    },
    openIOnly() {
      this.api?.miniOpenMain?.('/ionly-fullscreen')
    },
    hide() {
      this.api?.hideMini?.()
    }
  }
}
</script>

<template>
  <div class="mini-widget">
    <div class="mini-top">
      <span class="mini-brand">ToAS</span>
      <span class="mini-clock">{{ timeText }}</span>
      <div class="mini-actions">
        <button class="mini-btn" type="button" title="打开主界面" @click="openMain">主界面</button>
        <button class="mini-btn" type="button" title="全屏 IOnly" @click="openIOnly">IOnly</button>
        <button class="mini-btn" type="button" title="隐藏悬浮窗" @click="hide">隐藏</button>
      </div>
    </div>
    <div class="mini-grid">
      <div class="mini-metric">
        <span class="metric-label">CPU</span>
        <span class="metric-value">{{ cpuUsage != null ? `${cpuUsage}%` : '—' }}</span>
      </div>
      <div class="mini-metric">
        <span class="metric-label">内存</span>
        <span class="metric-value">{{ memoryUsage != null ? `${memoryUsage}%` : '—' }}</span>
      </div>
      <div class="mini-metric">
        <span class="metric-label">温度</span>
        <span class="metric-value">{{ temperature || '—' }}</span>
      </div>
      <div class="mini-metric wide">
        <span class="metric-label">网速</span>
        <span class="metric-value mono">↓ {{ netDown }} ↑ {{ netUp }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mini-widget {
  height: 100vh;
  width: 100vw;
  box-sizing: border-box;
  padding: 10px 12px;
  background: #111a24;
  color: #e6edf5;
  display: flex;
  flex-direction: column;
  gap: 10px;
  overflow: hidden;
  font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
  -webkit-app-region: drag;
  user-select: none;
}

.mini-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mini-brand {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.6px;
  color: #6ba1ff;
}

.mini-clock {
  font-size: 12px;
  color: #9fb2c6;
  font-family: "Cascadia Mono", Consolas, monospace;
}

.mini-actions {
  margin-left: auto;
  display: flex;
  gap: 4px;
  -webkit-app-region: no-drag;
}

.mini-btn {
  height: 22px;
  padding: 0 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.06);
  color: #cfe0f2;
  font-size: 10.5px;
  cursor: pointer;
  transition: background 160ms ease, color 160ms ease;
}

.mini-btn:hover {
  background: #2f6fed;
  color: #fff;
}

.mini-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.mini-metric {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.05);
  min-width: 0;
}

.mini-metric.wide {
  grid-column: span 3;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 4px 8px;
}

.metric-label {
  font-size: 10px;
  color: #8ba0b6;
}

.metric-value {
  font-size: 14px;
  font-weight: 600;
  color: #f2f7fc;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mini-metric.wide .metric-value {
  font-size: 11px;
  font-weight: 500;
}

.mono {
  font-family: "Cascadia Mono", Consolas, monospace;
}
</style>
