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
            <span class="lock-badge">
              <svg class="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </span>
            <div class="file-head-text">
              <span class="file-title">本机存储</span>
              <span class="file-sub">无云端同步</span>
            </div>
          </div>
          <div class="file-list">
            <div
              v-for="(f, i) in files"
              :key="f.name"
              class="file-row"
              :style="{ '--scan': i * 800 + 'ms' }"
            >
              <span class="file-dot"></span>
              <span class="file-name mono">{{ f.name }}</span>
              <span class="file-desc">{{ f.desc }}</span>
            </div>
          </div>
          <div class="file-foot">
            <span class="local-badge">本地保存</span>
            <span class="no-cloud"><i></i>不连接云端</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.local {
  background: var(--bg);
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
  padding: 22px;
}

.file-head {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border);
}

.lock-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #eefaf2;
  color: var(--accent);
  transition: transform 480ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 480ms ease;
}

.active .lock-badge {
  box-shadow: 0 0 0 6px rgba(22, 163, 74, 0.08);
  animation: lock-breathe 3.6s ease-in-out infinite;
}

@keyframes lock-breathe {
  0%, 100% { box-shadow: 0 0 0 0 rgba(22, 163, 74, 0.12); }
  50% { box-shadow: 0 0 0 7px rgba(22, 163, 74, 0.04); }
}

.lock-icon {
  width: 20px;
  height: 20px;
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
  gap: 10px;
  padding: 11px 8px;
  border-radius: 6px;
  border-bottom: 1px solid var(--border);
  transition: background 320ms ease, padding 320ms ease;
}

.file-row:last-child {
  border-bottom: none;
}

.file-dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(47, 111, 237, 0.25);
  transition: background 320ms ease, box-shadow 320ms ease;
}

.file-name {
  flex: 1 1 auto;
  min-width: 0;
  color: var(--text);
  font-size: 13px;
}

.file-desc {
  flex: none;
  color: var(--text-3);
  font-size: 12px;
}

.active .file-row {
  animation: row-focus 4.8s ease-in-out infinite;
  animation-delay: var(--scan, 0ms);
}

.active .file-row .file-dot {
  animation: dot-focus 4.8s ease-in-out infinite;
  animation-delay: var(--scan, 0ms);
}

@keyframes row-focus {
  0%, 100% { background: transparent; }
  8%, 20% { background: rgba(47, 111, 237, 0.055); }
}

@keyframes dot-focus {
  0%, 100% { background: rgba(47, 111, 237, 0.25); box-shadow: none; }
  8%, 20% { background: var(--primary); box-shadow: 0 0 0 3px rgba(47, 111, 237, 0.12); }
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
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-3);
  font-size: 12px;
}

.no-cloud i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-3);
  opacity: 0.5;
}

.active .no-cloud i {
  animation: no-cloud-pulse 2.4s ease-in-out infinite;
}

@keyframes no-cloud-pulse {
  0%, 100% { opacity: 0.35; }
  50% { opacity: 0.75; }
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
  .local-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }
}
</style>
