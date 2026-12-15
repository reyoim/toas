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
        <div class="card-header"><span class="card-title">运行环境</span></div>
        <div class="card-body env-list">
          <div class="env-row"><span>应用版本</span><strong>v{{ info?.appVersion || '—' }}</strong></div>
          <div class="env-row"><span>Electron</span><strong>{{ info?.electron || '—' }}</strong></div>
          <div class="env-row"><span>Chromium</span><strong>{{ info?.chrome || '—' }}</strong></div>
          <div class="env-row"><span>Node</span><strong>{{ info?.node || '—' }}</strong></div>
          <div class="env-row"><span>平台</span><strong>{{ info?.platform || '—' }}</strong></div>
        </div>
      </div>

      <div class="card hoverable">
        <div class="card-header"><span class="card-title">快速开始</span></div>
        <div class="card-body">
          <p class="muted tip">点击标题栏的 IOnly 按钮进入监控模式，按 F11 切换全屏，Esc 退出全屏。</p>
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
  gap: 14px;
}

.env-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.env-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: var(--text-2);
}

.env-row strong {
  color: var(--text);
  font-weight: 500;
}

.tip {
  margin-bottom: 14px;
  line-height: 1.7;
  font-size: 13px;
}
</style>
