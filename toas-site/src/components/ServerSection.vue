<script setup>
defineProps({
  active: { type: Boolean, default: false }
})

const points = [
  { t: '多服务器管理', d: '左侧列表管理多台服务器，配置本地保存。' },
  { t: 'SSH 终端', d: '原生 SSH 会话，ANSI 控制码已清洗。' },
  { t: '命令历史', d: '保留最近 50 条命令，上下键切换。' },
  { t: '自动连接', d: '进入页面自动连接默认服务器。' }
]
</script>

<template>
  <section class="fp-section server" :class="{ active }">
    <div class="fp-inner server-grid">
      <div class="server-copy">
        <span class="eyebrow reveal">服务器</span>
        <h2 class="section-title title-bar reveal">内置原生 SSH 终端</h2>
        <p class="section-lead reveal">
          在应用内直连服务器，无需打开第三方终端；配置与命令历史独立保存。
        </p>

        <ul class="server-points">
          <li v-for="(p, i) in points" :key="p.t" class="reveal" :style="{ '--d': i * 60 + 'ms' }">
            <h3>{{ p.t }}</h3>
            <p>{{ p.d }}</p>
          </li>
        </ul>
      </div>

      <div class="terminal card reveal">
        <div class="term-bar">
          <span class="term-title mono">ssh root@127.0.0.1</span>
        </div>
        <div class="term-body mono">
          <p class="term-line muted">$ ssh root@127.0.0.1 -p 22</p>
          <p class="term-line">Last login: Tue Dec 16 09:12:03 2026</p>
          <p class="term-line">root@toas:~# <span class="cmd">systemctl status toas</span></p>
          <p class="term-line">● toas.service - ToAS工具箱 服务</p>
          <p class="term-line">   Active: <span class="green">active (running)</span></p>
          <p class="term-line">root@toas:~# <span class="cursor"></span></p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.server {
  background: var(--bg);
}

.server-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: 56px;
  align-items: center;
}

.server-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 16px;
}

.title-bar {
  padding-left: 18px;
  border-left: 4px solid var(--primary);
}

.server-copy .section-lead {
  max-width: 440px;
}

.server-points {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 6px;
}

.server-points h3 {
  font-size: 15px;
  font-weight: 600;
}

.server-points p {
  color: var(--text-3);
  font-size: 13.5px;
}

/* 终端 */
.terminal {
  overflow: hidden;
  border-radius: 12px;
  background: #111827;
  border-color: #111827;
}

.term-bar {
  display: flex;
  align-items: center;
  height: 40px;
  padding: 0 16px;
  background: #1f2937;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.term-title {
  color: #9ca3af;
  font-size: 12px;
}

.term-body {
  padding: 18px 20px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 13px;
  line-height: 1.7;
}

.term-line {
  color: #d1d5db;
}

.term-line.muted {
  color: #9ca3af;
}

.term-line .green {
  color: #86efac;
}

.term-line .cmd {
  color: #93c5fd;
}

.cursor {
  display: inline-block;
  width: 8px;
  height: 15px;
  vertical-align: text-bottom;
  background: #93c5fd;
  animation: blink 1s steps(1) infinite;
}

@keyframes blink {
  50% { opacity: 0; }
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
  .server-grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .terminal {
    display: none;
  }
}
</style>
