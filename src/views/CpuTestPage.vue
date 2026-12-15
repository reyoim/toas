<script>
export default {
  name: 'CpuTestPage',
  props: {
    status: { type: Object, default: null },
    running: { type: Boolean, default: false },
    result: { type: Object, default: null },
    error: { type: String, default: '' },
    scale: { type: String, default: '—' },
    hasApi: { type: Boolean, default: false }
  },
  emits: ['run'],
  computed: {
    singleOPS() {
      return this.result?.single?.opsPerSecond || 0
    },
    multiOPS() {
      return this.result?.multi?.opsPerSecond || 0
    },
    bars() {
      const max = Math.max(this.singleOPS, this.multiOPS, 1)
      return [
        { label: '单线程', value: this.singleOPS, percent: (this.singleOPS / max) * 100, color: '#2f6fed' },
        { label: '多线程', value: this.multiOPS, percent: (this.multiOPS / max) * 100, color: '#16a34a' }
      ]
    }
  },
  methods: {
    formatOps(value) {
      if (!value) return '—'
      if (value >= 100000000) return `${(value / 100000000).toFixed(2)} 亿次/秒`
      if (value >= 10000) return `${(value / 10000).toFixed(1)} 万次/秒`
      return `${value} 次/秒`
    }
  }
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div>
        <h2>CPU 性能测试</h2>
        <div class="desc">独立工作线程压测，测试期间界面保持流畅</div>
      </div>
      <button class="btn primary" type="button" :disabled="running || !hasApi" @click="$emit('run')">
        {{ running ? '测试中…' : '开始测试' }}
      </button>
    </div>

    <div class="cpu-layout">
      <div class="card">
        <div class="card-header"><span class="card-title">处理器信息</span></div>
        <div class="card-body info-list">
          <div class="info-row"><span>型号</span><strong>{{ status?.cpuModel || '—' }}</strong></div>
          <div class="info-row"><span>逻辑核心</span><strong>{{ status?.cpuCores || '—' }}</strong></div>
          <div class="info-row"><span>当前频率</span><strong>{{ status?.cpuFrequency ? `${Math.round(status.cpuFrequency)} MHz` : '—' }}</strong></div>
          <div class="info-row"><span>当前使用率</span><strong>{{ status?.cpuUsage ?? 0 }}%</strong></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><span class="card-title">测试结果</span></div>
        <div class="card-body result-body">
          <div v-if="error" class="notice error">{{ error }}</div>

          <template v-else-if="result">
            <div class="result-bars">
              <div v-for="bar in bars" :key="bar.label" class="bar-row">
                <span class="bar-label">{{ bar.label }}</span>
                <div class="bar-track">
                  <div class="bar-fill" :style="{ width: `${bar.percent}%`, background: bar.color }"></div>
                </div>
                <span class="bar-value">{{ formatOps(bar.value) }}</span>
              </div>
            </div>
            <div class="result-meta">
              <div class="meta-item">
                <span class="muted">多核倍率</span>
                <strong>{{ scale }}×</strong>
              </div>
              <div class="meta-item">
                <span class="muted">测试线程</span>
                <strong>{{ result.multi?.workers || '—' }}</strong>
              </div>
              <div class="meta-item">
                <span class="muted">单轮耗时</span>
                <strong>{{ result.totalElapsedMs }} ms</strong>
              </div>
              <div class="meta-item">
                <span class="muted">测试机型</span>
                <strong class="truncate">{{ result.cpuModel }}</strong>
              </div>
            </div>
          </template>

          <div v-else class="empty">
            {{ running ? '正在压测处理器，请稍候…' : '点击右上角「开始测试」获取性能数据' }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cpu-layout {
  display: grid;
  grid-template-columns: 340px minmax(0, 1fr);
  gap: 14px;
}

.info-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.info-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--text-2);
}

.info-row strong {
  color: var(--text);
  font-weight: 500;
  text-align: right;
  word-break: break-all;
}

.result-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 220px;
}

.result-bars {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.bar-row {
  display: grid;
  grid-template-columns: 60px minmax(0, 1fr) 130px;
  align-items: center;
  gap: 10px;
}

.bar-label {
  font-size: 12px;
  color: var(--text-2);
}

.bar-track {
  height: 18px;
  border-radius: 999px;
  background: var(--bg-soft);
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 500ms ease;
}

.bar-value {
  font-size: 12px;
  text-align: right;
  color: var(--text);
}

.result-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.meta-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--panel-soft);
  font-size: 13px;
  min-width: 0;
}

.meta-item .muted {
  font-size: 11px;
}
</style>
