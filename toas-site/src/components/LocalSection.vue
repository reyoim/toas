<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const points = [
  {
    t: '纯本地',
    d: '设置里可以查看数据目录的位置，事件、配置、日志和便签都保存在本地的 .ryiod 文件中，可以直接备份或查看。'
  },
  {
    t: '可恢复',
    d: '设置里的备份功能可把配置与布局打包，重装系统或更换电脑后恢复即可。'
  },
  {
    t: '无账户',
    d: '应用没有账号系统，也不做统计上报；只有主动连接 SSH 或配置的事件请求才需联网。'
  }
]

const files = [
  { name: 'events.ryiod', desc: '事件数据' },
  { name: 'settings.ryiod', desc: '应用配置' },
  { name: 'serverconfig.ryiod', desc: '服务器配置' },
  { name: 'eventlogs.ryiod', desc: '触发日志' },
  { name: 'notes.ryiod', desc: '便签与片段' },
  { name: 'layout1.iolyt', desc: 'IOnly 布局' }
]
</script>

<template>
  <section class="fp-section local" :class="{ active }">
    <div class="fp-inner local-grid">
      <div class="local-copy">
        <span class="eyebrow reveal">本地数据</span>
        <h2 class="section-title reveal">纯本地，<span class="hl">不依赖网络</span></h2>
        <p class="section-lead reveal">配置、事件、日志和便签都以文件形式存储，可随时打开查看。</p>

        <ol class="local-rows">
          <li v-for="(p, i) in points" :key="p.t" class="local-row reveal" :style="{ '--d': i * 80 + 'ms' }">
            <span class="row-index mono">0{{ i + 1 }}</span>
            <div class="row-text">
              <h3>{{ p.t }}</h3>
              <p>{{ p.d }}</p>
            </div>
          </li>
        </ol>
      </div>

      <div class="local-visual reveal" style="--d: 140ms">
        <div class="file-panel card">
          <div class="file-head">
            <span class="lock-badge">
              <svg class="lock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V7a4 4 0 0 1 8 0v4" />
              </svg>
            </span>
            <div class="file-head-text">
              <span class="file-title">数据目录</span>
              <span class="file-sub">本机文件夹</span>
            </div>
            <span class="file-status"><i></i>已就绪</span>
          </div>

          <div class="file-path mono">
            <span>toas</span>
            <em>/</em>
            <span>data</span>
            <em>/</em>
            <span class="path-focused"></span>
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
            <span>共 {{ files.length }} 个本地文件</span>
            <span class="foot-note">可在设置中备份或修改目录</span>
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
  gap: 14px;
}

.local-copy .section-lead {
  max-width: 470px;
}

.hl {
  color: var(--accent);
}

/* 左侧说明列表：编号 + 分隔线，不使用对号图标 */
.local-rows {
  width: 100%;
  max-width: 470px;
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--border);
}

.local-row {
  display: flex;
  gap: 16px;
  align-items: flex-start;
  padding: 15px 0;
  border-bottom: 1px solid var(--border);
}

.row-index {
  flex: none;
  width: 22px;
  padding-top: 2px;
  color: var(--text-3);
  font-size: 11.5px;
  letter-spacing: 0.3px;
}

.row-text h3 {
  font-size: 14.5px;
  font-weight: 600;
  margin-bottom: 2px;
}

.row-text p {
  color: var(--text-3);
  font-size: 13px;
  line-height: 1.75;
}

/* 右侧数据目录模拟面板 */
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
}

.lock-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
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
  width: 18px;
  height: 18px;
  color: var(--accent);
}

.file-head-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.file-title {
  font-size: 14.5px;
  font-weight: 600;
}

.file-sub {
  color: var(--text-3);
  font-size: 11.5px;
}

.file-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--text-3);
  font-size: 11.5px;
}

.file-status i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
}

.file-path {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 10px;
  margin-bottom: 4px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--panel-soft);
  color: var(--text-3);
  font-size: 11.5px;
}

.file-path em {
  font-style: normal;
  color: #cbd5e1;
}

.file-path .path-focused {
  width: 1px;
  height: 12px;
  margin-left: -3px;
  background: var(--primary);
  animation: caret-blink 1.2s steps(1) infinite;
}

@keyframes caret-blink {
  50% { opacity: 0; }
}

.file-list {
  display: flex;
  flex-direction: column;
  padding: 6px 0;
}

.file-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 8px;
  border-radius: 6px;
  border-bottom: 1px solid var(--border);
  transition: background 320ms ease;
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
  font-size: 12.5px;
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
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  padding-top: 12px;
  border-top: 1px solid var(--border);
  color: var(--text-3);
  font-size: 11.5px;
}

.foot-note {
  color: var(--text-3);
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

@media (max-width: 640px) {
  .local-visual {
    display: none;
  }

  .local-copy {
    gap: 10px;
  }

  .local-copy .section-lead {
    max-width: none;
  }
}

@media (max-width: 480px) {
  .local-row {
    padding: 8px 0;
  }

  .row-text h3 {
    font-size: 13.5px;
  }

  .row-text p {
    font-size: 12px;
    line-height: 1.65;
  }
}
</style>
