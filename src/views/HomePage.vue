<script>
export default {
  name: 'HomePage',
  props: {
    count: { type: Number, default: 0 },
    info: { type: Object, default: null }
  },
  emits: ['increment']
}
</script>

<template>
  <div class="page">
    <div class="page-title">
      <div>
        <h2>ToAS工具箱</h2>
        <div class="desc">轻量、隐蔽、常驻桌面的硬件监控与效率工具</div>
      </div>
    </div>

    <div class="home-grid">
      <div class="card hoverable">
        <div class="card-header">
          <span class="card-title">运行环境</span>
          <span class="card-tag">SYSTEM</span>
        </div>
        <div class="card-body env-list">
          <div class="env-row"><span>应用版本</span><strong class="mono">v{{ info?.appVersion || '—' }}</strong></div>
          <div class="env-row"><span>Electron</span><strong class="mono">{{ info?.electron || '—' }}</strong></div>
          <div class="env-row"><span>Chromium</span><strong class="mono">{{ info?.chrome || '—' }}</strong></div>
          <div class="env-row"><span>Node</span><strong class="mono">{{ info?.node || '—' }}</strong></div>
          <div class="env-row"><span>平台</span><strong class="mono">{{ info?.platform || '—' }}</strong></div>
        </div>
      </div>

      <div class="card hoverable">
        <div class="card-header">
          <span class="card-title">快速开始</span>
          <span class="card-tag">QUICK START</span>
        </div>
        <div class="card-body quick-body">
          <p class="muted tip">点击标题栏的 IOnly 按钮进入监控模式，按 F11 切换全屏，Esc 退出全屏。</p>
          <div class="quick-tips">
            <span>IOnly 监控</span>
            <span>F11 全屏</span>
            <span>Esc 退出</span>
          </div>
          <button class="btn primary" type="button" @click="$emit('increment')">
            测试交互（{{ count }}）
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.home-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

.card-tag {
  font-size: 10.5px;
  font-weight: 600;
  letter-spacing: 0.6px;
  color: var(--text-3);
}

.env-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.env-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 10px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--text-2);
  transition: background 200ms ease;
}

.env-row:hover {
  background: var(--panel-soft);
}

.env-row strong {
  color: var(--text);
  font-weight: 500;
}

.quick-body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 14px;
}

.tip {
  line-height: 1.75;
  font-size: 13px;
}

.quick-tips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.quick-tips span {
  padding: 3px 9px;
  border-radius: 6px;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11.5px;
  font-weight: 500;
}
</style>
