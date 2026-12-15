<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const points = [
  { t: '数据保存在本机', d: '事件、配置、日志均以本地文件存储，随时可查看。' },
  { t: '无需账号登录', d: '没有注册与登录，打开即用。' },
  { t: '无云端同步', d: '不上传数据，不采集遥测，断网也能正常使用。' }
]

const files = [
  { name: 'events.ryiod', desc: '事件数据' },
  { name: 'settings.ryiod', desc: '应用配置' },
  { name: 'serverconfig.ryiod', desc: '服务器配置' },
  { name: 'eventlogs.ryiod', desc: '触发日志' }
]
</script>

<template>
  <section class="fp-section local" :class="{ active }">
    <div class="fp-inner local-grid">
      <div class="local-copy">
        <span class="eyebrow reveal">隐私与安全</span>
        <h2 class="section-title reveal"><span class="hl">纯本地</span>，无云端</h2>
        <p class="section-lead reveal">所有数据只留在你的电脑上，不依赖任何云端服务。</p>

        <ul class="local-points">
          <li v-for="(p, i) in points" :key="p.t" class="reveal" :style="{ '--d': i * 60 + 'ms' }">
            <svg class="p-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <path d="M5 12l4 4 10-10" />
            </svg>
            <div>
              <h3>{{ p.t }}</h3>
              <p>{{ p.d }}</p>
            </div>
          </li>
        </ul>
      </div>

      <div class="local-visual reveal">
        <div class="file-panel card">
          <div class="file-head">
            <svg class="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
            <div class="file-head-text">
              <span class="file-title">本机存储</span>
              <span class="file-sub">无云端同步</span>
            </div>
          </div>
          <div class="file-list">
            <div v-for="f in files" :key="f.name" class="file-row">
              <span class="file-name mono">{{ f.name }}</span>
              <span class="file-desc">{{ f.desc }}</span>
            </div>
          </div>
          <div class="file-foot">
            <span class="local-badge">本地保存</span>
            <span class="no-cloud">☁ 不连接云端</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.local {
  background: var(--bg-soft);
}

.local-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr);
  gap: 56px;
  align-items: center;
}

.local-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.local-copy .section-lead {
  max-width: 440px;
}

.hl {
  color: var(--accent);
}

.local-points {
  display: flex;
  flex-direction: column;
  gap: 16px;
  margin-top: 6px;
}

.local-points li {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}

.p-icon {
  flex: none;
  width: 20px;
  height: 20px;
  margin-top: 2px;
  color: var(--accent);
}

.local-points h3 {
  font-size: 15px;
  font-weight: 600;
}

.local-points p {
  color: var(--text-3);
  font-size: 13.5px;
}

/* 本地文件面板 */
.local-visual {
  min-width: 0;
}

.file-panel {
  padding: 20px;
}

.file-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
}

.lock-icon {
  width: 26px;
  height: 26px;
  color: var(--accent);
}

.file-head-text {
  display: flex;
  flex-direction: column;
}

.file-title {
  font-size: 15px;
  font-weight: 600;
}

.file-sub {
  color: var(--text-3);
  font-size: 12px;
}

.file-list {
  display: flex;
  flex-direction: column;
  padding: 10px 0;
}

.file-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 4px;
  border-bottom: 1px dashed var(--border);
}

.file-row:last-child {
  border-bottom: none;
}

.file-name {
  color: var(--text);
  font-size: 13px;
}

.file-desc {
  color: var(--text-3);
  font-size: 12px;
}

.file-foot {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.local-badge {
  padding: 3px 10px;
  border-radius: 6px;
  background: #eefaf2;
  color: var(--accent);
  font-size: 12px;
  font-weight: 500;
}

.no-cloud {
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
  .local-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }
}
</style>
